import {pointFeedback,voiceButton,voiceStatus} from './feedback_form.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const emptyChecklist=()=>({busy:false,result:null,error:'',quote:'',expandedIds:null,responses:{},allClear:false,bulkNoChangeIds:[]});
export function renderChecklistPanel(checklist,voice={phase:'idle'}){
  const {busy,result,error}=checklist;
  const findings=result?.findings||[];
  const expanded=checklist.expandedIds??(findings.length?[String(findings[0].criterionId)]:[]);
  return `<section class="checklist-review" aria-label="원본 AI 융합수업 지도안 검토"><h3>원본 AI 융합수업 지도안 함께 점검하기</h3><p class="checklist-intro">각 항목에 유지할 부분과 바꾸고 싶은 부분을 글이나 음성으로 남겨주세요. 변경할 내용이 없으면 「수정사항 없음」을 선택할 수 있습니다.</p>
  ${busy?'<p class="checklist-status" role="status" aria-live="polite">원본을 검토하고 있습니다. 기다리는 동안 아래에 추가 의견을 작성할 수 있습니다.</p>':error?`<p class="checklist-error" role="alert">${esc(error)}</p><button type="button" class="secondary" data-action="review-checklist">검토 다시 시도하기</button>`:(result?.verification?.checked||result?.verification?.thresholdReached)?`
  ${findings.length?`<ol class="checklist-findings">${findings.map(f=>{
    const id=String(f.criterionId),entry=pointFeedback(checklist,id),locked=voice.target===id&&voice.phase!=='idle';
    return `<li><details data-checklist-id="${esc(id)}" ${expanded.includes(id)?'open':''}><summary><span>${esc(f.criterion.category)} · ${esc(f.criterion.subcategory)}</span>${voiceButton(voice,id,entry.noChanges)}<span aria-hidden="true" class="checklist-chevron">+</span></summary><div class="checklist-point-body"><div class="checklist-followups"><strong>선생님께서 추가로 점검해 보세요</strong><ul>${(f.questions?.length?f.questions:[`${f.criterion.subcategory} 측면에서 수업이 더 원활하게 이루어지도록 유지하거나 조정하고 싶은 부분은 무엇인가요?`]).map(q=>`<li>${esc(q)}</li>`).join('')}</ul></div>${(f.quotes||[]).map((q,i)=>`<button type="button" class="checklist-source" data-checklist-quote="${esc(q)}">원문에서 위치 보기${f.quotes.length>1?` ${i+1}`:''} ↗</button>`).join('')}
    ${voiceStatus(voice,id)}<div class="point-feedback-field"><label for="point-feedback-${esc(id)}">이 항목에 대한 의견</label><textarea id="point-feedback-${esc(id)}" data-point-feedback="${esc(id)}" maxlength="2000" aria-label="${esc(f.criterion.category+' · '+f.criterion.subcategory)} 피드백" placeholder="유지하거나 바꾸고 싶은 내용을 적어주세요. 음성으로 입력한 내용도 직접 수정할 수 있습니다." ${entry.noChanges?'disabled':''}>${esc(entry.text)}</textarea></div>
    ${entry.transcript?`<details class="transcript-review"><summary>이 항목의 음성 전사 원문</summary><p>${esc(entry.transcript)}</p></details>`:''}
    <label class="point-no-changes"><input type="checkbox" data-point-no-changes="${esc(id)}" ${entry.noChanges?'checked':''} ${locked?'disabled':''}>수정사항 없음</label>${entry.noChanges&&entry.text?'<p class="field-help">작성한 의견은 보관되어 있습니다. 체크를 해제하면 다시 수정하고 반영할 수 있습니다.</p>':''}</div></details></li>`;
  }).join('')}</ol>`:'<p>이번 검토에서 추가로 짚을 항목을 찾지 못했습니다. 아래에 추가 의견을 남기거나 마지막 확인란을 체크해 주세요.</p>'}`:'<button type="button" class="secondary" data-action="review-checklist">체크리스트 검토하기</button>'}
  <p class="field-help">질문 자체는 자동 적용되지 않습니다. 항목별 의견과 수정사항 없음 선택, 아래 추가 의견을 함께 반영합니다. 녹음은 전사 후 이 앱에 저장하지 않습니다.</p></section>`;
}
