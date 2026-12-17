// Existing feature tests stub the new independent reviewer; output_review.test.mjs
export const executionGuideFixture=[{session:'1차시 전개',situation:'학생은 기존 자료에서 서로 다른 특징을 찾아 짝과 비교한다.',teacherPrompt:'어떤 특징을 보고 그렇게 생각했나요?',expectedResponse:'겉모습이 비슷해서 같은 종류라고 생각했어요.',followUp:'서로 다르게 보이는 특징도 하나 찾아볼까요?',participationSupport:'발표가 어려운 학생은 특징을 먼저 가리키고 짝과 문장을 완성한다.',assessment:'선택한 근거를 듣고 관찰한 특징과 연결해 설명하면 그 근거를 짚어 피드백한다.'}];
// exercises rejection, repair, incomplete reviews and fail-closed delivery directly.
export function approvedOutputReview(options){
  if(typeof options?.body!=='string')return null;
  const payload=JSON.parse(options.body);
  if(payload.text?.format?.name!=='outputReview')return null;
  return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({approved:true,complete:true,grounded:true,consistent:true,issues:[]})}]}]});
}

// Legacy workflow tests isolate request coverage from the richer final review.
// The source/body linkage and quality repair path have dedicated integration tests.
export function approvedEnrichmentReview(data){
  return {enrichmentChecks:(data.enrichmentTargets||[]).map(t=>({targetId:t.id,status:'preserved',evidenceIds:[data.planEvidence[0].id],reason:'이 테스트에서 유지하도록 지정한 원문 구간'})),caseUse:{status:data.result.caseReferences?.length?'applied':'not_applicable',reason:'이 테스트에서 지정한 수정 범위와 자료의 적용 여부를 확인함'}};
}
