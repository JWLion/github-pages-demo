import {approvedOutputReview} from './review_fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {extractEnvironmentUpdates} from '../context_options.js';
import {groundContextResult} from './context_grounding.js';
import {mergeContextPatch} from '../context_assistant.js';
import {renderContextStage} from '../context_stage.js';
import {PERSONA_KEYWORDS,personaKnowledgeLevel,spokenPersonaKeywords} from '../persona_keywords.js';
import worker from './worker.js';
const values=message=>Object.fromEntries(extractEnvironmentUpdates(message).map(u=>[u.field,u.value]));

test('natural teacher statements fill the actual select values with source quotes',()=>{
  const cases=[
    ['와이파이가 잘 돼요. 태블릿은 학생마다 한 대씩 있어요.',{wifi:'사용 가능',devices:'학생 개인 기기'}],
    ['인터넷은 잘 되고 태블릿은 조마다 한 대씩 씁니다.',{wifi:'사용 가능',devices:'모둠별 기기'}],
    ['와이파이가 없고 모둠마다 태블릿이 있어요.',{wifi:'사용 어려움',devices:'모둠별 기기'}],
    ['인터넷이 불안정하고 교사 노트북 한 대만 있습니다.',{wifi:'제한적',devices:'교사 기기만'}],
    ['기기가 하나도 없어요. 인터넷은 사용 가능하지 않아요.',{wifi:'사용 어려움',devices:'기기 없음'}],
    ['학교에 인터넷이 있고 각자 사용할 태블릿이 있습니다.',{wifi:'사용 가능',devices:'학생 개인 기기'}]
  ];
  for(const [speech,expected] of cases){assert.deepEqual(values(speech),expected,speech);assert.ok(extractEnvironmentUpdates(speech).every(u=>speech.includes(u.sourceQuote)));}
});

test('unspoken, hypothetical, contradictory and uncertain environments remain blank',()=>{
  for(const speech of ['초등학교 5학년 20명입니다.','모둠마다 태블릿이 있으면 좋겠어요.','인터넷이 되는지 모르겠어요.','인터넷은 사용 가능해요. 인터넷은 안 돼요.','모둠별 기기는 없어요.','태블릿이 없는 건 아니에요.'])assert.deepEqual(values(speech),{},speech);
  const result=groundContextResult({updates:[{field:'wifi',value:'사용 가능',sourceQuote:'인터넷이 되는지 모르겠어요.'}]},'인터넷이 되는지 모르겠어요.',[],[]);assert.deepEqual(result.updates,[]);
});

test('clear environment statements survive omitted AI updates and render selected in Step 2',()=>{
  const speech='태블릿은 학생마다 한 대씩 있어요. 와이파이가 잘 돼요.';
  const result=groundContextResult({updates:[]},speech,[],[]);
  const context=mergeContextPatch({teachingStyle:'질문 후 기다림',studentPersonas:[]},result);
  assert.equal(context.teachingStyle,'질문 후 기다림');
  const html=renderContextStage(context,PERSONA_KEYWORDS,{messages:[],questions:[],changes:[],open:false});
  assert.match(html,/<option value="사용 가능" selected/);assert.match(html,/<option value="학생 개인 기기" selected/);
});

test('spoken knowledge levels update only the named student and preserve detailed hidden traits',()=>{
  const context={studentPersonas:[{id:'a',priorKnowledgeLevel:'상',traits:{misconceptions:'컵에서 물이 샌다고 생각함'}},{id:'b',priorKnowledgeLevel:'중'}]};
  const next=mergeContextPatch(context,{personaUpdates:[{personaId:'a',field:'priorKnowledge',value:'선행 지식은 하입니다.'}]});
  assert.equal(personaKnowledgeLevel(next.studentPersonas[0]),'하');assert.equal(personaKnowledgeLevel(next.studentPersonas[1]),'중');assert.equal(next.studentPersonas[0].traits.misconceptions,context.studentPersonas[0].traits.misconceptions);
  assert.equal(personaKnowledgeLevel({traits:{priorKnowledge:'상태가 안정적입니다.'}}),'');
});

test('spoken student traits select visible options without inferring personality from disruptive behavior',()=>{
  const result=mergeContextPatch({studentPersonas:[{id:'a',keywords:[]},{id:'b',keywords:[]}]},{personaUpdates:[{personaId:'a',field:'personality',value:'계획적인 편입니다.'},{personaId:'a',field:'questionBehavior',value:'수업시간에 떠들고 옆 친구의 수업 참여를 방해합니다.'}]});
  assert.deepEqual(result.studentPersonas[0].keywords,['성실성 · 계획적임','수업시간에 떠듦','옆 친구의 수업 참여를 방해함']);assert.deepEqual(result.studentPersonas[1].keywords,[]);
  assert.deepEqual(spokenPersonaKeywords('수업시간에 떠들지 않아요. 친구의 수업을 방해하지 않아요.'),[]);
  assert.deepEqual(spokenPersonaKeywords('협력적일까요? 계획적이라면 좋겠어요.'),[]);
  assert.deepEqual(spokenPersonaKeywords('수업과 관련 없는 이야기를 자주 해요.'),['수업과 관련 없는 이야기를 자주 함']);
});

test('student setup carries prior knowledge and disruptive behavior into generation and review',async()=>{
  const old=globalThis.fetch;const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://demo.github.io'};
  const plan='초등학교 5학년 과학 수업. 물방울을 관찰하고 자신의 생각을 설명한다.';
  const call=(route,body)=>worker.fetch(new Request('https://test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify({plan,...body})}),env);
  const output=x=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(x)}]}]});
  globalThis.fetch=async(_,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;const p=JSON.parse(options.body),data=JSON.parse(p.input);
    if(p.text.format.name==='teacher')return output({name:'교사',styleSummary:'질문 중심',flow:[],sampleLine:'관찰해 볼까요?'});
    if(p.text.format.name==='studentTurn'){assert.equal(data.student.priorKnowledgeLevel,'하');assert.match(data.student.personaKeyword,/떠듦/);assert.match(p.instructions,/모범 답변으로 바꾸거나/);return output({line:'(옆 친구에게) 쉬는 시간에 뭐 하고 놀까?',signal:'수업과 무관한 이야기',simulationState:{knowledge:[],emotion:'산만함',memory:'옆 친구에게 말을 검'}});}
    assert.equal(p.text.format.name,'dialogueReview');assert.match(p.instructions,/학습 내용과 무관하다는 이유만으로 거부/);return output({approved:true,reason:'교사가 명시한 행동의 가상 반응'});
  };
  try{
    const context={grade:'5학년',studentPersonas:[{id:'a',priorKnowledgeLevel:'하',keywords:['수업시간에 떠듦'],description:'쉬는 시간 이야기를 꺼냅니다.'}]};
    const setup=await(await call('setup',{context})).json();assert.equal(setup.students[0].priorKnowledge,'선행지식 하');
    const result=await(await call('simulate',{context,teacher:setup.teacher,students:setup.students,point:{title:'관찰'},opening:{script:'물방울이 어디에서 왔는지 생각하고 관찰해 봅시다. '.repeat(6),completed:true},transcript:[]})).json();assert.equal(result.turns.length,1);assert.match(result.turns[0].text,/쉬는 시간/);
  }finally{globalThis.fetch=old;}
});
