import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
import {SUBJECTS} from './curriculum.js';
import {SUBJECT_PERSPECTIVES,checkIntegrationReview} from './integration_perspectives.js';
import {renderIntegrationPanel} from '../integration_stage.js';
const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://demo.github.io'};
const plan='학교급: 초등학교\n학년: 5학년\n교과: 과학\n전개: 물을 아낄 수 있는 방법을 토론하고 이유를 설명한다.\n정리: 실천할 방법을 말한다.';
const quote='물을 아낄 수 있는 방법을 토론하고 이유를 설명한다.';
const body={plan,context:{grade:'5학년',subject:'과학',specialistTeachers:['국어']},lessonScripts:[{scene:'전개',script:quote}],history:[]};
const call=b=>worker.fetch(new Request('https://api.test/api/integration-feedback',{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(b)}),env);
const output=value=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});
const reviewed=(value,data)=>output({addsLearning:true,distinctFromPrevious:true,subjectGrounded:true,baselineQuote:data.candidate.planQuote,addedThinkingQuote:data.candidate.text,...value});
const draft=(subject='국어')=>({line:subject==='국어'?'절약하자는 주장과 이를 뒷받침하는 이유가 연결되는지 점검해 보세요.':'사용 시간과 사용량의 단위를 맞추어 비교하는 조건을 생각해 보세요.',intention:'새로운 판단 기준',sourceIds:[],location:'전개',planQuote:quote,cognition:subject==='국어'?{concept:'주장과 근거',thinking:'근거가 주장을 뒷받침하는지 판단',contribution:'절약 방법을 제시하는 데서 나아가 이유와 주장 사이의 관련성을 따짐',question:'그 이유가 왜 물을 아껴야 한다는 주장을 뒷받침할까요?'}:{concept:'단위와 비교 기준',thinking:'비교할 수량의 기준을 통일',contribution:'좋은 방법을 고르는 데서 나아가 양을 비교할 때 조건이 같은지 판단',question:'시간이 다른 두 사용량을 바로 비교해도 될까요?'}});

test('all selectable subjects have distinct conceptual, reasoning and evidence lenses',()=>{
  assert.deepEqual(Object.keys(SUBJECT_PERSPECTIVES),SUBJECTS);
  assert.equal(new Set(Object.values(SUBJECT_PERSPECTIVES).map(p=>p.thinking)).size,8);
  assert.ok(Object.values(SUBJECT_PERSPECTIVES).every(p=>p.concepts&&p.thinking&&p.evidence&&p.avoid));
});

test('review cannot approve by inventing a new cognitive contribution or ignoring a failed comparison',()=>{
  const candidate={...draft(),text:draft().line};
  const review={approved:true,addsLearning:true,distinctFromPrevious:true,subjectGrounded:true,baselineQuote:quote,addedThinkingQuote:candidate.text,reason:'검토 완료'};
  assert.equal(checkIntegrationReview(review,body,candidate).approved,true);
  for(const flag of ['addsLearning','distinctFromPrevious','subjectGrounded'])assert.equal(checkIntegrationReview({...review,[flag]:false},body,candidate).approved,false);
  assert.equal(checkIntegrationReview({...review,baselineQuote:'원래 수업에 없던 관찰 활동'},body,candidate).approved,false);
  assert.equal(checkIntegrationReview({...review,addedThinkingQuote:'실제로 제안하지 않은 주장의 타당성 검증'},body,candidate).approved,false);
});

test('first teacher cannot repeat the original plan even if a reviewer would approve',async()=>{
  const old=globalThis.fetch;let drafts=0,reviews=0;
  globalThis.fetch=async(_,options)=>{const p=JSON.parse(options.body),data=JSON.parse(p.input);
    if(p.text.format.name==='integrationReview'){reviews++;assert.deepEqual(data.subjectPerspective,SUBJECT_PERSPECTIVES.국어);assert.equal(data.plan,plan);return reviewed({approved:true,reason:'새로운 근거 판단 기준'},data);}
    drafts++;if(drafts===2)assert.match(data.correction,/원래 지도안/);return output(drafts===1?{...draft(),line:quote}:draft());};
  try{const res=await call(body),value=await res.json();assert.equal(res.status,200);assert.equal(drafts,2);assert.equal(reviews,1);assert.equal(value.turns.length,1);assert.notEqual(value.turns[0].text,quote);}finally{globalThis.fetch=old;}
});

test('semantic repetition of existing instruction is reviewed and repaired with no previous teachers',async()=>{
  const old=globalThis.fetch;let drafts=0,reviews=0;
  globalThis.fetch=async(_,options)=>{const p=JSON.parse(options.body),data=JSON.parse(p.input);
    if(p.text.format.name==='integrationReview'){reviews++;assert.match(p.instructions,/previous가 비어 있어도 원래 수업의 재진술은 거부/);assert.equal(data.lessonScripts[0].script,quote);assert.deepEqual(data.previous,[]);return reviewed({approved:reviews>1,reason:reviews===1?'원래 수업의 방법 토론과 이유 설명을 바꿔 말했습니다. 주장과 근거의 관련성 판단을 추가하세요.':'국어의 판단 기준을 더함'},data);}
    drafts++;if(drafts>1)assert.match(data.correction,/관련성 판단/);return output(drafts===1?{...draft(),line:'학생들이 물을 절약하는 방법을 이야기하고 그 까닭을 말하게 해보세요.'}:draft());};
  try{const value=await(await call(body)).json();assert.equal(drafts,2);assert.equal(reviews,2);assert.equal(value.turns[0].text,draft().line);}finally{globalThis.fetch=old;}
});

test('later subjects see earlier cognitive contributions; paraphrased overlap is rejected but a different lens at the same quote is kept',async()=>{
  const old=globalThis.fetch;let mathDrafts=0;
  globalThis.fetch=async(_,options)=>{const p=JSON.parse(options.body),data=JSON.parse(p.input);
    if(p.text.format.name==='integrationReview'){
      if(data.candidate.subject==='수학'){assert.equal(data.previous[0].subject,'국어');assert.deepEqual(data.previous[0].cognition,draft().cognition);return reviewed({approved:mathDrafts>1,reason:mathDrafts===1?'국어 교사의 근거와 주장 연결 의견과 목적이 같습니다. 수량 비교의 기준을 더하세요.':'같은 구절이지만 수량의 기준으로 확장'},data);}
      return reviewed({approved:true,reason:'국어 고유의 새 기여'},data);
    }
    if(data.subject==='수학'){mathDrafts++;assert.deepEqual(data.subjectPerspective,SUBJECT_PERSPECTIVES.수학);assert.equal(data.previous[0].subject,'국어');if(mathDrafts===1)return output({...draft('수학'),line:'어떤 까닭이 절약 제안을 지지하는지 짚게 해보세요.',cognition:{concept:'이유 연결',thinking:'주장과 이유를 짝짓기',contribution:'방법을 주장할 때 제시한 이유가 도움이 되는지 확인',question:'이 까닭이 절약하자는 생각에 도움이 되는 이유는 무엇인가요?'}});assert.match(data.correction,/국어 교사/);}
    return output(draft(data.subject));};
  try{const value=await(await call({...body,context:{...body.context,specialistTeachers:['국어','수학']}})).json();assert.equal(mathDrafts,2);assert.deepEqual(value.turns.map(t=>t.subject),['국어','수학']);assert.equal(value.turns[0].planQuote,value.turns[1].planQuote);assert.notEqual(value.turns[0].cognition.thinking,value.turns[1].cognition.thinking);}finally{globalThis.fetch=old;}
});

test('no useful contribution may be skipped even on the first round; persistent review issues are disclosed after three regenerations',async()=>{
  const old=globalThis.fetch;let calls=0;
  try{
    globalThis.fetch=async()=>{calls++;return output({...draft(),line:''});};
    let value=await(await call(body)).json();assert.equal(calls,1);assert.deepEqual(value.turns,[]);assert.match(value.notice,/구별되는 교과 관점/);
    calls=0;globalThis.fetch=async()=>{calls++;return output({...draft(),cognition:{...draft().cognition,thinking:''}});};
    value=await(await call(body)).json();assert.equal(calls,4);assert.equal(value.turns.length,1);assert.ok(value.turns[0].reviewWarnings.length);
  }finally{globalThis.fetch=old;}
});

test('new teaching perspective is shown safely while older feedback without cognitive fields remains readable',()=>{
  const turn={subject:'국어',text:'의견',planQuote:quote,cognition:{...draft().cognition,question:'<img src=x onerror=alert(1)>'}};
  const state={integration:{subjects:['국어'],turns:[turn,{subject:'국어',text:'이전 의견'}],status:'',draft:'',busy:false}};
  const html=renderIntegrationPanel(state,t=>`<p>${t.text}</p>`);assert.match(html,/기존 수업과의 차이/);assert.match(html,/학생의 사고 과정/);assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img/);assert.match(html,/이전 의견/);
});
