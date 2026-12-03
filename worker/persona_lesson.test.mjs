import {approvedOutputReview} from './review_fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
import {PERSONA_CRITERIA,missingPersonaQuestions} from '../persona_profile.js';
import {groundContextResult} from './context_grounding.js';
import {mergeContextPatch} from '../context_assistant.js';
const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://demo.github.io'};
const call=(route,body)=>worker.fetch(new Request('https://api.test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body)}),env);
const output=value=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});
const plan='자료의 그래프와 단위를 읽고 일상 속 에너지 사용을 비교하는 수업입니다.';
const script='여러분, 오늘은 그래프의 가로축과 세로축을 함께 살펴보겠습니다. 숫자 옆 단위를 확인해 보세요.\n\n'.repeat(27);

test('CSV catalog covers all dimensions and followups advance after supplied answers',()=>{
  assert.equal(PERSONA_CRITERIA.length,22);assert.ok(PERSONA_CRITERIA.every(c=>c.id!=='major'&&!c.label.includes('�')));
  const context={grade:'초등학교 5학년',studentPersonas:[{id:'a',traits:{}},{id:'b',traits:{}}]};
  assert.ok(missingPersonaQuestions(context,'b').every(q=>q.startsWith('가상 학생 2')));
  context.studentPersonas[1].traits={priorKnowledge:'그래프 읽기를 처음 배움',misconceptions:'없음',achievement:'모름'};
  const questions=missingPersonaQuestions(context,'b');
  assert.match(questions[0],/Big Five/);assert.ok(questions.every(q=>!q.includes('나이')));
});

test('persona evidence updates the intended student without inventing traits or losing manual edits',()=>{
  const context={studentPersonas:[{id:'a',description:'직접 적은 내용',traits:{emotion:'기대함'}},{id:'b',traits:{hobbies:'축구'}}]};
  const result=groundContextResult({personaUpdates:[
    {personaId:'b',field:'misconceptions',value:'온도와 열을 혼동해요',sourceQuote:'온도와 열을 혼동해요'},
    {personaId:'b',field:'achievement',value:'상',sourceQuote:'온도와 열을 혼동해요'},
    {personaId:'a',field:'gender',value:'여성',sourceQuote:'여성'},
    {personaId:'unknown',field:'emotion',value:'긴장',sourceQuote:'긴장'},
    {personaId:'b',field:'age',value:'긴장',sourceQuote:'긴장'}
  ]},'가상 학생 2는 온도와 열을 혼동해요. 긴장해요.',[],[],context);
  assert.equal(result.personaUpdates.length,1);
  const merged=mergeContextPatch(context,result);
  assert.equal(merged.studentPersonas[0].description,'직접 적은 내용');
  assert.deepEqual(merged.studentPersonas[1].traits,{hobbies:'축구',misconceptions:'온도와 열을 혼동해요'});
  assert.deepEqual(context.studentPersonas[1].traits,{hobbies:'축구'});
});

test('focused persona questions require no fabricated facts or model call',async()=>{
  const old=globalThis.fetch;globalThis.fetch=()=>{throw Error('Unexpected API call');};
  try{const r=await (await call('context-assist',{context:{studentPersonas:[{id:'a'},{id:'b'}]},focusPersonaId:'b',message:''})).json();assert.equal(r.updates.length,0);assert.equal(r.questions.length,3);assert.ok(r.questions.every(q=>q.includes('학생 2')));}finally{globalThis.fetch=old;}
});

test('explicit focused interview retains only supported student fields',async()=>{
  const old=globalThis.fetch;
  globalThis.fetch=async(_,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;const p=JSON.parse(options.body),input=JSON.parse(p.input);assert.equal(p.text.format.name,'personaInterview');assert.equal(input.persona.id,'b');assert.equal(input.personaCriteria.length,22);return output({traits:[{field:'emotion',value:'기대해요',sourceQuote:'학생 2는 기대해요'},{field:'achievement',value:'상',sourceQuote:'학생 2는 기대해요'}],questions:['어떤 점에 흥미가 있나요?']});};
  try{const r=await (await call('context-assist',{context:{studentPersonas:[{id:'a'},{id:'b'}]},focusPersonaId:'b',message:'학생 2는 기대해요'})).json();assert.equal(r.personaUpdates.length,1);assert.equal(r.personaUpdates[0].personaId,'b');assert.deepEqual(r.updates,[]);}finally{globalThis.fetch=old;}
});

test('agent setup preserves supplied traits and leaves unspecified student facts unspecified',async()=>{
  const old=globalThis.fetch;globalThis.fetch=async(_,options)=>approvedOutputReview(options)||output({styleSummary:'관찰 중심',flow:[],sampleLine:''});
  try{const r=await (await call('setup',{plan,context:{studentPersonas:[{traits:{misconceptions:'축을 혼동함',emotion:'긴장함'},description:'발표에 신중함'}]}})).json();assert.equal(r.students[0].priorKnowledge,'미지정');assert.equal(r.students[0].name,'가상 학생 1');assert.equal(r.students[0].traits.misconceptions,'축을 혼동함');assert.equal(r.students[0].simulationState.emotion,'긴장함');assert.equal(r.students[0].contextNote,'발표에 신중함\n수업시간에 떠듦');assert.deepEqual(r.students[0].behaviors,['수업시간에 떠듦']);}finally{globalThis.fetch=old;}
});

test('reaction generation is gated by completed opening and carries evolving student memory',async()=>{
  const old=globalThis.fetch;let calls=0;
  const simulationState={knowledge:[{concept:'단위',status:'혼동',evidence:'아직 두 축을 혼동함'}],emotion:'궁금함',memory:'단위를 물었음'};
  globalThis.fetch=async(_,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;calls++;const p=JSON.parse(options.body),data=JSON.parse(p.input);assert.equal(data.lessonScript,script);if(p.text.format.name==='dialogueReview')return output({approved:true,reason:'새로운 학습 질문'});assert.equal(data.student.traits.misconceptions,'축을 혼동함');assert.deepEqual(data.student.simulationState,simulationState);return output({line:calls===1?'가로축이 시간인가요?':'세로축의 숫자가 커지면 에너지를 더 많이 쓴 건가요?',signal:'단위 질문',simulationState});};
  try{
    const body={plan,context:{},teacher:{name:'주교사'},students:[{id:'s1',name:'가상 학생 1',traits:{misconceptions:'축을 혼동함'},simulationState}],point:{title:'자료 해석'},transcript:[]};
    assert.equal((await call('simulate',body)).status,400);assert.equal(calls,0);
    const r=await (await call('simulate',{...body,opening:{script,completed:true}})).json();
    assert.equal(r.turns.length,1);assert.equal(r.turns[0].role,'student');assert.deepEqual(r.turns[0].simulationState,simulationState);
    const next=await (await call('simulate',{...body,opening:{script,completed:true},transcript:r.turns})).json();assert.equal(next.turns.length,1);assert.equal(next.turns[0].role,'student');
  }finally{globalThis.fetch=old;}
});

test('opening uses selected lesson and teacher style; spoken script comes from actual audio output',async()=>{
  const old=globalThis.fetch;let speechCalls=0;
  globalThis.fetch=async(url,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;
    if(url.endsWith('/audio/transcriptions'))return Response.json({text:script});
    const p=JSON.parse(options.body);assert.equal(p.store,false);
    if(url.endsWith('/chat/completions')){speechCalls++;assert.equal(p.model,'gpt-audio-1.5');assert.equal(p.audio.format,'mp3');assert.equal(JSON.parse(p.messages[1].content).script,script.trim());return Response.json({choices:[{finish_reason:'stop',message:{audio:{data:btoa('test wav'),transcript:script+' 질문을 생각해 보세요.'}}}]});}
    const input=JSON.parse(p.input);assert.equal(input.context.teachingStyle,'질문하고 기다리기');if(p.text.format.name==='lessonReview')return output({approved:true,issues:[]});assert.equal(input.point.title,'그래프 단위');return output({script});
  };
  try{
    const opening=await (await call('lesson-opening',{plan,context:{teachingStyle:'질문하고 기다리기'},teacher:{name:'주교사'},point:{title:'그래프 단위'}})).json();assert.equal(opening.script,script.trim());assert.equal(opening.validated,true);
    const speech=await (await call('lesson-speech',{script})).json();assert.equal(speech.mime,'audio/mpeg');assert.equal(speech.script,(script+' 질문을 생각해 보세요.').trim());assert.equal(speechCalls,1);
    assert.equal((await call('lesson-speech',{script:'너무 짧음'})).status,400);assert.equal(speechCalls,1);
  }finally{globalThis.fetch=old;}
});
