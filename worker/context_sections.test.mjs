import test from 'node:test';
import assert from 'node:assert/strict';
import {renderContextStage} from '../context_stage.js';
import {CONTEXT_SECTIONS,scopedContextResult} from '../context_sections.js';
import {createContextAssistant} from '../context_controller.js';
import {generateReviewed} from './output_review.js';
import worker from './worker.js';

test('all four context sections have voice controls and exactly one open body',()=>{
  for(const activeSection of Object.keys(CONTEXT_SECTIONS)){
    const html=renderContextStage({studentPersonas:[]},[],{activeSection,open:true,messages:[],changes:[],questions:[]});
    assert.equal((html.match(/data-action="context-voice"/g)||[]).length,4);
    assert.equal((html.match(/aria-expanded="true"/g)||[]).length,1);
    assert.equal((html.match(/id="context-body-[^"]+" hidden/g)||[]).length,3);
    assert.match(html,/class="context-columns"/);assert.doesNotMatch(html,/type="file"|녹음 파일 업로드|녹음파일 업로드/);
    assert.match(html,/전체 내용 확인한 후 검토 여부에 체크해주세요/);
  }
});
test('section filters keep only relevant fields and student patches',()=>{
  const result={updates:Object.values(CONTEXT_SECTIONS).flatMap(s=>s.fields.map(field=>({field,value:'x'}))),studentPersonas:[{id:'a'}],personaUpdates:[{personaId:'a'}]};
  for(const [section,spec] of Object.entries(CONTEXT_SECTIONS)){
    const scoped=scopedContextResult(result,section);
    assert.deepEqual(scoped.updates.map(u=>u.field),spec.fields);
    assert.equal(scoped.studentPersonas.length,section==='students'?1:0);
    assert.equal(scoped.personaUpdates.length,section==='students'?1:0);
  }
});

test('teacher voice mode keeps the original questions above the controls without a duplicate answer box',()=>{
  const state={activeSection:'teacher',open:true,messages:[],changes:[],questions:[]};
  const context={teachingStyle:'학생의 답을 기다립니다.',teacherPriorities:'모든 학생이 참여합니다.',studentPersonas:[]};
  const html=renderContextStage(context,[],state);
  assert.equal((html.match(/id="teachingStyle"/g)||[]).length,1);
  assert.equal((html.match(/id="teacherPriorities"/g)||[]).length,1);
  assert.doesNotMatch(html,/말로 함께 채우기|id="context-message"|교사 페르소나 설정에 대한 답변/);
  assert.ok(html.indexOf('id="teachingStyle"')<html.indexOf('data-action="context-record"'));
  assert.ok(html.indexOf('id="teacherPriorities"')<html.indexOf('data-action="context-send"'));
  assert.match(html,/학생의 답을 기다립니다/);assert.match(html,/모든 학생이 참여합니다/);
  assert.match(html,/음성모드 끄기/);
  const recording=renderContextStage(context,[],{...state,recording:true});
  assert.match(recording,/data-action="context-record" >■ 녹음 종료/);
  assert.match(recording,/data-action="context-send" disabled/);
  const closed=renderContextStage(context,[],{...state,open:false});
  assert.match(closed,/id="teachingStyle"/);assert.doesNotMatch(closed,/data-action="context-send"/);
});

test('teacher auto-fill submits the original fields and keeps unrelated context unchanged',async()=>{
  let context={teachingStyle:'질문한 뒤 기다립니다.',teacherPriorities:'모두의 참여를 존중합니다.',grade:'4학년',studentPersonas:[{id:'a',name:'김하린'}]};
  const requests=[],notices=[];
  const assistant=createContextAssistant({getContext:()=>context,setContext:c=>context=c,render:()=>{},toast:m=>notices.push(m),api:async(route,body)=>{
    requests.push(body);return {reply:'정리했습니다.',updates:[{field:'teachingStyle',value:'질문 후 학생이 생각할 시간을 줍니다.'},{field:'grade',value:'6학년'}],questions:['어떤 말투로 격려하시나요?'],verification:{checked:true}};
  }});
  assistant.selectSection('teacher',true);await assistant.send();
  assert.equal(requests[0].section,'teacher');
  assert.equal(requests[0].message,'평소 수업 방식과 말투: 질문한 뒤 기다립니다.\n수업에서 지키고 싶은 원칙: 모두의 참여를 존중합니다.');
  assert.equal(context.teachingStyle,'질문 후 학생이 생각할 시간을 줍니다.');
  assert.equal(context.teacherPriorities,'모두의 참여를 존중합니다.');assert.equal(context.grade,'4학년');
  context.teacherPriorities='실수해도 다시 도전하도록 격려합니다.';
  await assistant.send();assert.equal(requests[1].history[0].text,requests[0].message);
  assert.match(requests[1].message,/다시 도전/);assert.equal(assistant.state.questionRounds,2);
  context={studentPersonas:[]};await assistant.send();assert.equal(requests.length,2);assert.equal(notices.length,1);
});

test('teacher voice transcription fills the existing fields and can be edited before sending again',async()=>{
  let context={teacherPriorities:'실수를 존중합니다.',classSize:'24명',studentPersonas:[]};const routes=[];
  const transcript='짧은 질문을 하고 답할 시간을 충분히 줍니다.';
  const assistant=createContextAssistant({getContext:()=>context,setContext:c=>context=c,render:()=>{},toast:()=>{},blobBase64:async()=> 'test-audio',api:async(route,body)=>{
    routes.push(route);if(route==='context-transcribe')return {transcript};
    assert.equal(body.section,'teacher');assert.equal(body.message,transcript);
    return {reply:'수업 방식에 반영했습니다.',updates:[{field:'teachingStyle',value:transcript}],questions:[],verification:{checked:true}};
  }});
  assistant.selectSection('teacher',true);
  await assistant.audio(new Blob(['test'],{type:'audio/webm'}));
  assert.deepEqual(routes,['context-transcribe','context-assist']);assert.equal(context.teachingStyle,transcript);
  assert.equal(context.teacherPriorities,'실수를 존중합니다.');assert.equal(context.classSize,'24명');
  assert.equal(assistant.state.transcript,transcript);assert.equal(assistant.state.busy,false);
  assistant.toggle();assert.equal(assistant.state.open,false);assert.equal(context.teachingStyle,transcript);
});
test('section conversations and input values survive switching, with three question rounds total',async()=>{
  let context={resources:'칠판',studentPersonas:[{id:'a',name:'김하린'}]};const requests=[];
  const assistant=createContextAssistant({getContext:()=>context,setContext:c=>context=c,render:()=>{},toast:()=>{},api:async(route,body)=>{
    requests.push(body);return {reply:'확인했습니다',updates:body.section==='basic'?[{field:'classSize',value:'24명'},{field:'resources',value:'잘못된 덮어쓰기'}]:[],questions:['추가 질문'],verification:{checked:true}};
  }});
  assistant.selectSection('basic',true);assistant.state.draft='24명';assistant.send();await new Promise(r=>setImmediate(r));
  assistant.state.draft='기본정보 이어쓰기';assistant.selectSection('teacher',true);
  assistant.state.draft='질문하고 기다려요';assistant.send();await new Promise(r=>setImmediate(r));
  assistant.selectSection('basic',true);assert.equal(assistant.state.draft,'기본정보 이어쓰기');assert.equal(assistant.state.messages.length,2);
  assistant.send();await new Promise(r=>setImmediate(r));assistant.selectSection('students',true);
  assistant.state.draft='발표를 어려워해요';assistant.send();await new Promise(r=>setImmediate(r));
  assert.equal(context.resources,'칠판');assert.equal(context.classSize,'24명');assert.equal(requests[2].history[0].text,'24명');
  assert.equal(requests[3].questionRounds,3);assert.deepEqual(assistant.state.questions,[]);
});
test('backend section scope is applied before verification and cannot alter other sections',async()=>{
  const old=globalThis.fetch;const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://demo.github.io'};
  globalThis.fetch=async(_,options)=>{const p=JSON.parse(options.body),d=JSON.parse(p.input);let result;
    if(p.text.format.name==='context')result={updates:[{field:'devices',value:'학생 개인 기기',sourceQuote:'학생마다 태블릿이 있어요.'}],studentPersonas:[],personaUpdates:[],specialistTeachers:[],questions:[]};
    else{assert.deepEqual(d.reviewContract.sectionFields,CONTEXT_SECTIONS.environment.fields);assert.deepEqual(d.candidate.updates.map(u=>u.field),['devices']);result={approved:true,complete:true,grounded:true,consistent:true,issues:[]};}
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(result)}]}]});
  };
  try{const res=await worker.fetch(new Request('https://api.test/api/context-assist',{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify({section:'environment',message:'초등학교 4학년 24명입니다. 학생마다 태블릿이 있어요.',context:{grade:'3학년'}})}),env);assert.equal(res.status,200);const r=await res.json();assert.deepEqual(r.updates.map(u=>u.field),['devices']);}finally{globalThis.fetch=old;}
});
test('no generated result, authentication failures, and cancellation remain errors',async()=>{
  let attempts=0;
  await assert.rejects(generateReviewed({operation:'feedback',generate:async()=>{attempts++;throw Object.assign(Error('bad JSON'),{invalidModelOutput:true});},review:()=>{throw Error('unreachable');}}),e=>e.validationFailed);
  assert.equal(attempts,4);attempts=0;
  await assert.rejects(generateReviewed({operation:'feedback',generate:async()=>{attempts++;throw Error('API key invalid');},review:()=>{}}),/API key invalid/);assert.equal(attempts,1);
  const controller=new AbortController();controller.abort();
  await assert.rejects(generateReviewed({operation:'feedback',signal:controller.signal,generate:()=>assert.fail('must not generate'),review:()=>{}}),e=>e.name==='AbortError');
});
