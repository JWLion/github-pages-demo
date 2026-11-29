import test from 'node:test';
import assert from 'node:assert/strict';
import {createLessonOpening} from '../lesson_opening.js';
import {splitLessonScript,LESSON_VOICE_RATE} from '../lesson_audio.js';
test('stopping preparation discards late results and never starts reactions',async()=>{
  let resolve,calls=0,completed=0;
  const opening=createLessonOpening({api:()=>{calls++;return new Promise(r=>{resolve=r;});},getPayload:()=>({}),onChange:()=>{},onPause:()=>{},onComplete:()=>completed++});
  const pending=opening.resume();assert.equal(opening.state.phase,'preparing');opening.pause();resolve({script:'late result'});await pending;
  assert.equal(calls,1);assert.equal(opening.state.script,'');assert.equal(completed,0);assert.equal(opening.state.completed,false);
});

test('unverified scripts are retried visibly; skipping prepared text cancels audio and completes once',async()=>{
  let drafts=0,resolveAudio,completions=0;const statuses=[];
  const opening=createLessonOpening({retryDelayMs:1,api:async(route,body)=>{
    if(route==='lesson-opening'){drafts++;if(drafts<3)throw Object.assign(Error('검증 후 다시 생성'),{retryable:true,issues:['없는 도구 제거']});assert.deepEqual(body.previousIssues,['없는 도구 제거']);return {script:'검증된 수업 문장입니다. '.repeat(30),validationNote:'원문 검토 완료'};}
    return new Promise(r=>resolveAudio=r);
  },getPayload:()=>({}),onChange:()=>statuses.push(opening.state.progressMessage),onPause:()=>{},onComplete:()=>completions++});
  try{assert.equal(opening.skip(),false);const pending=opening.resume();for(let i=0;i<100&&!resolveAudio;i++)await new Promise(r=>setTimeout(r,2));assert.ok(resolveAudio,opening.state.error);assert.equal(drafts,3);assert.ok(statuses.some(s=>s.includes('다시 생성')));assert.equal(opening.skip(),true);assert.equal(opening.state.skipped,true);assert.equal(completions,1);assert.equal(opening.skip(),false);resolveAudio({base64:btoa('late'),script:'늦은 음성'});await pending;assert.equal(completions,1);assert.match(opening.state.script,/검증된 수업/);assert.equal(opening.state.completed,true);}finally{opening.dispose();}
});

test('speech segments preserve lesson text and are bounded at sentence boundaries',()=>{
  const script=('관찰한 사실과 생각을 구분해 봅시다. 차가운 컵의 물방울은 어디에서 왔을까요?\n\n').repeat(32);
  const parts=splitLessonScript(script);
  assert.ok(parts.length>=3);assert.ok(parts.every(p=>p.length>=40&&p.length<=640));
  assert.equal(parts.join('').replace(/\s/g,''),script.replace(/\s/g,''));
});

test('all audio parts are ready before notification and playback; retry preserves completed parts',async()=>{
  const original=globalThis.Audio,players=[];let notified=0,completed=0,fail=true,opening;
  class FakeAudio{constructor(){players.push(this);this.duration=60;this.currentTime=0;this.paused=true;}async play(){assert.equal(opening.state.readyParts,opening.state.totalParts);this.paused=false;}pause(){this.paused=true;}removeAttribute(){}load(){}}
  globalThis.Audio=FakeAudio;
  const script=Array.from({length:50},(_,i)=>`${i+1}번째 설명입니다. 물방울의 위치를 관찰합니다.\n`).join(''),segments=splitLessonScript(script),calls=new Map();
  opening=createLessonOpening({api:async(route,data)=>{
    if(route==='lesson-opening')return {script};
    calls.set(data.script,(calls.get(data.script)||0)+1);
    if(data.script===segments[1]&&fail){await new Promise(r=>setTimeout(r,5));throw Error('Access denied');}
    return {base64:btoa('audio'),script:data.script,mime:'audio/mpeg'};
  },getPayload:()=>({}),onChange:()=>{},onPause:()=>{},onReady:()=>{notified++;assert.ok(players.every(a=>a.paused));},onComplete:()=>completed++});
  try{
    await opening.resume();assert.equal(opening.state.phase,'paused');assert.ok(opening.state.readyParts>0);assert.equal(notified,0);assert.equal(completed,0);
    const firstCalls=calls.get(segments[0]);fail=false;
    await opening.resume();assert.equal(calls.get(segments[0]),firstCalls);assert.equal(notified,1);assert.equal(opening.state.phase,'playing');
    assert.ok(players.every(p=>p.playbackRate===LESSON_VOICE_RATE&&p.preservesPitch));assert.ok(opening.state.duration<segments.length*60);
    assert.match(opening.markup(),/음성 수업이 모두 준비됐습니다/);
    opening.pause();await opening.resume();assert.equal(notified,1);
    for(let i=0;i<players.length;i++){assert.equal(completed,0);const active=players.find(p=>!p.paused);assert.ok(active);active.paused=true;active.onended();}
    assert.equal(completed,1);players.forEach(p=>p.onended());assert.equal(completed,1);
  }finally{opening.dispose();globalThis.Audio=original;}
});

test('transient failure retries once and notifies only after the successful response',async()=>{
  const original=globalThis.Audio;let speechCalls=0,ready=0,played=0;
  class FakeAudio{constructor(){this.duration=40;this.currentTime=0;}async play(){played++;}pause(){}removeAttribute(){}load(){}}
  globalThis.Audio=FakeAudio;
  const opening=createLessonOpening({retryDelayMs:1,api:async route=>{
    if(route==='lesson-opening')return {script:'물의 변화를 관찰하면서 이유를 생각해 봅시다. '.repeat(8)};
    if(++speechCalls===1)throw Object.assign(Error('Temporary error'),{retryable:true});
    return {base64:btoa('audio'),script:'준비된 실제 음성 대본'};
  },getPayload:()=>({}),onChange:()=>{},onPause:()=>{},onReady:()=>ready++,onComplete:()=>{}});
  try{await opening.resume();assert.equal(speechCalls,2);assert.equal(ready,1);assert.equal(played,1);}finally{opening.dispose();globalThis.Audio=original;}
});

test('a timed out segment retries once and leaves an actionable error',async()=>{
  let speechCalls=0;
  const opening=createLessonOpening({requestTimeoutMs:5,retryDelayMs:1,api:(route,body,signal)=>route==='lesson-opening'?Promise.resolve({script:'이유를 설명하는 짧은 수업 대본입니다. '.repeat(8)}):new Promise((resolve,reject)=>{speechCalls++;signal.addEventListener('abort',()=>reject(new DOMException('Stopped','AbortError')),{once:true});}),getPayload:()=>({}),onChange:()=>{},onPause:()=>{},onReady:()=>assert.fail('Must not notify'),onComplete:()=>assert.fail('Must not start reactions')});
  try{await opening.resume();assert.equal(speechCalls,2);assert.equal(opening.state.phase,'paused');assert.match(opening.state.error,/응답이 늦어/);assert.equal(opening.state.completed,false);}finally{opening.dispose();}
});

test('a late audio response after stop cannot announce readiness or start playback',async()=>{
  let resolveSpeech,ready=0;
  const opening=createLessonOpening({api:async route=>route==='lesson-opening'?{script:'생각할 질문을 먼저 확인해 봅시다. '.repeat(8)}:new Promise(r=>resolveSpeech=r),getPayload:()=>({}),onChange:()=>{},onPause:()=>{},onReady:()=>ready++,onComplete:()=>assert.fail('Unexpected completion')});
  const pending=opening.resume();while(!resolveSpeech)await Promise.resolve();
  opening.pause();resolveSpeech({base64:btoa('late audio'),script:'늦게 도착한 대본'});await pending;
  assert.equal(ready,0);assert.equal(opening.state.readyParts,0);assert.equal(opening.state.phase,'paused');opening.dispose();
});
test('autoplay rejection can be resumed; audio completion triggers exactly one reaction start',async()=>{
  const original=globalThis.Audio;let player,calls=0,completed=0,pauses=0;
  class FakeAudio{constructor(){player=this;this.duration=180;this.currentTime=0;}async play(){if(++calls===1)throw new DOMException('User gesture required','NotAllowedError');}pause(){}removeAttribute(){}load(){}}
  globalThis.Audio=FakeAudio;
  const opening=createLessonOpening({api:async route=>route==='lesson-opening'?{script:'prepared'}:{base64:btoa('audio'),mime:'audio/wav',script:'spoken transcript'},getPayload:()=>({}),onChange:()=>{},onPause:()=>pauses++,onComplete:()=>completed++});
  try{
    await opening.resume();assert.equal(opening.state.phase,'paused');assert.equal(pauses,1);assert.equal(completed,0);assert.equal(opening.state.script,'spoken transcript');
    await opening.resume();assert.equal(opening.state.phase,'playing');player.onended();player.onended();assert.equal(completed,1);assert.equal(opening.state.completed,true);
    opening.reset();assert.equal(opening.state.script,'');assert.equal(opening.state.completed,false);
  }finally{opening.dispose();globalThis.Audio=original;}
});
