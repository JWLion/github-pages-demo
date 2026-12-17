import {executionGuideFixture} from './review_fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import corpus from './case_data.js';
import worker from './worker.js';
import {caseSources} from './cases.js';
import {retrieveFinalCases,finalEnrichmentTargets,finalPlanEvidence,groundFinalCaseReferences,enrichmentCoverage} from './final_enrichment.js';
import {preservePlanContent,remainingPlanLines} from '../plan_content.js';
import {renderLessonTemplate} from '../lesson_template.js';
import {buildFinalPdf} from '../pdf_export.js';
import {renderCaseReferences} from '../case_sources.js';
const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://test.example'};
const output=value=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});
const call=body=>worker.fetch(new Request('https://test/api/final',{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body)}),env);
const plan='수업명: AI 분리배출 도우미\n학교급: 초등학교 6학년\n수업 시간: 40분\n1차시\n전개: 쓰레기 사진을 분류하고 분류 기준을 말한다.\n정리: AI의 분류와 사람의 기준을 비교한다.';
const context={grade:'초6',subject:'실과',devices:'1인 1기기',duration:'40분'};
const rich='교사는 “모양이 같은 두 병의 라벨이 다르면 어떤 특징을 보고 분류할까요?”라고 묻는다. 학생은 기존 사진에서 비교할 특징을 한 가지 고르고 짝에게 근거를 설명한다. 말하기가 어려운 학생은 “나는 __을 보고 __로 골랐다”를 활용한다. 교사는 결과와 근거가 연결되는지 듣고 다시 살펴볼 특징 하나를 묻는다.';
const revised=plan+'\n'+rich;
const verdict={approved:true,complete:true,grounded:true,consistent:true,issues:[],checks:[]};

test('final retrieval covers later sessions, different teaching purposes and canonical sources within a fixed budget',()=>{
  const longPlan=plan+'\n'+('준비한 자료를 확인한다.\n'.repeat(600))+'\n6차시\n가짜 뉴스의 출처와 근거를 비교하고 토론한다.';
  const result=retrieveFinalCases({plan:longPlan,context,feedback:'발표를 어려워하는 학생이 근거를 말하도록 도와주세요.',students:[{participation:'발표하기 어려움'}]});
  assert.ok(result.enrichmentTargets.some(t=>t.label==='6차시'&&t.sourceExcerpt.includes('가짜 뉴스')));
  assert.ok(result.lessonCases.some(s=>s.matchedFor.includes('6차시')&&/뉴스|출처|근거/.test(s.text)));
  assert.ok(new Set(result.lessonCases.map(s=>s.file)).size>=3);
  assert.ok(result.lessonCases.some(s=>s.matchedFor.includes('학생 참여 지원')));
  assert.ok(result.lessonCases.some(s=>s.matchedFor.includes('목표와 평가 연결')));
  assert.ok(result.lessonCases.length<=12);
  assert.ok(result.lessonCases.reduce((n,s)=>n+s.text.length,0)<=18000);
  for(const s of result.lessonCases)assert.equal(caseSources([s.id])[0].text,s.text);
});

test('session targets use only grounded source content and keep grouped sessions',()=>{
  const source='1~2차시\n분류 기준을 토론한다.\n3차시\n모델의 결과를 비교한다.';
  const layout={flow:[{label:'99차시',steps:[{stage:'날조',content:'드론을 새로 구입한다.'}]}]};
  const targets=finalEnrichmentTargets(source,layout);
  assert.deepEqual(targets.map(t=>t.label),['1~2차시','3차시']);
  assert.doesNotMatch(JSON.stringify(targets),/99차시|드론/);
  assert.equal(finalEnrichmentTargets('토론한다.',{} )[0].label,'원문 수업 활동');
});

test('a discussed source stays pinned while an exact original excerpt is not counted as an upgrade source',()=>{
  const chunk=corpus.chunks.find(c=>c.text.includes('수업흐름')&&c.text.length>600);
  const source=caseSources([chunk.id])[0];
  assert.ok(!retrieveFinalCases({plan:source.text,context}).lessonCases.some(s=>s.id===source.id));
  assert.equal(retrieveFinalCases({plan,context,approved:[{revision:'질문 순서를 구체화한다.',caseReferences:[{sourceId:source.id}]}]}).lessonCases[0].id,source.id);
  assert.deepEqual(retrieveFinalCases({plan,context:{grade:'중학교 1학년'}}).lessonCases,[]);
});

test('final citations require a real source quote and application in the actual body, not just an appendix',()=>{
  const s=retrieveFinalCases({plan,context}).lessonCases[0];
  const ref={sourceId:s.id,sourceQuote:s.text.slice(0,80),application:'1차시 전개에서 짝과 분류 근거를 설명한다.',planQuote:rich};
  assert.equal(groundFinalCaseReferences([ref],[s],{revisedPlan:revised})[0].file,s.file);
  assert.equal(groundFinalCaseReferences([{...ref,sourceQuote:'  '+ref.sourceQuote+'  '}],[s],{revisedPlan:revised}).length,1);
  const markup=renderCaseReferences([{...ref,title:s.title,planQuote:'<script>bad</script>'}]);
  assert.match(markup,/반영한 지도안 문구/);assert.doesNotMatch(markup,/<script>/);
  for(const invalid of [{...ref,sourceId:'fake'},{...ref,sourceQuote:'자료에는 없는 인용을 만들어서 붙였습니다.'},{...ref,planQuote:'최종 지도안에 없는 활동을 했다고 주장합니다.'},{...ref,application:''}]){
    assert.deepEqual(groundFinalCaseReferences([invalid],[s],{revisedPlan:revised}),[]);
  }
  assert.deepEqual(groundFinalCaseReferences([ref],[s],{revisedPlan:plan,executionGuide:executionGuideFixture,sessionExamples:[{example:rich}],changeLog:[rich]}),[]);
});

test('an approved verdict cannot bypass missing lesson evidence or a false source-use claim',()=>{
  const targets=finalEnrichmentTargets(plan),result={revisedPlan:revised,caseReferences:[]};
  const review={enrichmentChecks:[{targetId:targets[0].id,status:'enriched',evidenceIds:['appendix-1'],reason:'부록만 확인함'}],caseUse:{status:'applied',reason:'사례가 적용됨'}};
  const invalid=enrichmentCoverage(review,targets,result,[]);
  assert.equal(invalid.checks[0].status,'needs_revision');assert.ok(invalid.issues.length>=2);
  const kept={enrichmentChecks:targets.map(t=>({targetId:t.id,status:'preserved',evidenceIds:[finalPlanEvidence(result)[0].id],reason:'교사가 원본 유지를 요청함'})),caseUse:{status:'not_applicable',reason:'원본을 유지하는 요청이므로 사례로 활동을 바꾸지 않음'}};
  assert.deepEqual(enrichmentCoverage(kept,targets,result,[]).issues,[]);
});

test('details survive the structured on-screen view and the PDF even when the layout agent omits them',()=>{
  const layout={title:'AI 분리배출 도우미',identity:{schoolLevel:'초등학교 6학년'},flow:[],notes:[]};
  const completed=preservePlanContent(revised,layout);
  assert.deepEqual(remainingPlanLines(revised,completed),[]);
  assert.ok(renderLessonTemplate(completed).includes('다시 살펴볼 특징 하나'));
  assert.match(JSON.stringify(buildFinalPdf({revisedPlan:revised,corePlan:revised,formatted:completed})),/다시 살펴볼 특징 하나/);
  assert.deepEqual(preservePlanContent(revised,completed),completed);
});

test('final generation repairs vague RAG usage, rechecks concrete body evidence and returns traceable adaptations',async()=>{
  const old=globalThis.fetch;let drafts=0,reviews=0,source;
  globalThis.fetch=async(_,options)=>{
    const p=JSON.parse(options.body),data=JSON.parse(p.input),name=p.text.format.name;
    assert.equal(p.store,false);
    if(name==='final'){
      drafts++;assert.ok(data.lessonCases.length);assert.equal(data.enrichmentTargets[0].label,'1차시');
      source=data.lessonCases[0];
      if(drafts===2){assert.match(data.issues.join(' '),/발문|구체/);assert.ok(data.lessonCases.some(s=>s.id===source.id));}
      return output({title:'AI 분리배출 도우미',revisedPlan:drafts===1?plan:revised,changeLog:['분류 기준 설명에 짝 대화와 도움 발문을 구체화함'],executionGuide:executionGuideFixture,sessionExamples:[{session:'1차시',example:'수업용 가상 예시: 같은 모양의 병 두 개에서 라벨 차이를 비교한다.',teachingUse:rich}],studentOpinions:[],caseReferences:drafts===1?[]:[{sourceId:source.id,sourceQuote:source.text.slice(0,80),application:'1차시 전개에서 비교할 특징과 이유를 짝에게 설명하도록 적용함.',planQuote:rich}]});
    }
    if(name==='finalReview'){
      reviews++;
      const e=data.planEvidence.find(e=>e.text===rich)||data.planEvidence[0];
      return output({...verdict,enrichmentChecks:data.enrichmentTargets.map(t=>({targetId:t.id,status:drafts===1?'needs_revision':'enriched',evidenceIds:[e.id],reason:drafts===1?'분류 활동에 사용할 구체적인 발문을 본문에 넣어 주세요.':'비교 상황·발문·짝 활동·지원·확인 방법이 본문에 있음'})),caseUse:{status:drafts===1?'needs_revision':'applied',reason:drafts===1?'사례의 적용이 부록에만 있습니다.':'자료의 방법을 분류 근거 설명 활동에 적용함'}});
    }
    if(name==='layout')return output({title:'AI 분리배출 도우미',identity:{},objectives:[],evaluation:[],flow:[],notes:[]});
    assert.equal(name,'outputReview');return output(verdict);
  };
  try{
    const response=await call({plan,context,feedback:'',approved:[]});assert.equal(response.status,200);
    const result=await response.json();assert.equal(drafts,2);assert.equal(reviews,2);assert.equal(result.validation.repairCount,1);assert.equal(result.validation.checked,true);
    assert.equal(result.validation.enrichmentChecks[0].status,'enriched');assert.equal(result.caseReferences[0].planQuote,rich);
    assert.equal(result.caseReferences[0].file,source.file);assert.ok(result.formatted.notes.some(n=>n.paragraphs.includes(rich)));
    assert.ok(result.revisedPlan.includes(source.location));assert.equal(result.reviewWarnings,undefined);
  }finally{globalThis.fetch=old;}
});

test('three failed repairs return the last usable draft without ungrounded citations or a false success',async()=>{
  const old=globalThis.fetch;let drafts=0;
  globalThis.fetch=async(_,options)=>{
    const p=JSON.parse(options.body),data=JSON.parse(p.input),name=p.text.format.name;
    if(name==='final'){
      drafts++;const s=data.lessonCases[0];
      return output({title:'분류',revisedPlan:plan,caseReferences:[{sourceId:s.id,sourceQuote:s.text.slice(0,80),application:'실제로 반영하지 않은 내용',planQuote:rich}],executionGuide:executionGuideFixture,sessionExamples:[],studentOpinions:[],changeLog:[]});
    }
    if(name==='finalReview')return output({...verdict,enrichmentChecks:data.enrichmentTargets.map(t=>({targetId:t.id,status:'enriched',evidenceIds:[data.planEvidence[0].id],reason:'검토했음'})),caseUse:{status:'applied',reason:'인용이 있음'}});
    if(name==='layout')return output({identity:{},objectives:[],evaluation:[],flow:[],notes:[]});
    return output(verdict);
  };
  try{
    const r=await call({plan,context});assert.equal(r.status,200);const result=await r.json();
    assert.equal(drafts,4);assert.equal(result.validation.repairCount,3);assert.equal(result.validation.checked,false);
    assert.deepEqual(result.caseReferences,[]);assert.ok(result.corePlan.includes('분류 기준'));
  }finally{globalThis.fetch=old;}
});
