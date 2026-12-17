// Existing feature tests stub the new independent reviewer; output_review.test.mjs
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
