import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
import {extractEnvironmentUpdates} from '../context_options.js';
import {explicitContextFacts} from './context_facts.js';
import {mergeContextPatch} from '../context_assistant.js';
import {createContextAssistant} from '../context_controller.js';

const speech='이 수업은 3학년 아이들하고 하는 수업이고, 모둠마다 태블릿이 다섯 대씩 있어서 1인 1디바이스를 가지고 있어. 그리고 좀 과하게 적극적으로 수업에 참여하는 학생들뿐만 아니라 발표를 잘 안 하는 학생들이나 소극적인 학생들도 주도적으로 참여할 수 있는 수업을 하고 싶고, 그 반응이 궁금해.';
const ok={approved:true,complete:true,grounded:true,consistent:true,issues:[]};
const output=value=>Response.json({output:[{content:[{type:'output_text',text:typeof value==='string'?value:JSON.stringify(value)}]}]});
const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://demo.github.io'};
const call=(route,body)=>worker.fetch(new Request('https://worker.test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body)}),env);

test('group allocation with explicit one-device-per-student is not contradictory',()=>{
  const updates=extractEnvironmentUpdates(speech);
  assert.equal(updates.find(u=>u.field==='devices')?.value,'학생 개인 기기');
  assert.equal(extractEnvironmentUpdates('1인 1디바이스를 가지고 있어요.')[0]?.value,'학생 개인 기기');
  assert.deepEqual(extractEnvironmentUpdates('모둠마다 태블릿 한 대를 공유하고, 1인 1디바이스도 가지고 있어요.'),[]);
  assert.deepEqual(extractEnvironmentUpdates('모둠마다 태블릿이 다섯 대씩 있어서 1인 1디바이스를 가지면 좋겠어요.'),[]);
  const facts=explicitContextFacts(speech);
  assert.equal(facts.find(f=>f.field==='grade')?.value,'3학년');
  assert.match(facts.find(f=>f.field==='teacherPriorities')?.value,/소극적인 학생들도 주도적으로/);
  assert.equal(facts.some(f=>f.field==='classSize'),false);
  for(const message of ['학생들은 수업을 하고 싶대요.','다른 선생님은 체험 수업을 하고 싶어.','만약 소극적인 학생도 참여하는 수업을 하고 싶다면?'])assert.equal(explicitContextFacts(message).some(f=>f.field==='teacherPriorities'),false);
  assert.deepEqual(explicitContextFacts('저는 함께 이야기하는 수업을 하고 싶어요.').map(f=>f.field),['teacherPriorities']);
});

test('omitted facts are recovered before independent review while unspoken class size remains optional',async()=>{
  const old=globalThis.fetch;let reviews=0;
  const context={grade:'6학년',subject:'실과',resources:'핑퐁로봇',studentPersonas:[{id:'p1',name:'김수빈',keywords:['수업시간에 떠듦']}]};
  globalThis.fetch=async(_,options)=>{
    const payload=JSON.parse(options.body),data=JSON.parse(payload.input);
    if(payload.text.format.name==='context')return output({updates:[],studentPersonas:[],personaUpdates:[],specialistTeachers:[],questions:['학생은 몇 명인가요?']});
    assert.equal(payload.text.format.name,'outputReview');reviews++;
    assert.deepEqual(data.reviewContract.requiredFilledFields,[]);
    assert.ok(data.reviewContract.optionalBlankFields.includes('classSize'));
    assert.equal(data.candidate.effectiveContext.classSize,'');
    assert.equal(data.candidate.effectiveContext.grade,'3학년');
    assert.equal(data.candidate.effectiveContext.devices,'학생 개인 기기');
    assert.match(data.candidate.effectiveContext.teacherPriorities,/그 반응이 궁금해/);
    assert.equal(data.candidate.effectiveContext.resources,'핑퐁로봇');
    assert.equal(data.candidate.updates.some(u=>u.field==='classSize'),false);
    return output(ok);
  };
  try{
    const res=await call('context-assist',{context,message:speech,questionRounds:1});
    assert.equal(res.status,200);const result=await res.json(),merged=mergeContextPatch(context,result);
    assert.equal(result.verification.checked,true);assert.equal(reviews,1);
    assert.equal(merged.classSize,undefined);assert.equal(merged.subject,'실과');
    assert.deepEqual(merged.studentPersonas[0].keywords,['수업시간에 떠듦']);
  }finally{globalThis.fetch=old;}
});

test('document repair receives the prior transcript and only reviewed extraction plus layout are released',async()=>{
  const old=globalThis.fetch;let reads=0,documentReviews=0,layoutReviews=0;
  const before='학교급: 초6\n교과: 실과\n수업명: 로봇 만들기\n전개: 로봇의 기능과 작동 방법을 그림과 글로 표현하기.';
  const after=before+'\n마무리: 오류의 원인을 함께 확인하기.';
  globalThis.fetch=async(_,options)=>{
    const p=JSON.parse(options.body);
    if(!p.text){
      reads++;assert.equal(p.model,'gpt-5.4');assert.equal(p.store,false);
      assert.equal(p.input[0].content[0].detail,'high');assert.ok(p.max_output_tokens>=24000);
      if(reads===2){assert.ok(p.input[0].content[1].text.includes(before));assert.match(p.input[0].content[1].text,/마무리 누락/);}
      return output(reads===1?before:after);
    }
    if(Array.isArray(p.input)){
      documentReviews++;assert.equal(p.model,'gpt-5.4');
      return output(documentReviews===1?{...ok,approved:false,complete:false,issues:['마무리 누락']}:ok);
    }
    const data=JSON.parse(p.input);
    if(p.text.format.name==='layout')return output({title:'로봇 만들기',identity:{schoolLevel:'초6',subject:'실과'},objectives:[],evaluation:[],flow:[],notes:[{heading:'',paragraphs:[after],items:[]}]});
    layoutReviews++;assert.equal(data.operation,'layout');assert.equal(data.candidate.notes[0].paragraphs[0],after);return output(ok);
  };
  try{
    const res=await call('upload',{name:'image-lesson.pdf',base64:btoa('test pdf')});
    assert.equal(res.status,200);const r=await res.json();assert.equal(r.text,after);assert.ok(r.formatted.notes[0].paragraphs[0].includes('마무리'));
    assert.equal(reads,2);assert.equal(documentReviews,2);assert.equal(layoutReviews,1);
  }finally{globalThis.fetch=old;}
});

test('a failed context request preserves answer and history without repeating obsolete questions',async()=>{
  let context={subject:'실과'},request;
  const controller=createContextAssistant({api:async(route,body)=>{request=body;throw Error('검증 미완료');},getContext:()=>context,setContext:value=>{context=value;},render:()=>{},toast:()=>{},blobBase64:()=>{}});
  controller.state.messages=[{role:'assistant',text:'학년을 알려주세요.',questions:['몇 학년인가요?']}];
  controller.state.questions=['몇 학년인가요?'];controller.state.questionRounds=1;controller.state.draft=speech;
  controller.send();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(controller.state.busy,false);assert.equal(controller.state.draft,speech);
  assert.deepEqual(controller.state.questions,[]);assert.equal(controller.state.questionRounds,1);
  assert.deepEqual(request.currentQuestions,['몇 학년인가요?']);
  assert.ok(controller.state.messages.some(m=>m.role==='user'&&m.text===speech));
  assert.equal(context.subject,'실과');
});
