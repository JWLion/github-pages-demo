import {executionGuideFixture} from './review_fixture.mjs';
import {approvedEnrichmentReview} from './review_fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateReviewed,acceptedReview,OUTPUT_POLICIES,REVIEW_AGENTS,DOMAIN_REVIEWED_AGENTS} from './output_review.js';
import {explicitContextFacts} from './context_facts.js';
import {explicitTimingIssues} from './validation.js';
import {mergeContextPatch} from '../context_assistant.js';
import worker from './worker.js';
const ok={approved:true,complete:true,grounded:true,consistent:true,issues:[]};
const output=value=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});
const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://demo.github.io'};
const call=(route,body)=>worker.fetch(new Request('https://test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body)}),env);
test('every AI agent has either an independent output gate or a domain review path',()=>{
  const source=readFileSync(new URL('./worker.js',import.meta.url),'utf8');
  for(const match of source.matchAll(/await agent\(env,\s*'([^']+)'/g))assert.ok(OUTPUT_POLICIES[match[1]]||REVIEW_AGENTS.has(match[1])||DOMAIN_REVIEWED_AGENTS.has(match[1]),match[1]);
  const proposal=readFileSync(new URL('../proposal_stage.js',import.meta.url),'utf8');assert.match(proposal,/교사 피드백 · 4단계에서 확인한 내용/);assert.doesNotMatch(proposal,/교사 피드백 · [56]단계/);
});
test('every common output policy repairs rejected drafts and releases only an approved revision',async()=>{
  for(const operation of Object.keys(OUTPUT_POLICIES)){
    const events=[];
    const value=await generateReviewed({operation,
      generate:async({attempt,previous,issues})=>{events.push('generate'+attempt);if(attempt){assert.equal(previous.value,'bad');assert.deepEqual(issues,['원문의 요청 누락']);}return {value:attempt?'fixed':'bad'};},
      review:async candidate=>{events.push('review'+candidate.value);return candidate.value==='fixed'?ok:{...ok,approved:false,complete:false,issues:['원문의 요청 누락']};}
    });
    assert.equal(value.value,'fixed');assert.deepEqual(events,['generate0','reviewbad','generate1','reviewfixed']);
  }
});
test('review issues and reviewer outages release the last result with a threshold notice',async()=>{
  for(const review of [{approved:true},{...ok,grounded:false},{...ok,complete:false},{...ok,consistent:false},{...ok,issues:['누락']},{...ok,approved:'true'}]){
    assert.equal(acceptedReview(review),false);let generated=0;
    let notice;const result=await generateReviewed({operation:'feedback',generate:async()=>{generated++;return {value:'draft'};},review:async()=>review,onFallback:n=>notice=n});assert.equal(result.value,'draft');assert.equal(notice.regenerations,3);assert.ok(notice.issues.length);assert.equal(generated,4);
  }
  let notice;const result=await generateReviewed({operation:'feedback',generate:async()=>({value:'draft'}),review:async()=>{throw Error('reviewer offline');},onFallback:n=>notice=n});assert.equal(result.value,'draft');assert.match(notice.issues.join(' '),/reviewer offline/);
});
test('explicit classroom facts recover all three omitted fields without mixing a student or subgroup',()=>{
  const message='초등학교 4학년 24명입니다. 다문화 학생은 5명입니다. 저는 짧게 질문하고 학생의 답을 기다립니다. 김하린은 3학년입니다.';
  const facts=explicitContextFacts(message,{studentPersonas:[{name:'김하린'}]});
  assert.deepEqual(Object.fromEntries(facts.map(f=>[f.field,f.value])),{grade:'초등학교 4학년',classSize:'24명',teachingStyle:'저는 짧게 질문하고 학생의 답을 기다립니다.'});
  for(const m of ['예를 들면 초등학교 4학년 24명입니다.','초등학교 4학년인지 모르겠습니다.','초등학교 4학년입니다. 초등학교 5학년입니다.','김하린은 초등학교 4학년입니다.','작년에 초등학교 4학년을 가르쳤습니다.','5학년 교과서를 참고합니다.'])assert.deepEqual(explicitContextFacts(m,{studentPersonas:[{name:'김하린'}]}),[],m);
});

test('an activity inside a requested stage cannot silently extend that stage',()=>{
  const requests=[{id:'r1',text:'정리 10분 중 2분은 짝 발표에 사용한다.'}];
  assert.equal(explicitTimingIssues({revisedPlan:'### 정리 (12분)\n짝 발표 2분'},requests).length,1);
  assert.equal(explicitTimingIssues({revisedPlan:'| 정리 | 12분 | 짝 발표 2분 |'},requests).length,1);
  assert.equal(explicitTimingIssues({revisedPlan:'### 정리 (약 12분)\n짝 발표 2분'},requests).length,1);
  assert.equal(explicitTimingIssues({revisedPlan:'| **정리** | 약 12분 | 짝 발표 2분 |'},requests).length,1);
  assert.deepEqual(explicitTimingIssues({revisedPlan:'### 정리 (10분)\n짝 발표 2분, 나눔 8분'},requests),[]);
});
test('autofill reviews actual grounded fields, repairs semantic omissions and preserves previous context',async()=>{
  const old=globalThis.fetch;let drafts=0,reviews=0;
  const message='초등학교 4학년 24명입니다. 저는 짧게 질문하고 기다립니다. 학생 스스로 근거를 설명하는 것을 중요하게 생각합니다.';
  globalThis.fetch=async(_,options)=>{
    const p=JSON.parse(options.body),data=JSON.parse(p.input);
    if(p.text.format.name==='outputReview'){
      reviews++;const fields=Object.fromEntries(data.candidate.updates.map(u=>[u.field,u.value]));
      assert.equal(fields.grade,'초등학교 4학년');assert.equal(fields.classSize,'24명');assert.equal(fields.teachingStyle,'저는 짧게 질문하고 기다립니다.');
      assert.equal(data.source.context.resources,'칠판');
      assert.equal(data.source.personaCriteria,undefined);
      assert.equal(data.candidate.effectiveContext.resources,'칠판');
      assert.equal(data.candidate.effectiveContext.studentPersonas[0].traits.emotion,'기대해요');
      return output(reviews===1?{...ok,complete:false,approved:false,issues:['teacherPriorities에 학생 스스로 근거를 설명하는 원칙이 누락됨']}:ok);
    }
    assert.equal(p.text.format.name,'context');drafts++;if(drafts===2)assert.match(data.reviewIssues[0],/teacherPriorities/);
    return output({updates:drafts===1?[]:[{field:'teacherPriorities',value:'학생 스스로 근거를 설명하는 것을 중요하게 생각합니다.',sourceQuote:'학생 스스로 근거를 설명하는 것을 중요하게 생각합니다.'}],questions:[],studentPersonas:[],personaUpdates:[],specialistTeachers:[]});
  };
  try{
    const before={resources:'칠판',studentPersonas:[{id:'a',name:'김하린',traits:{emotion:'기대해요'}}]};
    const res=await call('context-assist',{context:before,message});assert.equal(res.status,200);
    const next=mergeContextPatch(before,await res.json());assert.equal(next.classSize,'24명');assert.match(next.teacherPriorities,/근거/);assert.equal(next.resources,'칠판');assert.equal(next.studentPersonas[0].traits.emotion,'기대해요');assert.equal(drafts,2);assert.equal(reviews,2);
  }finally{globalThis.fetch=old;}
});

test('attention quotes are copied from source anchors and invalid anchors are repaired before display',async()=>{
  const old=globalThis.fetch;let drafts=0,reviews=0;
  const plan='수업명: 물의 변화\n도입: 두 컵을 살펴보고 물방울이 어디에 생길지 예상한다.\n전개: 컵 바깥을 관찰한다.';
  globalThis.fetch=async(_,options)=>{
    const p=JSON.parse(options.body),data=JSON.parse(p.input);
    if(p.text.format.name==='outputReview'){
      reviews++;
      if(reviews===1)assert.equal(data.candidate.points[0].quote,'');
      else assert.equal(data.candidate.points[0].quote,'도입: 두 컵을 살펴보고 물방울이 어디에 생길지 예상한다.');
      return output(ok); // Local evidence checks still reject a falsely approved missing quote.
    }
    assert.equal(p.text.format.name,'attention');drafts++;
    const anchor=data.planAnchors.find(a=>a.text.startsWith('도입:'));
    if(drafts===2)assert.match(data.reviewIssues[0],/원문이 없습니다/);
    return output({points:[{id:'p1',sourceId:drafts===1?'invented':anchor.id,title:'예상 근거',reason:'관찰과 추측 구분',possibleResponses:'물방울 위치 질문',questionToExplore:'어떤 근거를 말할까?'}]});
  };
  try{const res=await call('attention',{plan,context:{}});assert.equal(res.status,200);const value=await res.json();assert.ok(plan.includes(value.points[0].quote));assert.equal(drafts,2);assert.equal(reviews,2);}finally{globalThis.fetch=old;}
});
test('unresolved autofill keeps grounded facts and discloses the remaining review',async()=>{
  const old=globalThis.fetch;let calls=0;
  globalThis.fetch=async(_,options)=>{const p=JSON.parse(options.body);calls++;return output(p.text.format.name==='outputReview'?{...ok,complete:false,approved:false,issues:['누락']}:{reply:'완료됐습니다',updates:[],questions:[]});};
  try{const res=await call('context-assist',{context:{},message:'초등학교 4학년 24명입니다.'});assert.equal(res.status,200);const r=await res.json();assert.equal(r.updates.find(u=>u.field==='classSize').value,'24명');assert.equal(r.verification.checked,false);assert.equal(r.verification.thresholdReached,true);assert.ok(r.reviewWarnings.length);assert.equal(calls,8);}finally{globalThis.fetch=old;}
});
test('speech is independently transcribed and remaining issues accompany bounded output',async()=>{
  const old=globalThis.fetch;let generations=0,transcriptions=0,reviews=0;const script='차가운 컵의 바깥을 관찰하고 눈으로 본 사실을 한 가지 말해 봅시다. '.repeat(2);
  globalThis.fetch=async(url,options)=>{
    if(url.endsWith('/audio/transcriptions')){transcriptions++;return Response.json({text:script+' 태블릿을 꺼내세요.'});}
    const p=JSON.parse(options.body);
    if(p.text?.format.name==='outputReview'){reviews++;const data=JSON.parse(p.input);assert.match(data.candidate.independentTranscript,/태블릿/);assert.equal(data.source.script,script);return output({...ok,approved:false,grounded:false,issues:['원문에 없는 태블릿 지시 추가']});}
    generations++;return Response.json({choices:[{finish_reason:'stop',message:{audio:{data:btoa('unreviewed sound'),transcript:script}}}]});
  };
  try{const res=await call('lesson-speech',{script});assert.equal(res.status,200);const value=await res.json();assert.ok(value.base64);assert.equal(value.verification.checked,false);assert.match(value.reviewWarnings.join(" "),/태블릿/);assert.equal(generations,4);assert.equal(transcriptions,4);assert.equal(reviews,4);}finally{globalThis.fetch=old;}
});

test('final layout issues are disclosed without withholding the generated plan',async()=>{
  const old=globalThis.fetch;let layouts=0;
  const plan='수업명: 차가운 컵 관찰\n학년: 초등학교 4학년\n도입: 컵을 관찰하고 사실을 기록한다.';
  globalThis.fetch=async(_,options)=>{
    const p=JSON.parse(options.body),data=JSON.parse(p.input);
    if(p.text.format.name==='final')return output({title:'차가운 컵 관찰',revisedPlan:plan,changeLog:[],executionGuide:executionGuideFixture,sessionExamples:[],studentOpinions:[]});
    if(p.text.format.name==='finalReview'){
      assert.deepEqual(data.students,[]);assert.deepEqual(data.transcript,[]);
      return output({...ok,...approvedEnrichmentReview(data),checks:[],issues:[]});
    }
    if(p.text.format.name==='layout'){layouts++;return output({title:'차가운 컵 관찰',identity:{},objectives:[],evaluation:[],flow:[],notes:[]});}
    assert.equal(p.text.format.name,'outputReview');assert.equal(data.operation,'layout');
    return output({...ok,approved:false,complete:false,issues:['도입의 활동 내용 누락']});
  };
  try{const res=await call('final',{plan,context:{},feedback:'',approved:[]});assert.equal(res.status,200);const body=await res.json();assert.ok(body.formatted);assert.ok(body.revisedPlan.includes(plan));assert.equal(body.validation.checked,false);assert.equal(body.validation.thresholdReached,true);assert.equal(layouts,4);}finally{globalThis.fetch=old;}
});
