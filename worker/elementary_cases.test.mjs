import {executionGuideFixture} from './review_fixture.mjs';
import {approvedOutputReview,approvedEnrichmentReview} from './review_fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from './worker.js';
import corpus from './case_data.js';
import curriculum from './curriculum_data.js';
import {retrieveCases,caseSources,groundCaseReferences} from './cases.js';
import {retrieveCurriculum} from './curriculum.js';
import {isElementaryGrade,assertElementaryPlan,assertElementaryContext} from '../elementary_scope.js';
import {groundContextResult} from './context_grounding.js';
import {SAMPLE_PLAN,SAMPLE_LAYOUT} from '../sample_plan.js';
import {renderCaseReferences} from '../case_sources.js';
const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://demo.github.io'};
const call=(route,body)=>worker.fetch(new Request('https://api.test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body)}),env);
const output=value=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});
const context={grade:'초등학교 5학년',subject:'국어',devices:'모둠별 기기',duration:'40분'};
const plan='학교급: 초등학교\n수업명: 우리 주변 문제를 해결하는 토론\n주장과 근거를 구분하고 친구의 의견에 질문하며 토론한다.';
const feedback='발표가 어려운 학생도 친구 의견에 질문하고 근거를 비교할 수 있게 도와주고 싶어요.';

test('elementary scope accepts grades 1–6 and rejects secondary inputs before model calls',async()=>{
  for(const value of ['초등학교 1학년','초등학교 6학년','초5','3학년','초등 복식학급'])assert.ok(isElementaryGrade(value),value);
  for(const value of ['중학교 1학년','고등학교 2학년','대학 1학년','7학년','23학년','유치원','중1',''])assert.equal(isElementaryGrade(value),false,value);
  assert.doesNotThrow(()=>assertElementaryPlan(SAMPLE_PLAN,SAMPLE_LAYOUT));
  assert.throws(()=>assertElementaryPlan('학교급\n고등학교\n교과 사회'),/초등/);
  assert.throws(()=>assertElementaryContext({grade:'5학년',studentPersonas:[{traits:{grade:'중학교 1학년'}}]}),/초등/);
  const old=globalThis.fetch;globalThis.fetch=()=>{throw Error('Model must not be called');};
  try{
    for(const route of ['setup','attention','feedback','final','lesson-opening']){
      const res=await call(route,{plan,context:{grade:'고등학교 1학년'},feedback});
      assert.equal(res.status,400);assert.match((await res.json()).error,/초등/);
    }
  }finally{globalThis.fetch=old;}
  const patch=groundContextResult({updates:[{field:'grade',value:'중학교 1학년',sourceQuote:'중학교 1학년'}]},'중학교 1학년',[],[],{});
  assert.deepEqual(patch.updates,[]);
});

test('bundled sources contain elementary excerpts and traceable locations from all supplied cases',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../scripts/case_manifest.json',import.meta.url)));
  assert.equal(corpus.version,2);assert.equal(manifest.length,40);assert.equal(corpus.documents.length,manifest.filter(m=>m.status==='included').length);assert.ok(corpus.documents.length>=38);assert.ok(manifest.every(m=>['included','duplicate'].includes(m.status)));
  assert.equal(new Set(corpus.chunks.map(c=>c.id)).size,corpus.chunks.length);
  for(const d of corpus.documents){assert.equal(d.sha256,manifest.find(m=>m.file===d.file).sha256);assert.ok(corpus.chunks.some(c=>c.document===d.id));}
  for(const c of corpus.chunks){assert.equal(c.elementary,true);assert.doesNotMatch(c.text,/중학교|고등학교|중등|고등|유치원|유아/);assert.ok(c.grades.every(g=>g>=1&&g<=6));assert.match(c.location,c.page?/^PDF \d+쪽$/:/^본문 문단 \d+–\d+$/);}
  for(const c of curriculum.chunks){assert.doesNotMatch(c.text,/중학교|고등학교|중등|고등|유치원|유아/);assert.ok((c.codes||[]).every(c=>/^\[[246]/.test(c)));}
  assert.equal(curriculum.documents.filter(d=>d.file.endsWith('_초등.pdf')).length,7);
  assert.deepEqual(retrieveCurriculum('국어','토론','중학교 1학년'),[]);
});

test('case retrieval finds relevant elementary discussion sources and rejects fabricated citations',()=>{
  const sources=retrieveCases(context,'우리 주변 문제 해결 토론 주장 근거 친구 의견 질문');
  assert.ok(sources.some(s=>/토론|주장|근거/.test(s.text)));
  assert.deepEqual(retrieveCases({grade:'고등학교 1학년'},'토론 주장 근거'),[]);
  assert.deepEqual(retrieveCases(context,'qzxvvv zzyyxx'),[]);
  const first=sources[0];const refs=groundCaseReferences([
    {sourceId:'invented',sourceQuote:first.text.slice(0,40)},
    {sourceId:first.id,sourceQuote:'이 자료에는 없는 인용 문장을 만들어서 반환합니다.'},
    {sourceId:first.id,sourceQuote:first.text.slice(0,60),title:'가짜 제목',file:'가짜 파일.pdf',application:'먼저 짝과 의견을 나눕니다.'}
  ],sources);
  assert.equal(refs.length,1);assert.equal(refs[0].file,first.file);assert.equal(refs[0].title,first.title);
  assert.equal(caseSources([first.id])[0].text,first.text);
  assert.doesNotMatch(renderCaseReferences([{...refs[0],sourceQuote:'<img src=x onerror=alert(1)>'}]),/<img/);
});

test('feedback and discussion use real excerpts; final retrieves the new exemplars again and retains grounded references',async()=>{
  const old=globalThis.fetch;let selected;let finalRequests=0;
  globalThis.fetch=async(_,options)=>{const reviewed=approvedOutputReview(options);if(reviewed)return reviewed;
    const request=JSON.parse(options.body),data=JSON.parse(request.input),name=request.text.format.name;
    assert.equal(request.store,false);assert.match(request.instructions,/초등학교 1~6학년/);
    if(name==='feedback'){
      assert.ok(data.lessonCases.length);selected=data.lessonCases.find(s=>s.title.includes('토론'))||data.lessonCases[0];
      return output({summary:'선택할 수 있는 AI 제안',proposals:[{id:'p1',title:'토론 전에 생각 정리',reason:'참여 지원',expectedEffect:'근거 설명 기회',revision:'모둠 토론 전에 짝과 생각을 나눈다.',caseReferences:[{sourceId:selected.id,sourceQuote:selected.text.slice(0,80),application:'짝과 먼저 의견을 나눕니다.'},{sourceId:'fake',sourceQuote:'존재하지 않는 사례의 문장입니다.',application:'반영 금지'}]}]});
    }
    if(name==='discussion'){
      assert.equal(data.proposal.caseReferences[0].file,selected.file);
      assert.ok(data.lessonCases.some(s=>s.id===selected.id));
      return output({reply:'짝과 근거를 한 가지씩 말한 뒤 모둠에서 질문합니다.',hasRevision:true,candidateRevision:'짝과 근거를 한 가지씩 설명한 다음 모둠에서 질문한다.',caseReferences:[{sourceId:selected.id,sourceQuote:selected.text.slice(0,80),application:'짝 말하기를 2분 진행합니다.'}]});
    }
    if(name==='final'){
      finalRequests++;
      assert.ok(data.lessonCases.length);assert.ok(data.lessonCases.every(s=>s.id&&s.text&&s.location));
      assert.equal(data.approved.length,finalRequests===1?1:0);
      if(data.approved.length){assert.equal(data.approved[0].caseReferences.length,1);assert.equal(data.approved[0].caseReferences[0].file,selected.file);}
      return output({caseReferences:data.approved.length?[{sourceId:selected.id,sourceQuote:selected.text.slice(0,80),application:'짝과 근거를 말한 뒤 모둠에서 질문한다.',planQuote:'짝과 근거를 한 가지씩 설명한 다음 모둠에서 질문한다.'}]:[],title:'토론',revisedPlan:plan+'\n짝과 근거를 한 가지씩 설명한 다음 모둠에서 질문한다.',changeLog:[],executionGuide:executionGuideFixture,sessionExamples:[],studentOpinions:[]});
    }
    if(name==='finalReview')return output({...approvedEnrichmentReview(data),approved:true,complete:true,grounded:true,consistent:true,checks:data.requirements.map(r=>({requestId:r.id,status:'reflected',evidenceIds:[data.evidence.find(e=>e.text.includes('짝과 근거를 한 가지씩')).id],reason:'질문 기회 반영'})),issues:[]});
    if(name==='layout')return output({title:'토론',identity:{schoolLevel:'초등학교'},objectives:[],evaluation:[],flow:[],notes:[]});
    throw Error('Unexpected request '+name);
  };
  try{
    const f=await call('feedback',{plan,context,feedback});assert.equal(f.status,200);
    const proposal=(await f.json()).proposals[0];assert.equal(proposal.caseReferences.length,1);
    const d=await call('proposal-discuss',{plan,context,feedback,proposal:{...proposal,caseReferences:proposal.caseReferences.map(r=>({...r,file:'forged.pdf'}))},question:'2분 안에 할 수 있을까요?'});
    assert.equal(d.status,200);const answer=await d.json();assert.equal(answer.caseReferences[0].file,selected.file);
    const approved=[{...proposal,revision:answer.candidateRevision,caseReferences:[...answer.caseReferences,{sourceId:'fake',sourceQuote:'가짜 문장으로 출처를 만들 수 없습니다.'}]}];
    const result=await (await call('final',{plan,context,feedback,approved})).json();
    assert.equal(result.caseReferences.length,1);assert.match(result.revisedPlan,/수정에 참고한 초등 우수 수업사례/);assert.ok(result.revisedPlan.includes(selected.location));
    const held=await (await call('final',{plan,context,feedback,approved:[]})).json();
    assert.deepEqual(held.caseReferences,[]);assert.doesNotMatch(held.revisedPlan,/수정에 참고한 초등/);
  }finally{globalThis.fetch=old;}
});
