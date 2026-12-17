import {executionGuideFixture} from './review_fixture.mjs';
import {approvedOutputReview,approvedEnrichmentReview} from './review_fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
import {buildLessonScenes,findLessonScene} from '../lesson_scenes.js';
import {mergeContextPatch} from '../context_assistant.js';
import {BIG_FIVE_KEYWORDS} from '../persona_keywords.js';
import {revisionRequirements,checkCoverage} from './validation.js';
const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://demo.github.io'};
const call=(route,body)=>worker.fetch(new Request('https://api.test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body)}),env);
const output=value=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});
const plan='초등학교 5학년 수업. 도입: 생활 속 물 사용을 생각한다. 전개: 절약 방법과 그 이유를 토론한다. 정리: 실천할 방법을 설명한다.';
const script='오늘은 생활 속에서 물을 사용하는 때를 떠올려 보겠습니다. 예를 들어 손을 씻을 때 물이 꼭 필요한 순간을 생각해 볼까요? '.repeat(8);

test('three question rounds keep conversation and previous fields without further questions',async()=>{
  const original=globalThis.fetch;const history=[];let context={teachingStyle:'질문하고 기다리기',studentPersonas:[{id:'a',description:'말하기에 신중함',traits:{emotion:'긴장함'}},{id:'b',description:'호기심이 많음'}]};
  globalThis.fetch=async(_,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;const data=JSON.parse(JSON.parse(options.body).input);assert.equal(data.conversation.length,history.length);assert.equal(data.context.teachingStyle,'질문하고 기다리기');return output({questions:['더 알려주세요.'],updates:[{field:'classSize',value:'20명',sourceQuote:'20명'}],studentPersonas:[],specialistTeachers:[]});};
  try{for(let round=1;round<=3;round++){
    history.push({role:'assistant',text:'학급 정보를 알려주세요.',questions:['몇 명인가요?']},{role:'user',text:'20명'});
    const result=await(await call('context-assist',{context,history,message:'20명',questionRounds:round})).json();
    context=mergeContextPatch(context,result);assert.equal(context.classSize,'20명');assert.equal(context.studentPersonas[0].traits.emotion,'긴장함');assert.equal(context.studentPersonas.length,2);
    assert.equal(result.questions.length,round===3?0:1);
  }const stopped=await(await call('context-assist',{context,history,questionRounds:3,message:'',focusPersonaId:'a'})).json();assert.deepEqual(stopped.questions,[]);
  }finally{globalThis.fetch=original;}
});

test('partial persona changes preserve earlier descriptions and other students; Big Five has five pairs',()=>{
  const old={studentPersonas:[{id:'a',description:'발표를 기다림',keywords:['신중함'],traits:{emotion:'기대함'}},{id:'b',description:'직접 작성'}]};
  const merged=mergeContextPatch(old,{studentPersonas:[{description:'질문을 잘함',keywords:[BIG_FIVE_KEYWORDS[0]],traits:{interest:'과학'}}]});
  assert.equal(merged.studentPersonas.length,2);assert.match(merged.studentPersonas[0].description,/발표를 기다림/);assert.match(merged.studentPersonas[0].description,/질문을 잘함/);assert.equal(merged.studentPersonas[0].traits.emotion,'기대함');assert.equal(merged.studentPersonas[1].description,'직접 작성');assert.equal(BIG_FIVE_KEYWORDS.length,10);assert.equal(new Set(BIG_FIVE_KEYWORDS.map(k=>k.split(' · ')[0])).size,5);
});

test('scenes follow grounded lesson sections and selected attention maps to correct scene',()=>{
  const scenes=buildLessonScenes(plan,{flow:[{label:'1차시',steps:[{stage:'도입',content:'생활 속 물 사용을 생각한다.'},{stage:'전개',content:'절약 방법과 그 이유를 토론한다.'},{stage:'가짜',content:'자료에 없는 실험을 한다.'},{stage:'정리',content:'실천할 방법을 설명한다.'}]}]});
  assert.equal(scenes.length,3);assert.equal(findLessonScene(scenes,{quote:'절약 방법과 그 이유를 토론한다.'}),1);assert.notEqual(scenes[1].quote,scenes[2].quote);assert.ok(scenes.every(s=>plan.includes(s.quote)));
});

test('unsupported tools trigger three regenerations then an explicit review warning',async()=>{
  const original=globalThis.fetch;globalThis.fetch=async(_,options)=>JSON.parse(options.body).text.format.name==='lessonOpening'?output({script:script+'태블릿을 켜고 패들렛에 올려 주세요.'}):output({approved:true,issues:[]});
  try{const r=await call('lesson-opening',{plan,context:{devices:'기기 없음'},teacher:{},point:{quote:'생활 속 물 사용을 생각한다.'}});assert.equal(r.status,200);const value=await r.json();assert.equal(value.validated,false);assert.ok(value.reviewWarnings.some(i=>i.includes('태블릿')));assert.ok(value.script);assert.equal(value.verification.regenerations,3);}finally{globalThis.fetch=original;}
});

test('targeted student responses undergo independent review; persistent repetition is marked for review at the retry limit',async()=>{
  const original=globalThis.fetch;let drafts=0,reviews=0;const previous=[{role:'student',text:'물을 아껴야 한다고 생각해요.'}];
  globalThis.fetch=async(_,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;const p=JSON.parse(options.body),data=JSON.parse(p.input);if(p.text.format.name==='dialogueReview'){reviews++;assert.equal(data.persona.id,'s2');assert.match(data.persona.personaKeyword,/외향성/);return output({approved:true,reason:'구체적인 새 질문'});}assert.equal(data.student.id,'s2');drafts++;return output({line:drafts===1?previous[0].text:'비누칠하는 동안 수도를 잠그면 얼마나 아낄 수 있나요?',signal:'절약 방법의 효과 질문',simulationState:{knowledge:[],emotion:'궁금함',memory:'물 절약'}});};
  try{const body={plan,context:{},teacher:{},point:{title:'도입'},students:[{id:'s1',name:'학생1'},{id:'s2',name:'학생2',personaKeyword:BIG_FIVE_KEYWORDS[4]}],targetStudentIds:['s2'],transcript:previous,opening:{script,completed:true}};
    const result=await(await call('simulate',body)).json();assert.equal(drafts,2);assert.equal(reviews,1);assert.equal(result.turns.length,1);assert.equal(result.turns[0].studentId,'s2');
    globalThis.fetch=async()=>output({line:previous[0].text});const rejected=await(await call('simulate',body)).json();assert.equal(rejected.turns.length,1);assert.ok(rejected.turns[0].reviewWarnings.length);
  }finally{globalThis.fetch=original;}
});

test('final plan repairs a missing request and verifies it again before returning',async()=>{
  const original=globalThis.fetch;let writes=0,checks=0;const request='짝과 먼저 의견을 나누는 시간을 추가해 주세요.';
  globalThis.fetch=async(_,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;const p=JSON.parse(options.body),data=JSON.parse(p.input);if(p.text.format.name==='final'){writes++;return output({title:'물 절약',revisedPlan:plan+(writes>1?'\n짝과 먼저 의견을 나누는 시간을 갖는다.':''),changeLog:[request],executionGuide:executionGuideFixture,sessionExamples:[],studentOpinions:[]});}
    if(p.text.format.name==='finalReview'){checks++;return output({...approvedEnrichmentReview(data),approved:true,complete:true,grounded:true,consistent:true,checks:data.requirements.map(r=>({requestId:r.id,status:writes>1?'reflected':'missing',evidenceIds:writes>1?[data.evidence.find(e=>e.text.includes('짝과 먼저')).id]:[],reason:writes>1?'본문에 반영':'변경 기록에만 있고 본문에는 없음'})),issues:[]});}
    return output({title:'물 절약',identity:{schoolLevel:'초등학교'},objectives:[],evaluation:[],flow:[],notes:[]});};
  try{const r=await call('final',{plan,context:{},feedback:request,approved:[]});assert.equal(r.status,200);const result=await r.json();assert.equal(writes,2);assert.equal(checks,2);assert.equal(result.validation.repairCount,1);assert.ok(result.validation.checks.every(c=>c.reflected));assert.match(result.revisedPlan,/짝과 먼저/);}finally{globalThis.fetch=original;}
});

test('coverage cannot be faked by a change log or fabricated evidence',()=>{
  const requirements=revisionRequirements('활동지를 추가해 주세요.',[],'원래 시간을 유지한다.');const result={revisedPlan:plan,changeLog:['활동지를 추가했다.'],executionGuide:executionGuideFixture,sessionExamples:[]};
  const checked=checkCoverage({checks:[{requestId:requirements[0].id,status:'reflected',evidenceIds:['invented'],evidenceQuote:'활동지를 추가했다.'},{requestId:requirements[1].id,status:'not_applicable',evidenceIds:[],reason:'생략'}]},requirements,result);assert.ok(checked.every(c=>!c.reflected&&!c.notApplicable));
});

test('unresolved final requests return the last draft and honest coverage after bounded repair',async()=>{
  const original=globalThis.fetch;let writes=0;globalThis.fetch=async(_,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;const p=JSON.parse(options.body),data=JSON.parse(p.input);if(p.text.format.name==='layout')return output({title:'수업',identity:{},objectives:[],evaluation:[],flow:[],notes:[]});if(p.text.format.name==='final'){writes++;return output({title:'수업',revisedPlan:plan,changeLog:[],executionGuide:executionGuideFixture,sessionExamples:[],studentOpinions:[]});}return output({...approvedEnrichmentReview(data),approved:true,complete:true,grounded:true,consistent:true,checks:data.requirements.map(r=>({requestId:r.id,status:'missing',evidenceIds:[],reason:'반영 안 됨'})),issues:[]});};
  try{const r=await call('final',{plan,context:{},feedback:'학생이 서로 질문하는 시간을 추가해 주세요.',approved:[]});assert.equal(r.status,200);const result=await r.json();assert.ok(result.revisedPlan);assert.equal(result.validation.checked,false);assert.equal(result.validation.repairCount,3);assert.ok(result.validation.checks.some(c=>!c.reflected));assert.ok(result.reviewWarnings.length);assert.equal(writes,4);}finally{globalThis.fetch=original;}
});
