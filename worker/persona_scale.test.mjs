import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
import {approvedOutputReview} from './review_fixture.mjs';
import {defaultStudentPersonas,newPersona,hasChallengingPersona} from '../persona_identity.js';
import {normalizeBigFiveScores,explicitBigFiveScores,personaBigFiveScores,personaDisplayKeywords,BIG_FIVE_SIMULATION_RULES} from '../persona_big_five.js';
import {mergeContextPatch} from '../context_assistant.js';
import {readContextForm} from '../context_stage.js';

test('two default students have distinct identities and can be expanded without losing settings',()=>{
  const students=defaultStudentPersonas();
  assert.equal(students.length,2);
  assert.equal(new Set(students.map(s=>s.id)).size,2);
  assert.equal(new Set(students.map(s=>s.name)).size,2);
  assert.ok(hasChallengingPersona(students));
  assert.deepEqual(students.map(personaBigFiveScores),[{},{}]);
  students[0].bigFiveScores={openness:5};
  const extra=newPersona(students);
  assert.ok(!students.some(s=>s.name===extra.name));
  assert.deepEqual(students[0].bigFiveScores,{openness:5});
});

test('only explicit valid scores populate the scale; descriptive keywords remain unscored',()=>{
  assert.deepEqual(normalizeBigFiveScores({openness:'5',conscientiousness:0,extraversion:2.5,agreeableness:6,emotionalStability:1,unknown:3}),{openness:5,emotionalStability:1});
  assert.deepEqual(explicitBigFiveScores('개방성은 4점, 성실성 3/5, 외향성: 2점, 우호성 5점, 정서적 안정성 1점'),{openness:4,conscientiousness:3,extraversion:2,agreeableness:5,emotionalStability:1});
  for(const text of ['외향성은 높은 편','개방성 3점인지는 모르겠어요','외향성 4점은 아니에요','예를 들어 우호성 5점','성실성 2점이라면','개방성 3점 또는 개방성 4점','외향성 15점','외향성 3.5점']){
    assert.deepEqual(explicitBigFiveScores(text),{},text);
  }
  assert.deepEqual(personaBigFiveScores({keywords:['외향성 · 적극적으로 말함']}),{});
  assert.deepEqual(personaBigFiveScores({bigFiveScores:{},traits:{bigFive:'외향성 5점'}}),{});
});

test('voice patches update only the named student and preserve other scores and unrelated form inputs',()=>{
  const current={grade:'3학년',studentPersonas:[
    {id:'a',name:'김하린',keywords:['외향성 · 적극적으로 말함'],bigFiveScores:{openness:4,extraversion:5}},
    {id:'b',name:'이지우',keywords:[],bigFiveScores:{agreeableness:2}}
  ]};
  const next=mergeContextPatch(current,{updates:[{field:'wifi',value:'사용 가능'}],personaUpdates:[{personaId:'a',field:'bigFive',value:'외향성 2점'}]});
  assert.deepEqual(next.studentPersonas[0].bigFiveScores,{openness:4,extraversion:2});
  assert.deepEqual(next.studentPersonas[1].bigFiveScores,{agreeableness:2});
  assert.equal(next.grade,'3학년');
  assert.ok(!personaDisplayKeywords(next.studentPersonas[0]).includes('외향성 · 적극적으로 말함'));
  assert.ok(personaDisplayKeywords(next.studentPersonas[0]).includes('외향성 2/5 · 낮음'));
  const again=mergeContextPatch(next,{studentPersonas:[{traits:{emotion:'기대함'},description:'',keywords:[]}]});
  assert.deepEqual(again.studentPersonas.map(p=>p.bigFiveScores),next.studentPersonas.map(p=>p.bigFiveScores));
  assert.deepEqual(current.studentPersonas[0].bigFiveScores,{openness:4,extraversion:5});
});

test('form edits and clearing one student never overwrite another student or pollute context fields',()=>{
  const original=globalThis.FormData;
  globalThis.FormData=class{*[Symbol.iterator](){yield ['subject','과학'];yield ['big-five-a-openness','4'];yield ['big-five-b-openness','2'];}};
  const current={studentPersonas:[{id:'a',name:'김하린',keywords:[],traits:{emotion:'기대함'}},{id:'b',name:'이지우',keywords:[],bigFiveScores:{openness:2}}]};
  const card=(id,scores)=>({dataset:{personaId:id},querySelector:s=>s==='[data-persona-description]'?{value:'기존 메모'}:null,querySelectorAll:s=>s==='[data-big-five][data-assigned="true"]'?Object.entries(scores).map(([bigFive,value])=>({dataset:{bigFive},value:String(value)})):[]});
  try{
    const next=readContextForm({querySelectorAll:()=>[card('a',{openness:4}),card('b',{openness:2})]},current);
    assert.deepEqual(next.studentPersonas.map(p=>p.bigFiveScores),[{openness:4},{openness:2}]);
    assert.equal(next.studentPersonas[0].traits.emotion,'기대함');
    assert.equal(next.subject,'과학');
    assert.ok(!Object.keys(next).some(k=>k.startsWith('big-five-')));
    const cleared=readContextForm({querySelectorAll:()=>[card('a',{}),card('b',{openness:2})]},next);
    assert.deepEqual(cleared.studentPersonas.map(p=>p.bigFiveScores),[{}, {openness:2}]);
  }finally{globalThis.FormData=original;}
});

test('setup, student generation and its independent reviewer receive the exact selected scale',async()=>{
  const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'local-test-access-code',ALLOWED_ORIGINS:'https://test.github.io'};
  const call=(route,body)=>worker.fetch(new Request('https://test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body)}),env);
  const scores={openness:4,conscientiousness:3,extraversion:2,agreeableness:3,emotionalStability:5};
  const context={grade:'초등학교 3학년',studentPersonas:[{id:'p',name:'김하린',keywords:['수업시간에 떠듦'],bigFiveScores:scores}]};
  const plan='차가운 컵 바깥의 물방울을 관찰하고 관찰한 사실과 생각을 구분하여 설명합니다.';
  const setup=await call('setup',{context,plan});
  assert.equal(setup.status,200);
  const {teacher,students}=await setup.json();
  assert.deepEqual(students[0].bigFiveScores,scores);
  assert.match(students[0].personaKeyword,/정서적 안정성 5\/5/);
  const old=globalThis.fetch;const calls=[];
  globalThis.fetch=async(_,options)=>{
    const approved=approvedOutputReview(options);if(approved)return approved;
    const payload=JSON.parse(options.body),input=JSON.parse(payload.input),name=payload.text.format.name;
    calls.push(name);
    assert.ok(payload.instructions.includes(BIG_FIVE_SIMULATION_RULES));
    assert.deepEqual((name==='studentTurn'?input.student:input.persona).bigFiveScores,scores);
    const result=name==='studentTurn'
      ?{line:'(옆 친구에게 말을 걸다가) 컵 바깥에 작은 물방울이 보여요.',signal:'관찰에 참여함',simulationState:{knowledge:[],emotion:'궁금함',memory:'물방울을 봄'}}
      :{approved:true,followsIntervention:true,nonRepetitive:true,personaConsistent:true,reason:'설정된 성격과 선생님의 질문에 맞는 반응입니다.'};
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(result)}]}]});
  };
  try{
    const res=await call('simulate',{plan,context,teacher,students,point:{title:'컵 관찰',quote:plan},opening:{completed:true,script:plan.repeat(8)},transcript:[],interactionMode:'direct',direction:'컵 바깥에 무엇이 보이나요?',intervention:{id:'one',mode:'direct',text:'컵 바깥에 무엇이 보이나요?'},targetStudentIds:['s1']});
    assert.equal(res.status,200);
    assert.equal((await res.json()).turns.length,1);
    assert.deepEqual(calls,['studentTurn','interactionReview']);
  }finally{globalThis.fetch=old;}
});
