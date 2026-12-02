const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const emptyChecklist=()=>({busy:false,result:null,error:'',quote:''});
export function renderChecklistPanel(checklist){
  const {busy,result,error}=checklist;
  return `<section class="checklist-review" aria-label="원본 AI 융합수업 지도안 검토"><h3>원본 AI 융합수업 지도안 검토</h3><p class="checklist-intro">15문항 체크리스트로 원본을 검토하고, 보완하거나 확인할 점을 최대 5개 짚어드립니다. 참고 의견을 살펴본 뒤 아래 피드백에 선생님의 판단을 남겨주세요.</p>
  ${busy?'<p class="checklist-status" role="status" aria-live="polite">검증 에이전트가 원본과 15개 기준을 대조하고 있습니다. 검토를 기다리며 아래에 피드백을 작성할 수 있습니다.</p>':error?`<p class="checklist-error" role="alert">${esc(error)}</p><button type="button" class="secondary" data-action="review-checklist">검토 다시 시도하기</button>`:result?.verification?.checked?`
  <p class="checklist-status">✓ 15문항 검토 및 근거 확인 완료 · ${result.findings.length}개 항목</p>
  ${result.findings.length?`<ol class="checklist-findings">${result.findings.map(f=>`<li><div class="checklist-item-head"><strong>${esc(f.criterion.category)} · ${esc(f.criterion.subcategory)}</strong><span class="checklist-kind ${f.status==='needs_confirmation'?'confirmation':''}">${f.status==='needs_confirmation'?'확인 필요':'보완 필요'}</span></div><p class="checklist-reason">${esc(f.reason)}</p><div class="checklist-criterion"><b>검토 기준 ${f.criterionId}</b><p>${esc(f.criterion.question)}</p></div>${f.quotes.length?f.quotes.map(q=>`<button type="button" class="checklist-source" data-checklist-quote="${esc(q)}"><span>원문에서 위치 보기</span><q>${esc(q)}</q></button>`).join(''):'<p class="checklist-no-evidence">원문만으로 확인되지 않는 항목입니다. 실제 확인 여부를 선생님께서 판단해 주세요.</p>'}</li>`).join('')}</ol>`:'<p>이번 검토에서 추가로 짚을 항목을 찾지 못했습니다. 실제 수업 여건에 맞는지 선생님께서 최종 확인해 주세요.</p>'}
  <p class="checklist-source-name">기준표: ${esc(result.source)}</p>`:'<button type="button" class="secondary" data-action="review-checklist">체크리스트 검토하기</button>'}
  <p class="field-help">이 의견은 자동으로 적용되지 않습니다. 최종 반영 범위는 선생님의 피드백과 승인한 제안으로 정합니다.</p></section>`;
}
