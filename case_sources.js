const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderCaseReferences(references=[],heading='참고한 초등 우수 수업사례'){
  if(!references.length)return '';
  return `<section class="case-references" aria-label="${esc(heading)}"><h4>${esc(heading)}</h4>${references.map(r=>`<details class="case-reference"><summary>${esc(r.title)}<span>${r.grades?.length?esc(r.grades.join('·'))+'학년 · ':''}${esc(r.location)}</span></summary><p class="case-source-file">출처 · ${esc(r.file)} / ${esc(r.location)}</p><blockquote>${esc(r.sourceQuote)}</blockquote>${r.application?`<p class="case-application"><b>${r.planQuote?'지도안에 적용한 방법':'이 수업에 적용하는 방법 · AI 제안'}</b>${esc(r.application)}</p>`:''}${r.planQuote?`<p class="case-application"><b>반영한 지도안 문구</b>${esc(r.planQuote)}</p>`:''}</details>`).join('')}</section>`;
}
