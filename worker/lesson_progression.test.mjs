import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
import {buildLessonProgression} from './lesson_progression.js';
import {buildLessonScenes,storeSceneScript} from '../lesson_scenes.js';
import {SAMPLE_PLAN,SAMPLE_LAYOUT} from '../sample_plan.js';
const scenes=buildLessonScenes(SAMPLE_PLAN,SAMPLE_LAYOUT);

test('each stage receives its lesson flow and prior script without treating future scenes as completed',()=>{
  const scripts={[scenes[0].id]:'차가운 컵 바깥의 물방울은 어디에서 왔을까요?',[scenes[4].id]:'미래 단계 대본','unknown':'잘못된 장면'};
  const middle=buildLessonProgression(SAMPLE_PLAN,SAMPLE_LAYOUT,scenes[1],scripts);
  assert.deepEqual(middle.currentLesson.steps.map(s=>s.stage),['도입','전개','마무리']);
  assert.equal(middle.current.id,scenes[1].id);assert.equal(middle.previousLesson,null);
  assert.equal(middle.priorScripts.length,1);assert.equal(middle.priorScripts[0].script,scripts[scenes[0].id]);
  assert.doesNotMatch(JSON.stringify(middle),/미래 단계 대본|잘못된 장면/);
  const end=buildLessonProgression(SAMPLE_PLAN,SAMPLE_LAYOUT,scenes[2],scripts);
  assert.equal(end.plannedPrerequisites.length,1);assert.equal(end.plannedPrerequisites[0].stage,'전개');
});

test('the second lesson builds on the first even when the teacher jumps directly to it',()=>{
  const data=buildLessonProgression(SAMPLE_PLAN,SAMPLE_LAYOUT,scenes[3]);
  assert.equal(data.currentLesson.label,'2차시');assert.equal(data.previousLesson.label,'1차시');
  assert.equal(data.previousLesson.steps.length,3);assert.equal(data.plannedPrerequisites.length,3);
  assert.deepEqual(data.priorScripts,[]);assert.equal(data.nextLesson,null);
  assert.ok(data.previousLesson.steps.every(s=>SAMPLE_PLAN.includes(s.sourceQuote)));
  const fallback=buildLessonProgression(SAMPLE_PLAN,{flow:[]},{quote:'없는 실험 결과'});
  assert.doesNotMatch(JSON.stringify(fallback),/없는 실험 결과/);
});

test('creating or revising an earlier script invalidates later cached scripts only',()=>{
  const scripts={[scenes[0].id]:'도입 대본',[scenes[1].id]:'전개 대본',[scenes[3].id]:'2차시 대본'};
  const same=storeSceneScript(scenes,scenes[1].id,scripts,'전개 대본');
  assert.deepEqual(same.invalidated,[]);assert.deepEqual(same.scripts,scripts);
  const changed=storeSceneScript(scenes,scenes[1].id,scripts,'수정한 전개 대본');
  assert.equal(changed.scripts[scenes[0].id],'도입 대본');assert.equal(changed.scripts[scenes[3].id],undefined);
  const added=storeSceneScript(scenes,scenes[2].id,scripts,'정리 대본');
  assert.equal(added.scripts[scenes[3].id],undefined);assert.equal(scripts[scenes[3].id],'2차시 대본');
});

test('script generation and repair receive the same progression context as the independent reviewer',async()=>{
  const old=globalThis.fetch;let drafts=0,reviews=0;
  const scripts={[scenes[0].id]:'차가운 컵 바깥의 물방울이 어디에서 왔는지 생각해 봅시다.'};
  const output=value=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});
  const script='앞서 던진 차가운 컵 바깥의 물방울이 어디에서 왔는지라는 질문을 이어가 보겠습니다. 예를 들어 눈으로 확인한 점과 아직 짐작하는 점을 나누어 말해 볼까요? '.repeat(6);
  globalThis.fetch=async(_,options)=>{
    const payload=JSON.parse(options.body),data=JSON.parse(payload.input);
    assert.equal(data.learningProgression.current.id,scenes[1].id);
    assert.equal(data.learningProgression.priorScripts[0].script,scripts[scenes[0].id]);
    if(payload.text.format.name==='lessonOpening'){
      drafts++;assert.match(payload.instructions,/한 차시의 연속 단계/);
      if(drafts===2)assert.deepEqual(data.previousIssues,['도입의 물방울 질문을 이어받아 주세요.']);
      return output({script});
    }
    assert.equal(payload.text.format.name,'lessonReview');reviews++;
    assert.match(payload.instructions,/연결성/);
    return output({approved:reviews>1,issues:reviews===1?['도입의 물방울 질문을 이어받아 주세요.']:[]});
  };
  try{
    const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://test.example'};
    const response=await worker.fetch(new Request('https://test/api/lesson-opening',{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify({plan:SAMPLE_PLAN,layout:SAMPLE_LAYOUT,context:{},teacher:{},point:scenes[1],sceneScripts:scripts})}),env);
    const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));
    assert.equal(drafts,2);assert.equal(reviews,2);assert.equal(data.script,script.trim());
  }finally{globalThis.fetch=old;}
});
