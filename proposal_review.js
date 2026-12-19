const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const AI_REVIEW_QUESTION='AI가 생성해낸 오개념 및 데이터 출처와 저작권 침해 여부를 확인해보셨나요? 혹시 수정사항이 필요하시면 의견을 남겨주세요.';
export const AI_REVIEW_TOPICS={5:'AI 결과의 정확성',6:'교과 개념과 AI 활동',13:'개념 설명·수치·예시',15:'데이터 출처·저작권'};

export function aiReviewLocations(plan,result){
  const locations=Array.isArray(result?.aiReviewLocations)?result.aiReviewLocations:(result?.findings||[]).flatMap(f=>(f.quotes||[]).map(quote=>({criterionId:f.criterionId,status:f.status,quote})));
  const seen=new Set();
  return locations.filter(item=>AI_REVIEW_TOPICS[item.criterionId]&&['needs_revision','needs_confirmation'].includes(item.status)&&typeof item.quote==='string'&&item.quote.trim()&&plan.includes(item.quote)).filter(item=>{
    if(seen.has(item.quote))return false;seen.add(item.quote);return true;
  }).slice(0,5);
}

export function feedbackWithAiReview(state){
  return [String(state.feedback||'').trim(),String(state.proposalReviewFeedback||'').trim()].filter(Boolean).join('\n\n');
}

export function renderAiProposalReview(state){
  const locations=aiReviewLocations(state.plan||'',state.checklist?.result);
  return `<section class="ai-proposal-review" aria-label="마지막 점검 질문"><h3>마지막 점검 · AI 내용과 자료</h3><p class="ai-review-question">${AI_REVIEW_QUESTION}</p>
    ${locations.length?`<p class="field-help">아래는 검토 과정에서 추가 확인이 필요했던 원문 위치입니다. 오류나 저작권 침해가 확인되었다는 뜻은 아닙니다.</p><div class="ai-review-locations">${locations.map((item,i)=>`<button type="button" class="checklist-source" data-ai-review-quote="${esc(item.quote)}"><span>${esc(AI_REVIEW_TOPICS[item.criterionId])}</span>원문에서 위치보기${locations.length>1?` ${i+1}`:''} ↗<q>${esc(item.quote)}</q></button>`).join('')}</div>`:''}
    <label for="ai-review-feedback">수정하거나 보완할 내용 · 선택</label><textarea id="ai-review-feedback" maxlength="3000" placeholder="예: AI 설명을 교과서 개념에 맞춰 고치고, 수업 자료의 출처를 표시해 주세요.">${esc(state.proposalReviewFeedback||'')}</textarea><p class="field-help">작성한 의견은 최종 지도안에 반영합니다. 수정사항이 없으면 비워 두어도 됩니다.</p></section>`;
}
