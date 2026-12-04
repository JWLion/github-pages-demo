import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';

const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'setup-regression-access-code',ALLOWED_ORIGINS:'https://demo.github.io'};
const plan='수업명: 지구를 지켜라! AI 분리배출 도우미 로봇 만들기\n학교급: 초6\n수업 방식: 프로젝트\n도입: 잘못된 분리배출 사례를 살펴보고 자신의 경험 이야기하기.';
const priorities='발표를 잘 안 하는 학생이나 소극적인 학생들도 주도적으로 참여할 수 있는 수업을 하고 싶어요.';
const context={grade:'3학년',teachingStyle:'',teacherPriorities:priorities,classSize:'',wifi:'',devices:'학생 개인 기기',studentPersonas:[{id:'a',name:'김하린',keywords:[],traits:{emotion:'긴장함'}},{id:'b',name:'이지우',keywords:['수업시간에 떠듦'],description:'수업시간에 떠듦'}]};
const call=(route,body)=>worker.fetch(new Request('https://test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify({plan,...body})}),env);
const output=value=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});

test('setup copies confirmed wishes without inventing habits or making an AI call',async()=>{
  const previous=globalThis.fetch;
  globalThis.fetch=async()=>{assert.fail('Confirmed settings must not be regenerated');};
  try{
    for(const teachingStyle of ['',undefined,'저는 질문하고 충분히 기다립니다.']){
      const input={...context,teachingStyle},before=structuredClone(input);
      const response=await call('setup',{context:input});assert.equal(response.status,200);
      const {teacher,students}=await response.json();
      assert.deepEqual(teacher,{id:'primary',name:'주교사',styleSummary:teachingStyle||'',priorities,flow:[],sampleLine:''});
      assert.deepEqual(students.map(s=>s.name),['김하린','이지우']);
      assert.deepEqual(students[1].behaviors,['수업시간에 떠듦']);
      assert.equal(students[0].traits.emotion,'긴장함');assert.equal(students[0].priorKnowledge,'미지정');
      assert.deepEqual(input,before);
    }
    const empty=await call('setup',{context:{}});assert.equal(empty.status,200);
    assert.equal((await empty.json()).teacher.styleSummary,'');
  }finally{globalThis.fetch=previous;}
});

test('setup to simulation preserves context and still repairs rejected scripts and reactions',async()=>{
  const previous=globalThis.fetch;const calls=[];
  const script='예를 들어 비우지 않은 우유팩을 떠올려 볼까요? 무엇이 잘못되었고, 어떻게 분리배출하면 좋을지 생각해 봅시다. 말하기가 어렵다면 잠시 생각할 시간을 가져도 좋아요. ';
  let scriptReviews=0,studentReviews=0;
  globalThis.fetch=async(_,options)=>{
    const p=JSON.parse(options.body),data=JSON.parse(p.input),name=p.text.format.name;calls.push(name);
    assert.equal(data.context.grade,'3학년');assert.equal(data.context.teacherPriorities,priorities);
    if(name==='lessonOpening'){
      assert.equal(data.teacher.styleSummary,'');assert.equal(data.teacher.priorities,priorities);
      if(scriptReviews)assert.deepEqual(data.previousIssues,['원문에 없는 활동 결과를 삭제하세요.']);
      return output({script:(scriptReviews?script:'모든 모둠이 로봇을 완성했어요. '+script).repeat(5)});
    }
    if(name==='lessonReview')return output(++scriptReviews===1?{approved:false,issues:['원문에 없는 활동 결과를 삭제하세요.']}:{approved:true,issues:[]});
    if(name==='studentTurn'){
      assert.equal(data.student.name,'김하린');assert.equal(data.student.traits.emotion,'긴장함');
      if(studentReviews)assert.equal(data.correction,'질문에 맞게 다시 답하세요.');
      return output({line:studentReviews?'우유가 남아 있으면 먼저 비워야 할 것 같아요. 물로도 씻어야 하나요?':'이미 모든 로봇을 만들었어요.',signal:'분리배출 방법을 질문함',simulationState:{knowledge:[],emotion:'궁금함',memory:'우유팩을 씻는지 물음'}});
    }
    assert.equal(name,'dialogueReview');
    return output(++studentReviews===1?{approved:false,reason:'질문에 맞게 다시 답하세요.'}:{approved:true,reason:'검증된 대본과 학생 맥락에 맞는 새 질문입니다.'});
  };
  try{
    const setup=await call('setup',{context});assert.equal(setup.status,200);assert.deepEqual(calls,[]);
    const agents=await setup.json(),point={title:'도입',quote:'잘못된 분리배출 사례를 살펴보고 자신의 경험 이야기하기.'};
    const opening=await call('lesson-opening',{context,teacher:agents.teacher,point});assert.equal(opening.status,200);
    const lesson=await opening.json();assert.equal(lesson.validated,true);assert.doesNotMatch(lesson.script,/로봇을 완성/);
    const response=await call('simulate',{...agents,context,point,targetStudentIds:['s1'],opening:{...lesson,completed:true},transcript:[]});
    assert.equal(response.status,200);const {turns}=await response.json();
    assert.equal(turns.length,1);assert.match(turns[0].text,/먼저 비워야/);assert.equal(turns[0].validation,'품질 검토 완료');
    assert.equal(scriptReviews,2);assert.equal(studentReviews,2);
  }finally{globalThis.fetch=previous;}
});
