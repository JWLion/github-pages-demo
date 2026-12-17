import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
import {executionGuideFixture,approvedEnrichmentReview} from './review_fixture.mjs';
import {executionGuideIssues,executionGuideEntries,renderExecutionGuide,EXECUTION_GUIDE_FIELDS} from '../execution_guide.js';
import {renderLessonTemplate} from '../lesson_template.js';
import {buildFinalPdf} from '../pdf_export.js';
import {finalEvidence,checkCoverage} from './validation.js';
import {SAMPLE_PLAN,SAMPLE_LAYOUT} from '../sample_plan.js';

test('recommended execution examples reach both After view and PDF without changing Before',()=>{
  const final={revisedPlan:SAMPLE_PLAN,corePlan:SAMPLE_PLAN,formatted:SAMPLE_LAYOUT,executionGuide:executionGuideFixture};
  const before=renderLessonTemplate(SAMPLE_LAYOUT),after=renderLessonTemplate(SAMPLE_LAYOUT,undefined,final),pdf=JSON.stringify(buildFinalPdf(final));
  assert.doesNotMatch(before,/수업 실행 상세 \(추천 예시\)/);
  for(const output of [after,pdf]){
    assert.match(output,/수업 실행 상세 \(추천 예시\)/);
    for(const [key,label] of Object.entries(EXECUTION_GUIDE_FIELDS)){
      assert.ok(output.includes(label));assert.ok(output.includes(executionGuideFixture[0][key]));
    }
    assert.match(output,/실제 관찰 결과가 아닌 예상 예시/);
  }
  const hostile=renderExecutionGuide({executionGuide:[{...executionGuideFixture[0],teacherPrompt:'<script>alert(1)</script>'}]});
  assert.doesNotMatch(hostile,/<script>/);assert.match(hostile,/&lt;script&gt;/);
});

test('legacy final examples are usable and empty placeholders trigger repair',()=>{
  assert.deepEqual(executionGuideEntries({sessionExamples:[{session:'1차시',example:'차가운 컵의 안쪽과 바깥쪽을 비교한다.',teachingUse:'눈으로 본 것과 추측을 구분한다.'}]}),[{session:'1차시',situation:'차가운 컵의 안쪽과 바깥쪽을 비교한다.',participationSupport:'눈으로 본 것과 추측을 구분한다.'}]);
  assert.ok(executionGuideIssues({executionGuide:[]}).length);
  assert.ok(executionGuideIssues({executionGuide:[{session:'1차시',situation:'10분'}]}).length);
  assert.deepEqual(executionGuideIssues({executionGuide:executionGuideFixture}),[]);
  const layout={...SAMPLE_LAYOUT,notes:[{heading:'수업 실행 상세',paragraphs:['1차시 도입 10분'],items:[]}]};
  const after=renderLessonTemplate(layout,undefined,{executionGuide:executionGuideFixture});
  assert.match(after,/수업 구성 보충/);assert.match(after,/1차시 도입 10분/);
  assert.match(renderLessonTemplate(layout),/<h5>수업 실행 상세<\/h5>/);
});

test('request coverage can trace execution recommendations instead of falsely reporting missing evidence',()=>{
  const result={revisedPlan:SAMPLE_PLAN,executionGuide:executionGuideFixture};
  const quoted=executionGuideFixture[0].participationSupport;
  const evidence=finalEvidence(result).find(e=>e.text===quoted);
  const requests=[{id:'r1',source:'교사 피드백',text:'발표가 어려운 학생을 위한 방법을 추천해 주세요.'}];
  const checks=checkCoverage({checks:[{requestId:'r1',status:'reflected',evidenceIds:[evidence.id],reason:'추천 예시에 짝과 먼저 문장을 완성하는 방법이 있음'}]},requests,result);
  assert.equal(checks[0].reflected,true);assert.equal(checks[0].evidenceQuote,quoted);
});

test('final API repairs an empty execution guide even if the model reviewer approves it',async()=>{
  const old=globalThis.fetch;let drafts=0,reviews=0;
  const output=value=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});
  const verdict={approved:true,complete:true,grounded:true,consistent:true,checks:[],issues:[]};
  globalThis.fetch=async(_,options)=>{
    const payload=JSON.parse(options.body),data=JSON.parse(payload.input),name=payload.text.format.name;
    if(name==='final'){
      drafts++;assert.ok(payload.text.format.schema.required.includes('executionGuide'));
      assert.match(payload.instructions,/executionGuide/);
      if(drafts===2)assert.match(data.issues.join(' '),/추천 예시.*비어/);
      return output({title:'관찰',revisedPlan:SAMPLE_PLAN,changeLog:[],caseReferences:[],sessionExamples:[],studentOpinions:[],executionGuide:drafts===1?[]:executionGuideFixture});
    }
    if(name==='finalReview'){
      reviews++;assert.ok(Array.isArray(data.result.executionGuide));
      if(reviews===2)assert.ok(data.evidence.some(e=>e.text===executionGuideFixture[0].followUp));
      return output({...verdict,...approvedEnrichmentReview(data)});
    }
    if(name==='layout')return output(SAMPLE_LAYOUT);
    assert.equal(name,'outputReview');return output(verdict);
  };
  try{
    const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://test.example'};
    const response=await worker.fetch(new Request('https://test/api/final',{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify({plan:SAMPLE_PLAN,context:{grade:'초4'},feedback:'',approved:[]})}),env);
    const result=await response.json();assert.equal(response.status,200,JSON.stringify(result));
    assert.equal(drafts,2);assert.equal(reviews,2);assert.equal(result.validation.repairCount,1);
    assert.equal(result.executionGuide[0].teacherPrompt,executionGuideFixture[0].teacherPrompt);
    assert.match(result.revisedPlan,/수업 실행 상세 \(추천 예시\)/);
    assert.ok(result.revisedPlan.includes(executionGuideFixture[0].assessment));
  }finally{globalThis.fetch=old;}
});
