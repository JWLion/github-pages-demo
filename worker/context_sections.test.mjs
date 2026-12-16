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
