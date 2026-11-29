import {SUBJECTS} from './context_assistant.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderIntegrationStage(state,turnMarkup){
  const a=state.integration;
  return `<div class="stage-scroll"><div class="stage-overline">STEP 05 · INTEGRATED LESSON REVIEW</div><h2 class="stage-heading">융합수업 맥락에서 평가하기</h2><p class="stage-desc">지도안의 구체적인 활동과 학생 반응을 교과별 관점에서 살펴봅니다. 검증 에이전트가 근거와 중복 여부를 검토한 의견만 보여드립니다.</p>
  <section class="form-section"><h3>함께 참여할 교과 교사</h3><p class="field-help">융합수업을 함께 검토할 교과 교사를 여기서 선택하세요. 여러 명을 선택하거나 나중에 바꿀 수 있습니다.</p><div class="specialist-options">${SUBJECTS.map(s=>`<label class="specialist-choice"><input type="checkbox" data-integration-subject value="${s}" ${a.subjects.includes(s)?'checked':''} ${a.busy?'disabled':''}><span><strong>${s} 교사</strong><small>성취기준 · 교과융합 관점</small></span></label>`).join('')}</div></section>
  <div class="field"><label for="integration-question">교과 교사에게 더 묻고 싶은 내용 · 선택</label><textarea id="integration-question" ${a.busy?'disabled':''} placeholder="예: 과학 관찰과 국어의 근거 설명을 어느 활동에서 연결하면 좋을까요?">${esc(a.draft)}</textarea></div><button class="primary" data-action="review-integration" ${a.busy||!a.subjects.length?'disabled':''}>${a.busy?'교과 의견과 근거를 검토하고 있어요…':'선택한 교과 의견 보기'}</button>
  <p class="integration-status" role="status">${esc(a.status)}</p><div class="integration-turns">${a.turns.filter(t=>a.subjects.includes(t.subject)).map(t=>`<article class="integration-review"><h3>${esc(t.location||'지도안에서 살펴볼 부분')}</h3><button class="integration-quote" data-integration-quote="${esc(t.planQuote)}">“${esc(t.planQuote)}”<small>클릭하면 왼쪽 원문에 표시합니다.</small></button>${turnMarkup(t)}</article>`).join('')}</div></div>
  <div class="panel-footer"><button class="text-button" data-action="back-simulation">← 학생 반응 다시 보기</button><button class="primary" data-action="to-feedback" ${a.busy?'disabled':''}>교사 피드백 작성 →</button></div>`;
}
