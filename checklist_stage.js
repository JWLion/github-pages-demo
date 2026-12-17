const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const emptyChecklist=()=>({busy:false,result:null,error:'',quote:'',expandedIds:null});
export function renderChecklistPanel(checklist){
  const {busy,result,error}=checklist;
  const findings=result?.findings||[];
  const expanded=checklist.expandedIds??(findings.length?[String(findings[0].criterionId)]:[]);
  return `<section class="checklist-review" aria-label="원본 AI 융합수업 지도안 검토"><h3>원본 AI 융합수업 지도안 함께 점검하기</h3><p class="checklist-intro">수업을 더 원활하게 만드는 질문을 최대 5개 항목으로 정리합니다. 항목을 펼쳐 보고, 유지할 부분과 바꾸고 싶은 부분을 아래 교사 피드백에 글이나 음성으로 남겨주세요.</p>
  ${busy?'<p class="checklist-status" role="status" aria-live="polite">원본을 검토하고 있습니다. 기다리는 동안 아래에 피드백을 작성할 수 있습니다.</p>':error?`<p class="checklist-error" role="alert">${esc(error)}</p><button type="button" class="secondary" data-action="review-checklist">검토 다시 시도하기</button>`:(result?.verification?.checked||result?.verification?.thresholdReached)?`
  ${findings.length?`<ol class="checklist-findings">${findings.map(f=>`<li><details data-checklist-id="${f.criterionId}" ${expanded.includes(String(f.criterionId))?'open':''}><summary>${esc(f.criterion.category)} · ${esc(f.criterion.subcategory)}<span aria-hidden="true" class="checklist-chevron">+</span></summary><div class="checklist-point-body"><div class="checklist-followups"><strong>선생님께서 추가로 점검해 보세요</strong><ul>${(f.questions?.length?f.questions:[`${f.criterion.subcategory} 측면에서 수업이 더 원활하게 이루어지도록 유지하거나 조정하고 싶은 부분은 무엇인가요?`]).map(q=>`<li>${esc(q)}</li>`).join('')}</ul></div>${(f.quotes||[]).map((q,i)=>`<button type="button" class="checklist-source" data-checklist-quote="${esc(q)}">원문에서 위치 보기${f.quotes.length>1?` ${i+1}`:''} ↗</button>`).join('')}</div></details></li>`).join('')}</ol>`:'<p>이번 검토에서 추가로 짚을 항목을 찾지 못했습니다. 실제 수업 여건에 맞는지 선생님께서 최종 확인해 주세요.</p>'}`:'<button type="button" class="secondary" data-action="review-checklist">체크리스트 검토하기</button>'}
  <p class="field-help">질문 자체는 자동 적용되지 않습니다. 아래 교사 피드백에 남긴 답변과 수정 방향을 AI 제안에 반영하고, 선생님의 최종 의견과 승인한 제안으로 지도안을 다듬습니다.</p></section>`;
}
