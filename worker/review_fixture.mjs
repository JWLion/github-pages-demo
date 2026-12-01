// Existing feature tests stub the new independent reviewer; output_review.test.mjs
// exercises rejection, repair, incomplete reviews and fail-closed delivery directly.
export function approvedOutputReview(options){
  if(typeof options?.body!=='string')return null;
  const payload=JSON.parse(options.body);
  if(payload.text?.format?.name!=='outputReview')return null;
  return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({approved:true,complete:true,grounded:true,consistent:true,issues:[]})}]}]});
}
