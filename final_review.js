const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={revisedPlan:'수정 지도안',corePlan:'수정 지도안 본문',sessionExamples:'차시별 수업 사례',studentOpinions:'학생들의 예상 의견',caseReferences:'참고 수업사례',sourceQuote:'원문 인용',evidenceQuote:'반영된 문구',evidenceIds:'반영 근거',sourceIds:'원문 위치',changeLog:'변경 내역',teacherFeedback:'교사 피드백',teacherPriorities:'교사의 수업 원칙',requirements:'교사 요청',requestId:'교사 요청',formatted:'정리된 보기',identity:'기본정보',objectives:'학습목표',evaluation:'평가',flow:'수업 흐름',steps:'수업 단계',notes:'추가 내용',teachingUse:'수업 활용 방법',example:'예시',content:'내용',candidate:'작성된 내용',result:'결과',originalPlan:'원본 지도안',source:'원문',checks:'요청별 확인',grounded:'원문과의 일치',complete:'요청 반영',consistent:'내용의 일관성',approved:'확인 완료',missing:'반영 여부 확인 필요',conflict:'서로 맞지 않는 요청',reflected:'반영됨',not_applicable:'수정 대상 아님'};
export function teacherReviewText(value){
  let text=String(value||'').trim().replace(/^(?:layout|final|outputReview|최종 지도안)\s*:\s*/i,'');
  // Drop an internal field path when the actual explanation follows it.
  text=text.replace(/^(?:candidate\.|result\.)?[a-zA-Z_]\w*(?:\[\d+\]|\.\w+)*\s*:\s*(?=[가-힣"“「])/,'');
  const pending={grounded:'원본 내용과 맞는지 확인이 필요합니다',complete:'선생님 요청이 모두 반영됐는지 확인이 필요합니다',consistent:'지도안의 설명과 활동 구성이 서로 맞는지 확인이 필요합니다',approved:'AI의 최종 확인을 마치지 못했습니다'};
  text=text.replace(/\b(grounded|complete|consistent|approved)\s*[:=]\s*(false|true)\b/g,(_,field,value)=>value==='false'?pending[field]:`${labels[field]} 확인됨`);
  text=text.replace(/\b(?:candidate|result)\./g,'').replace(/\b(?:request-\d+|source-\d+|e\d+)\b/g,'해당 항목');
  const fields={...labels,tool:'활용 도구',tools:'활용 도구',duration:'수업 시간',stage:'수업 단계',label:'제목',schoolLevel:'학교급',grade:'학년',subject:'교과',text:'문구',paragraphs:'본문',items:'세부 내용',sourceId:'원문 위치',evidence:'반영 근거',reason:'확인 내용',issues:'확인할 내용',length:'개수'};
  text=text.replace(/\b[a-zA-Z][\w]*\b/g,word=>fields[word]||word).replace(/\[(\d+)\]/g,(_,n)=>`의 ${Number(n)+1}번째 항목`).replace(/\.([가-힣])/g,' · $1').replace(/`/g,'').replace(/\s+/g,' ').trim();
  if(!/[가-힣]/.test(text))return 'AI가 이 부분의 확인을 끝내지 못했습니다. 지도안에 요청한 내용이 담겼는지 직접 살펴봐 주세요.';
  // Unrecognized code identifiers are not useful to a teacher. Keep the
  // concrete Korean explanation, including quoted lesson text and numbers.
  text=text.replace(/\b[a-z]+(?:[A-Z][a-zA-Z]*|_[a-zA-Z]+)[a-zA-Z_]*\b/g,'해당 내용').replace(/\b(?:true|false|null|undefined)\b/g,'확인 필요');
  return text;
}
function guidance(text){
  if(/timeout|fetch|응답을 완료|검토 응답|429|502|연결|확인을 끝내/.test(text))return ['AI 확인이 끝나지 않은 부분','요청한 변경이 지도안에 담겼는지 직접 살펴봐 주세요. 필요하면 이전 단계에서 다시 생성할 수 있습니다.'];
  if(/시간|\d+\s*분/.test(text))return ['활동 시간 확인','각 활동 시간과 전체 수업 시간의 합이 선생님 의도와 맞는지 살펴봐 주세요.'];
  if(/studentOpinions|학생들의 예상 의견|학생 의견|학생 발화/.test(text))return ['학생 반응 요약 확인','요약이 실제 시뮬레이션에서 나온 의견과 같은 뜻인지 확인해 주세요.'];
  if(/caseReferences|참고 수업사례|출처|사례 인용/.test(text))return ['참고 사례 확인','소개한 사례와 출처가 이번 수업에 맞게 사용됐는지 살펴봐 주세요.'];
  if(/layout|formatted|정리된 보기|표시|배치/.test(text))return ['지도안의 표와 배치 확인','왼쪽의 정리된 보기와 추출 텍스트를 비교해 내용이 빠짐없이 표시되는지 확인해 주세요.'];
  if(/요청|반영|누락|requirements/.test(text))return ['요청하신 수정 내용 확인','남긴 의견이 지도안에 반영됐는지 살펴보고, 더 바꿀 내용은 「제안 다시 확인」에서 다듬어 주세요.'];
  return ['원본과 수정 내용 확인','원본의 목표·활동·도구가 의도한 범위 안에서 유지되거나 수정됐는지 살펴봐 주세요.'];
}
export function finalReviewNotes(final){
  const notes=[];
  for(const check of final?.validation?.checks||[]){
    if(check.reflected||check.notApplicable)continue;
    notes.push({title:'요청하신 수정 내용 확인',detail:`선생님 의견: ${String(check.text||'')}${check.reason?' / 확인할 내용: '+teacherReviewText(check.reason):''}`,action:'이 의견이 지도안에 반영됐는지 살펴보고, 더 바꿀 내용은 「제안 다시 확인」에서 다듬어 주세요.'});
  }
  for(const warning of final?.reviewWarnings||[]){
    const detail=teacherReviewText(warning);if(!detail)continue;
    const [title,action]=guidance(String(warning)+' '+detail);notes.push({title,detail,action});
  }
  if(!notes.length&&final?.validation?.thresholdReached)notes.push({title:'수정 내용 최종 확인',detail:'AI가 자동 확인을 끝내지 못한 부분이 있습니다.',action:'지도안의 변경 내용을 선생님 의견과 비교한 뒤 사용해 주세요.'});
  return notes.filter((n,i,a)=>a.findIndex(x=>x.detail===n.detail)===i);
}
export function renderFinalReview(final){
  const notes=finalReviewNotes(final);if(!notes.length)return '';
  return `<section class="final-review-warning"><h3>사용 전에 선생님이 확인해 주세요</h3><p>다음은 AI가 확인을 마치지 못한 부분입니다. 각 내용과 확인 방법을 살펴봐 주세요.</p><ul>${notes.map(n=>`<li><strong>${esc(n.title)}</strong><p>${esc(n.detail)}</p><p class="review-action">${esc(n.action)}</p></li>`).join('')}</ul></section>`;
}
