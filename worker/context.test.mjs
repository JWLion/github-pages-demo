import {approvedOutputReview} from './review_fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
import corpus from './curriculum_data.js';
import {retrieveCurriculum,SUBJECTS,selectedSubjects} from './curriculum.js';
import {mergeContextPatch} from '../context_assistant.js';
import {groundContextResult} from './context_grounding.js';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://demo.github.io'};
const plan='수업명: 환경과 에너지. 초등학교 5학년 학생들이 에너지 자료를 해석하고 문제 해결 방법을 토론합니다.';
const call=(route,data)=>worker.fetch(new Request('https://worker.test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(data)}),env);
const output=value=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});

test('all eight subjects retrieve real pages with achievement standards',()=>{
  assert.equal(corpus.documents.length,8);
  assert.equal(corpus.documents.filter(d=>d.ocr).length,1);
  for(const doc of corpus.documents){const bytes=readFileSync(new URL('../Rag/'+doc.file,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),doc.sha256);}
  for(const subject of SUBJECTS){
    const sources=retrieveCurriculum(subject,'에너지 자료 해석 토론 환경 문제 해결','초등학교 5학년');
    assert.ok(sources.length>0,subject);
    assert.ok(sources.some(s=>s.codes.length),subject);
    for(const s of sources){assert.equal(s.subject,subject);assert.ok(corpus.chunks.some(c=>c.id===s.id&&c.text===s.text));assert.ok(s.page>0);}
  }
  assert.deepEqual(selectedSubjects({specialistTeachers:['수학','수학','악성 교사']}),['수학']);
});

test('context enrichment rejects invented facts and assistant-only evidence',async()=>{
  const old=globalThis.fetch;
  globalThis.fetch=async(_,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;
    const request=JSON.parse(options.body);assert.equal(request.store,false);
    return output({reply:'기기를 정리했습니다.',questions:['발표가 어려운 학생은 어떤 도움이 필요한가요?'],updates:[{field:'devices',value:'모둠별 기기',sourceQuote:'모둠마다 태블릿이 있어요'},{field:'classSize',value:'99명',sourceQuote:'99명입니다'},{field:'wifi',value:'임의 값',sourceQuote:'모둠마다 태블릿이 있어요'},{field:'__proto__',value:'bad',sourceQuote:'모둠마다 태블릿이 있어요'}],studentPersonas:[],specialistTeachers:[{subject:'과학',sourceQuote:'과학 선생님도 추가해 주세요'}]});
  };
  try {
    const res=await call('context-assist',{plan,context:{teachingStyle:'기다려 줍니다'},history:[{role:'assistant',text:'99명입니다'}],message:'모둠마다 태블릿이 있어요. 과학 선생님도 추가해 주세요'});
    assert.equal(res.status,200);const r=await res.json();assert.equal(r.updates.length,1);assert.deepEqual(r.specialistTeachers,['과학']);
    const merged=mergeContextPatch({teachingStyle:'기다려 줍니다',studentPersonas:[{id:'existing',description:'내 설정'}]},r);
    assert.equal(merged.teachingStyle,'기다려 줍니다');assert.equal(merged.studentPersonas[0].id,'existing');assert.equal(merged.devices,'모둠별 기기');
  } finally {globalThis.fetch=old;}
});

test('uploaded audio is transcribed without feedback-specific summarization',async()=>{
  const old=globalThis.fetch;let count=0;
  globalThis.fetch=async(url,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;count++;assert.ok(url.endsWith('/audio/transcriptions'));assert.equal(options.body.get('model'),'gpt-transcribe');return Response.json({text:'모둠별로 태블릿을 사용합니다.'});};
  try {const res=await call('context-transcribe',{base64:btoa('audio'),mime:'audio/x-m4a'});assert.equal(res.status,200);assert.equal((await res.json()).transcript,'모둠별로 태블릿을 사용합니다.');assert.equal(count,2);}finally{globalThis.fetch=old;}
});

test('opening context chat does not autofill from a lesson plan or old conversation',async()=>{
  const old=globalThis.fetch;globalThis.fetch=async()=>{throw new Error('Must not call AI before a teacher message');};
  try {
    const r=await (await call('context-assist',{plan:'고등학교 3학년. 45분 수업. 학생 30명. 과학 교사를 추가한다.',context:{},history:[{role:'user',text:'이전에는 중학교였어요.'}],message:''})).json();
    assert.deepEqual(r.updates,[]);assert.deepEqual(r.studentPersonas,[]);assert.deepEqual(r.specialistTeachers,[]);assert.ok(r.questions.length);
  }finally{globalThis.fetch=old;}
});

test('only latest teacher quotes can change fields; plan and invented values are rejected',async()=>{
  const old=globalThis.fetch;
  globalThis.fetch=async(_,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;
    const input=JSON.parse(JSON.parse(options.body).input);
    assert.equal('plan' in input,false);assert.equal('history' in input,false);
    assert.deepEqual(input.teacherHistory,[{text:'예전 학생 수는 30명이었어요.'}]);
    return output({reply:'고등학교로 설정했습니다.',questions:[],updates:[
      {field:'grade',value:'고등학교',sourceQuote:'고등학교'},
      {field:'grade',value:'중학교 3학년',sourceQuote:'초등학교 5학년'},
      {field:'grade',value:'초등학교 5학년',sourceQuote:'초등학교 5학년'},
      {field:'classSize',value:'30명',sourceQuote:'30명'},
      {field:'classSize',value:'20명',sourceQuote:'20명'},
      {field:'resources',value:'프로젝터',sourceQuote:'프로젝터'}
    ],studentPersonas:[{description:'계획서에만 있는 학생',keywords:[],sourceQuote:'고등학교 학생'}],specialistTeachers:[{subject:'과학',sourceQuote:'과학 교사'}]});
  };
  try {
    const response=await call('context-assist',{plan:'고등학교 학생이 프로젝터로 실험하는 수업. 과학 교사.',context:{},history:[{role:'user',text:'예전 학생 수는 30명이었어요.'},{role:'assistant',text:'프로젝터가 있어요.'}],message:'초등학교 5학년 20명입니다.'});
    assert.equal(response.status,200);const r=await response.json();
    assert.deepEqual(r.updates.map(u=>[u.field,u.value]),[['grade','초등학교 5학년'],['classSize','20명']]);
    assert.deepEqual(r.studentPersonas,[]);assert.deepEqual(r.specialistTeachers,[]);
    assert.doesNotMatch(r.reply,/고등학교/);
  }finally{globalThis.fetch=old;}
});

test('personas retain only spoken traits and ambiguous environment claims are left blank',()=>{
  const quote='한국말이 아직 어렵대요';
  const r=groundContextResult({updates:[{field:'wifi',value:'사용 가능',sourceQuote:'인터넷은 사용 가능하지 않아요'},{field:'devices',value:'모둠별 기기',sourceQuote:'모둠별 기기는 없어요'}],studentPersonas:[{description:'한국어가 어려우므로 시각 자료와 협동학습을 선호한다.',keywords:['시각 자료 선호'],sourceQuote:quote}]},`인터넷은 사용 가능하지 않아요. 모둠별 기기는 없어요. ${quote}`,[],SUBJECTS);
  assert.deepEqual(r.updates.map(u=>[u.field,u.value]),[['wifi','사용 어려움']]);assert.equal(r.studentPersonas[0].description,quote);assert.deepEqual(r.studentPersonas[0].keywords,[]);
});

test('integration evaluation gives selected teachers their own curriculum and reviewed feedback',async()=>{
  const old=globalThis.fetch;const received=[];
  globalThis.fetch=async(_,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;
    const p=JSON.parse(options.body),data=JSON.parse(p.input); received.push({schema:p.text.format.name,data});
    if(p.text.format.name==='integrationReview')return output({approved:true,addsLearning:true,distinctFromPrevious:true,subjectGrounded:true,baselineQuote:data.candidate.planQuote,addedThinkingQuote:data.candidate.text,reason:'교과별 새 관점'});
    assert.equal(p.text.format.name,'specialistFeedback');const subject=data.curriculumSources[0].subject;
    return output({line:subject==='수학'?'자료의 수치를 비교하고 차이를 설명해 보세요.':'에너지를 절약할 수 있는 방법과 근거를 연결해 보세요.',intention:'융합',location:'자료 해석',planQuote:'에너지 자료를 해석하고 문제 해결 방법을 토론합니다.',sourceIds:[data.curriculumSources[0].id,'invented'],cognition:subject==='수학'?{concept:'단위',thinking:'같은 단위로 비교',contribution:'자료 읽기에 단위를 맞추는 기준 추가',question:'시간이 다르면 수치를 바로 비교해도 될까요?'}:{concept:'원인과 결과',thinking:'설명을 확인할 증거 구분',contribution:'효과의 추측을 확인 가능한 증거와 구별',question:'그 방법의 효과를 확인하려면 무엇이 같아야 할까요?'}});
  };
  try {
    const script='여러분, 오늘은 에너지 자료의 가로축과 세로축의 단위를 먼저 살펴봅시다. '.repeat(8);
    const res=await call('integration-feedback',{plan,context:{grade:'초등학교 5학년',specialistTeachers:['수학','과학']},transcript:[{role:'student',text:'단위를 모르겠어요.'}],lessonScripts:[script]});
    assert.equal(res.status,200);const {turns}=await res.json();
    assert.deepEqual(turns.map(t=>t.speaker),['수학 교사','과학 교사']);assert.equal(turns[0].sources.length,1);
    const generations=received.filter(r=>r.schema==='specialistFeedback');
    assert.ok(generations[0].data.curriculumSources.every(s=>s.subject==='수학'));
    assert.ok(generations[1].data.previous.some(t=>t.subject==='수학'));
    assert.ok(received.every(r=>r.data.lessonScripts[0]===script));
  } finally {globalThis.fetch=old;}
});
