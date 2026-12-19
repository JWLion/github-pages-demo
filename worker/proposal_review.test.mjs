import test from 'node:test';
import assert from 'node:assert/strict';
import {AI_REVIEW_QUESTION,aiReviewLocations,feedbackWithAiReview} from '../proposal_review.js';
import {renderProposalStage} from '../proposal_stage.js';
import {checklistAnchors,checklistResult,CHECKLIST_CRITERIA} from './checklist_review.js';
import {revisionRequirements} from './validation.js';
const quote='AI가 생성한 설명과 외부 사진의 출처를 확인한다.';
const plan='학교급: 초등학교 4학년\n'+quote;
const state={plan,feedback:'질문 시간을 늘려 주세요.',proposals:[],decisions:{}};

test('the exact final question appears once after proposals, including when there are none',()=>{
  for(const proposals of [[],[{id:'p1',title:'첫 수정안',revision:'질문 시간을 확보한다.'}]]){
    const html=renderProposalStage({...state,proposals,proposalReviewFeedback:'사진 출처도 표시해 주세요.'});
    assert.equal(html.split(AI_REVIEW_QUESTION).length-1,1);
    assert.ok(html.indexOf(AI_REVIEW_QUESTION)>html.indexOf('AI 수정 제안'));
    if(proposals.length)assert.ok(html.indexOf(AI_REVIEW_QUESTION)>html.indexOf('첫 수정안'));
    assert.ok(html.indexOf(AI_REVIEW_QUESTION)<html.indexOf('data-action="make-final"'));
    assert.match(html,/id="ai-review-feedback"/);assert.match(html,/사진 출처도 표시해 주세요/);
  }
});

test('AI accuracy and copyright source locations survive the five-finding limit without invented quotes',()=>{
  const anchors=checklistAnchors(plan);
  const result={assessments:CHECKLIST_CRITERIA.map(c=>({criterionId:c.id,status:'needs_confirmation',sourceIds:c.id===15?['source-2']:[],reason:'원문만으로 실행 여부를 확정할 수 없습니다.',questions:[`${c.id}번 내용을 원활히 운영하려면 어떻게 조정하고 싶으신가요?`],priority:c.id<=5?5:1}))};
  const checklist=checklistResult(result,anchors);
  assert.equal(checklist.findings.length,5);assert.ok(!checklist.findings.some(f=>f.criterionId===15));
  assert.equal(aiReviewLocations(plan,checklist)[0].quote,quote);
  const html=renderProposalStage({...state,checklist:{result:checklist}});
  assert.match(html,/원문에서 위치보기/);assert.ok(html.includes(`data-ai-review-quote="${quote}"`));
  assert.deepEqual(aiReviewLocations(plan,{aiReviewLocations:[{criterionId:15,status:'needs_confirmation',quote:'없는 출처 문제'}]}),[]);
  assert.deepEqual(aiReviewLocations(plan,{aiReviewLocations:[{criterionId:15,status:'sufficient',quote}]}),[]);
});

test('only the teachers optional answer becomes a final revision request, never the fixed question',()=>{
  assert.equal(feedbackWithAiReview(state),state.feedback);
  const feedback=feedbackWithAiReview({...state,proposalReviewFeedback:'AI 개념 설명을 교과서 표현으로 바꿔 주세요. 출처를 표시해 주세요.'});
  assert.doesNotMatch(feedback,/확인해보셨나요/);
  const requests=revisionRequirements(feedback);
  assert.ok(requests.some(r=>r.text==='출처를 표시해 주세요.'));
  assert.ok(requests.some(r=>r.text==='질문 시간을 늘려 주세요.'));
  const html=renderProposalStage({...state,proposalReviewFeedback:'<script>unsafe</script>'});
  assert.doesNotMatch(html,/<script>/);assert.match(html,/&lt;script&gt;/);
});
