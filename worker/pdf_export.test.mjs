import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFinalPdf,remainingPlanLines,finalPdfFilename} from '../pdf_export.js';
import {SAMPLE_PLAN,SAMPLE_LAYOUT} from '../sample_plan.js';
test('PDF contains structured final plan, examples, student opinions and references',()=>{
  const final={title:'수정본',corePlan:SAMPLE_PLAN+'\n별도 요청: 발표 전에 짝과 생각을 나눈다.',revisedPlan:SAMPLE_PLAN,formatted:SAMPLE_LAYOUT,sessionExamples:[{session:'1차시',example:'차가운 컵 비교',teachingUse:'근거 설명'}],studentOpinions:[{name:'가상학생',bullets:['물방울이 어디서 왔는지 질문함']}],caseReferences:[{title:'출처',file:'사례.pdf',location:'3쪽',sourceQuote:'실제 인용',application:'적용 내용'}]};
  const def=buildFinalPdf(final),json=JSON.stringify(def);assert.equal(def.pageSize,'A4');assert.match(json,/물방울이 어디서 왔는지 질문함/);assert.match(json,/별도 요청: 발표 전에 짝과 생각을 나눈다/);assert.match(json,/차가운 컵 비교/);assert.match(json,/실제 인용/);assert.match(json,/사례.pdf/);assert.ok(def.content.some(n=>n.table?.headerRows===1));
});
test('PDF fallback preserves text and missing layout content; filenames are safe',()=>{
  const source='수업명: 물방울\n꼭 반영할 내용은 자료를 보지 않고 먼저 예측하는 것이다.';
  assert.match(JSON.stringify(buildFinalPdf({revisedPlan:source})),/먼저 예측/);assert.deepEqual(remainingPlanLines('누락된 문장입니다.',{identity:{subject:'과학'}}),['누락된 문장입니다.']);
  assert.equal(finalPdfFilename('수업 계획서.docx'),'수업 계획서_수정본.pdf');assert.equal(finalPdfFilename(''), 'AI 융합수업 지도안_수정본.pdf');assert.doesNotMatch(finalPdfFilename('../교안?.pdf'),/[\\/?:]/);assert.throws(()=>buildFinalPdf({}),/최종 수정본/);
});

test('PDF omits unresolved validation notices while preserving the internal status',()=>{
  const final={revisedPlan:SAMPLE_PLAN,reviewWarnings:['전개 단계의 시간 배분을 확인해 주세요.'],validation:{checked:false,thresholdReached:true}};
  const json=JSON.stringify(buildFinalPdf(final));
  assert.doesNotMatch(json,/사용 전에 선생님이 확인해 주세요|전개 단계의 시간 배분|최대 3회 재생성/);
  assert.equal(final.validation.checked,false);assert.equal(final.reviewWarnings.length,1);
});
