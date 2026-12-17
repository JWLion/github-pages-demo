import test from 'node:test';
import assert from 'node:assert/strict';
import {createLessonOpening} from '../lesson_opening.js';

test('a completed text lesson starts reactions exactly once and never requests speech',async()=>{
  const calls=[];let completions=0;
  const opening=createLessonOpening({api:async(route,body)=>{calls.push(route);assert.equal(body.point.id,'scene-1');return {script:'선택한 구간의 검증된 수업 대본입니다.'};},getPayload:()=>({point:{id:'scene-1'}}),onComplete:()=>completions++});
  await opening.resume();await opening.resume();
  assert.deepEqual(calls,['lesson-opening']);assert.equal(completions,1);assert.equal(opening.state.completed,true);
  assert.match(opening.markup(),/검증된 수업 대본/);assert.doesNotMatch(opening.markup(),/음성|audio|수업 이어 듣기/);
});

test('changing scenes discards late results, including a failed old request',async()=>{
  const pending=[];let scene='first';const shown=[];
  const opening=createLessonOpening({api:(_,body)=>new Promise((resolve,reject)=>pending.push({id:body.point.id,resolve,reject})),getPayload:()=>({point:{id:scene}}),onComplete:s=>shown.push(s)});
  const first=opening.resume();opening.reset();scene='second';const second=opening.resume();
  pending[1].resolve({script:'두 번째 구간 대본'});await second;
  pending[0].reject(Error('늦은 첫 번째 오류'));await first;
  assert.deepEqual(shown,['두 번째 구간 대본']);assert.equal(opening.state.script,'두 번째 구간 대본');assert.equal(opening.state.error,'');
});

test('stopping preparation preserves an empty state and cannot start reactions',async()=>{
  let resolve,completed=0;
  const opening=createLessonOpening({api:()=>new Promise(r=>resolve=r),getPayload:()=>({}),onComplete:()=>completed++});
  const pending=opening.resume();opening.pause();resolve({script:'늦게 도착한 대본'});await pending;
  assert.equal(opening.state.script,'');assert.equal(completed,0);assert.equal(opening.state.completed,false);
});

test('retryable script failures preserve correction issues; threshold results need no notification',async()=>{
  let attempts=0,completed=0;const statuses=[];
  const opening=createLessonOpening({retryDelayMs:1,api:async(route,body)=>{
    assert.equal(route,'lesson-opening');
    if(++attempts<3)throw Object.assign(Error('대본 재생성 필요'),{retryable:true,issues:['없는 도구 제거']});
    assert.deepEqual(body.previousIssues,['없는 도구 제거']);
    return {script:'교정된 수업 대본',reviewWarnings:['추가 확인 필요']};
  },getPayload:()=>({}),onChange:()=>statuses.push(opening.state.progressMessage),onComplete:()=>completed++});
  await opening.resume();assert.equal(attempts,3);assert.equal(completed,1);
  assert.ok(statuses.some(s=>s.includes('다시 준비')));assert.match(opening.markup(),/교정된 수업 대본/);
  assert.doesNotMatch(opening.markup(),/추가 확인 필요|threshold|검토 의견/);
});

test('empty or timed out scripts offer retry and cannot begin student reactions',async()=>{
  let calls=0;
  const opening=createLessonOpening({requestTimeoutMs:5,retryDelayMs:1,api:(_,body,signal)=>new Promise((resolve,reject)=>{calls++;signal.addEventListener('abort',()=>reject(new DOMException('Stopped','AbortError')),{once:true});}),getPayload:()=>({}),onComplete:()=>assert.fail('No completed script')});
  await opening.resume();assert.equal(calls,3);assert.equal(opening.state.phase,'error');
  assert.equal(opening.state.completed,false);assert.match(opening.markup(),/대본 준비하기/);assert.match(opening.state.error,/늦어/);
});

test('revisiting a scene restores its script without regenerating or duplicating the opening turn',async()=>{
  let completed=0;
  const opening=createLessonOpening({api:()=>assert.fail('Cached script must not be generated again'),getPayload:()=>({}),onComplete:()=>completed++});
  opening.restore('이전에 확인한 대본');await opening.resume();
  assert.equal(opening.state.completed,true);assert.equal(completed,0);assert.match(opening.markup(),/이전에 확인한 대본/);
  opening.reset();assert.equal(opening.state.script,'');assert.equal(opening.state.completed,false);
});
