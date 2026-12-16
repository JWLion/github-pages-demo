import {approvedOutputReview} from './review_fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
import {newPersona,ensurePersonaNames,personaName,toggleBehaviorText,ensureChallengingPersona,hasChallengingPersona} from '../persona_identity.js';
import {mergeContextPatch} from '../context_assistant.js';
import {groundContextResult} from './context_grounding.js';

const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'local-test-access-code',ALLOWED_ORIGINS:'https://test.github.io'};
const plan='초등학교 4학년 과학: 차가운 컵 바깥의 물방울을 관찰하고 관찰한 사실과 자신의 생각을 구분하여 설명하는 수업입니다.';
const base={plan,context:{grade:'초등학교 4학년'},teacher:{name:'주교사',styleSummary:'관찰 근거를 질문함'},point:{title:'컵 관찰',quote:plan},students:[{id:'s1',name:'김하린'},{id:'s2',name:'이지우'}],opening:{completed:true,script:'컵 바깥을 자세히 살펴봅시다. 어디에 물방울이 생겼나요? 본 것과 생각한 것을 구분해 봅시다. '.repeat(4)},transcript:[]};
const call=(route,body,signal)=>worker.fetch(new Request('https://test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body),signal}),env);
const output=x=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(x)}]}]});
const response=line=>({line,signal:'관찰한 변화에 반응함',simulationState:{knowledge:[],emotion:'궁금함',memory:line}});
async function mockModel(fn,action){const previous=globalThis.fetch;globalThis.fetch=async(_,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;const p=JSON.parse(options.body);const result=await fn(p.text.format.name,JSON.parse(p.input),options.signal);return output(p.text.format.name==='interactionReview'?{followsIntervention:result.approved,nonRepetitive:result.approved,personaConsistent:result.approved,...result}:result);};try{await action();}finally{globalThis.fetch=previous;}}

test('random student identities remain unique and stable through edits, deletion and AI patches',()=>{
  let students=ensurePersonaNames(Array.from({length:3},()=>({id:crypto.randomUUID(),keywords:[]})));
  const names=students.map(personaName);assert.equal(new Set(names).size,3);
  students=mergeContextPatch({studentPersonas:students},{updates:[{field:'wifi',value:'사용 가능'}]}).studentPersonas;
  assert.deepEqual(students.map(personaName),names);
  students.splice(1,1);while(students.length<8)students.push(newPersona(students));
  assert.equal(new Set(students.map(personaName)).size,8);assert.equal(students[1].name,names[2]);
  const result=mergeContextPatch({studentPersonas:students},{studentPersonas:[{description:'말수가 적음',traits:{},keywords:[]}]});
  assert.equal(result.studentPersonas[0].name,names[0]);assert.equal(result.studentPersonas[1].name,names[2]);
});
test('behavior shortcuts append once and remove only their own unchanged line',()=>{
  const note='수업시간에 떠듦에 대해 먼저 말로 안내합니다.\n직접 입력한 특징';
  const added=toggleBehaviorText(note,'수업시간에 떠듦',true);
  assert.equal(toggleBehaviorText(added,'수업시간에 떠듦',true),added);
  assert.equal(toggleBehaviorText(added,'수업시간에 떠듦',false),note);
  assert.equal(toggleBehaviorText('수업시간에 떠듦: 옆 친구에게 말을 겁니다.','수업시간에 떠듦',false),'수업시간에 떠듦: 옆 친구에게 말을 겁니다.');
});

test('virtual class includes a challenging persona without changing names, count or teacher-supplied details',()=>{
  const personas=[{id:'a',name:'김하린',keywords:['조용히 생각함'],description:'직접 적은 특징',traits:{emotion:'긴장함'}},{id:'b',name:'이지우',keywords:[],description:'모둠 활동을 좋아함'}];
  const original=structuredClone(personas);
  const result=ensureChallengingPersona(personas);
  assert.ok(hasChallengingPersona(result));assert.equal(result.length,2);
  assert.deepEqual(result.map(p=>p.name),personas.map(p=>p.name));assert.deepEqual(result[0],personas[0]);
  assert.equal(result[1].description,'모둠 활동을 좋아함\n수업시간에 떠듦');
  assert.deepEqual(personas,original);assert.deepEqual(ensureChallengingPersona(result),result);
});

test('an existing disruptive behavior is respected; deleting its persona restores the class minimum',()=>{
  const personas=[{id:'a',keywords:[],description:'기존 특징'},{id:'b',keywords:['옆 친구의 수업 참여를 방해함'],description:'모둠 친구에게 말을 검'}];
  assert.deepEqual(ensureChallengingPersona(personas),personas);
  const remaining=ensureChallengingPersona(personas.slice(0,1));
  assert.ok(hasChallengingPersona(remaining));assert.equal(remaining[0].id,'a');
  assert.ok(hasChallengingPersona(ensureChallengingPersona([])));
});

test('setup enforces at least one challenging student even for an older client without behavior settings',async()=>{
  await mockModel(()=>{assert.fail('Setup must not reinterpret confirmed context with AI');},async()=>{
    for(const studentPersonas of [[],[{name:'김하린',keywords:[]}],[{name:'이지우',keywords:['수업과 관련 없는 이야기를 자주 함']}]] ){
      const res=await call('setup',{plan,context:{studentPersonas}});assert.equal(res.status,200);
      const {students}=await res.json();assert.equal(students.length,studentPersonas.length||2);
      assert.ok(students.some(s=>s.behaviors.length>0));
      if(studentPersonas.length){assert.equal(students[0].name,studentPersonas[0].name);}
      if(studentPersonas[0]?.keywords.length)assert.deepEqual(students[0].behaviors,studentPersonas[0].keywords);
    }
  });
});
test('one named student cannot become the whole class context',()=>{
  const message='이지우는 선행지식이 하입니다. 수업시간에 떠듭니다.';
  const result=groundContextResult({updates:[{field:'studentContext',value:'수업시간에 떠듭니다.',sourceQuote:'수업시간에 떠듭니다.'}]},message,[],[],{studentPersonas:[{id:'a',name:'이지우'}]});
  assert.deepEqual(result.updates,[]);
});
test('mixed context and a named student are updated together without losing identity',async()=>{
  const message='초등학교 4학년 24명입니다. 김하린은 기대해요.';
  await mockModel((schema,input)=>{
    assert.equal(schema,'context');assert.equal(input.focusPersonaId,'a');
    return {updates:[{field:'grade',value:'초등학교 4학년',sourceQuote:'초등학교 4학년'},{field:'classSize',value:'24명',sourceQuote:'24명'}],personaUpdates:[{personaId:'a',field:'emotion',value:'기대해요',sourceQuote:'김하린은 기대해요'}],questions:[]};
  },async()=>{
    const context={studentPersonas:[{id:'a',name:'김하린'}]};
    const r=await(await call('context-assist',{message,context})).json();
    const merged=mergeContextPatch(context,r);assert.equal(merged.grade,'초등학교 4학년');assert.equal(merged.classSize,'24명');assert.equal(merged.studentPersonas[0].name,'김하린');assert.equal(merged.studentPersonas[0].traits.emotion,'기대해요');
  });
});
test('direct intervention emits one reviewed answer from the selected student and never a virtual teacher',async()=>{
  const intervention={id:'direct1',mode:'direct',text:'컵 바깥에서 본 것을 하나만 말해 줄래요?',targetStudentIds:['s2']};let drafts=0,reviews=0;
  await mockModel((schema,input)=>{
    if(schema==='interactionReview'){reviews++;assert.equal(input.interactionMode,'direct');assert.equal(input.intervention.id,'direct1');assert.equal(input.persona.id,'s2');return {approved:true,reason:'현재 선생님의 질문에 답함'};}
    assert.equal(schema,'studentTurn');drafts++;assert.equal(input.student.id,'s2');assert.equal(input.interactionMode,'direct');return response('작은 물방울이 컵 바깥에 붙어 있어요.');
  },async()=>{
    const body={...base,interactionMode:'direct',intervention,direction:intervention.text,targetStudentIds:['s2'],transcript:[{role:'user',...intervention}]};
    const r=await(await call('simulate',body)).json();assert.equal(r.turns.length,1);assert.equal(r.turns[0].speaker,'이지우');assert.equal(r.turns[0].replyTo,'direct1');assert.equal(r.turns[0].role,'student');
    const again=await(await call('simulate',{...body,transcript:[...body.transcript,...r.turns]})).json();assert.deepEqual(again.turns,[]);assert.equal(drafts,1);assert.equal(reviews,1);
    const missing=await call('simulate',{...body,direction:''});assert.equal(missing.status,400);
  });
});
test('semantic repetition or irrelevant answers fail review before any response is shown',async()=>{
  let drafts=0,reviews=0;
  await mockModel((schema,input)=>{
    if(schema==='interactionReview'){reviews++;assert.deepEqual(input.askedQuestions,['물방울은 어디에서 생긴 것인가요?']);return {approved:reviews>1,reason:'이미 답한 질문을 바꾸어 되묻고 있습니다.'};}
    drafts++;return response(drafts===1?'왜 컵 겉에 물이 맺히는지 다시 말해 주세요.':'(손으로 컵 바깥을 가리키며) 여기에 물방울이 보여요.');
  },async()=>{
    const r=await(await call('simulate',{...base,students:base.students.slice(0,1),questionHistory:['물방울은 어디에서 생긴 것인가요?'],interactionMode:'direct',intervention:{id:'d2',text:'보이는 위치를 말해 줄래?'},direction:'보이는 위치를 말해 줄래?'})).json();
    assert.equal(drafts,2);assert.equal(reviews,2);assert.equal(r.turns.length,1);assert.match(r.turns[0].text,/가리키며/);assert.doesNotMatch(r.turns[0].text,/다시 말해/);
  });
});
test('guidance streams a reviewed virtual teacher first and students answer that actual turn',async()=>{
  const stages=[];await mockModel((schema,input)=>{
    stages.push(schema);
    if(schema==='interactionReview')return {approved:true,reason:'새로운 관찰 근거를 요청함'};
    if(schema==='teacherTurn'){assert.equal(input.targetStudents.length,1);assert.equal(input.targetStudents[0].id,'s1');return {line:'김하린, 눈으로 본 것과 생각한 것을 한 문장씩 나눠 볼까요?',intention:'관찰과 추측 구분'};}
    assert.equal(input.interactionMode,'guide');assert.equal(input.previous.at(-1).kind,'classroom');return response('물방울이 붙은 건 봤고, 컵에서 샜다는 건 제 생각이에요.');
  },async()=>{
    const res=await call('simulate-stream',{...base,interactionMode:'guide',direction:'관찰과 추측을 구분하도록 이끌어 주세요.',targetStudentIds:['s1']});
    const events=(await res.text()).trim().split('\n\n').map(s=>JSON.parse(s.slice(6)));
    assert.deepEqual(events.filter(e=>e.type==='turn').map(e=>e.turn.role),['teacher','student']);assert.equal(events.at(-1).type,'done');assert.deepEqual(stages,['teacherTurn','interactionReview','studentTurn','interactionReview']);
  });
});
test('individual interaction criteria trigger three regenerations and a review notice',async()=>{
  for(const failed of ['followsIntervention','nonRepetitive','personaConsistent']){
    let drafts=0;
    await mockModel(schema=>schema==='interactionReview'?{approved:true,[failed]:false,reason:'개별 검증 기준 미충족'}:(drafts++,response('컵 옆면에 작은 물방울이 여러 개 보입니다.')),async()=>{
      const r=await(await call('simulate',{...base,students:base.students.slice(0,1),interactionMode:'direct',direction:'컵의 옆면은 어떤가요?',intervention:{id:'strict-'+failed}})).json();
      assert.equal(drafts,4);assert.equal(r.turns.length,1);assert.ok(r.turns[0].reviewWarnings.length);
    });
  }
});
test('threshold teacher turn is displayed before students react to that exact turn',async()=>{
  await mockModel(schema=>{if(schema==='interactionReview')return {approved:false,reason:'앞선 질문 반복'};if(schema==='studentTurn')return response('컵 바깥에 물방울이 보여요.');assert.equal(schema,'teacherTurn');return {line:'컵은 어떤가요?',intention:'반복'};},async()=>{
    const r=await(await call('simulate',{...base,interactionMode:'guide',direction:'말을 쉽게 해 주세요.'})).json();assert.equal(r.turns[0].role,'teacher');assert.ok(r.turns[0].reviewWarnings.length);assert.ok(r.turns.slice(1).every(t=>t.role==='student'));assert.ok(r.turns.length>1);
  });
});
test('uncooperative persona remains represented after the first automatic reaction',async()=>{
  await mockModel((schema,input)=>{assert.deepEqual(input.requiredBehaviorCues,['수업시간에 떠듦']);return schema==='dialogueReview'?{approved:true,reason:'지정한 행동이 괄호로 드러남'}:response('(옆 친구에게 몸을 돌리며) 우리 언제 쉬어?');},async()=>{
    const r=await(await call('simulate',{...base,students:[{...base.students[0],behaviors:['수업시간에 떠듦']}],transcript:[{role:'student',studentId:'s1',text:'점심은 뭘 먹을까?'}]})).json();assert.equal(r.turns.length,1);assert.match(r.turns[0].text,/\(옆 친구/);
  });
});
test('cancelling a reaction stream aborts upstream generation',async()=>{
  const old=globalThis.fetch;let aborted=false;
  globalThis.fetch=async(_,options)=>new Promise((resolve,reject)=>{options.signal.addEventListener('abort',()=>{aborted=true;reject(new DOMException('cancel','AbortError'));},{once:true});});
  try{const res=await call('simulate-stream',base);const reader=res.body.getReader();await reader.cancel();await new Promise(r=>setTimeout(r,0));assert.equal(aborted,true);}finally{globalThis.fetch=old;}
});
