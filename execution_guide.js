const text=value=>typeof value==='string'?value.trim():'';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const EXECUTION_GUIDE_TITLE='수업 실행 상세 (추천 예시)';
export const EXECUTION_GUIDE_FIELDS={situation:'수업 상황',teacherPrompt:'교사 발문',expectedResponse:'예상 학생 반응',followUp:'이어지는 도움 질문',participationSupport:'학생 참여 지원',assessment:'배움 확인과 피드백'};

// Structural checks supplement the semantic reviewer before a result is displayed.
export function executionGuideIssues(result){
  if(!Array.isArray(result?.executionGuide)||!result.executionGuide.length)return ['수업 실행 상세 (추천 예시)가 비어 있습니다. 현재 수업의 핵심 활동에 맞는 추천 예시를 작성하세요.'];
  return result.executionGuide.flatMap((item,index)=>{
    const missing=Object.entries(EXECUTION_GUIDE_FIELDS).filter(([key])=>{
      const value=text(item?.[key]);return value.replace(/\s/g,'').length<8||/^(?:내용\s*없음|없음|미작성|해당\s*없음|추후\s*작성|[-–—]|\d+\s*분)[.!]?$/i.test(value);
    }).map(([,label])=>label);
    if(!text(item?.session))missing.unshift('차시와 단계');
    return missing.length?[`수업 실행 상세 ${index+1}: ${missing.join(', ')}에 교사가 활용할 구체적인 예시를 채워 주세요.`]:[];
  });
}

export function executionGuideEntries(final){
  const entries=(Array.isArray(final?.executionGuide)?final.executionGuide:[]).map(item=>({
    session:text(item?.session),...Object.fromEntries(Object.keys(EXECUTION_GUIDE_FIELDS).map(key=>[key,text(item?.[key])]))
  })).filter(item=>item.session&&Object.keys(EXECUTION_GUIDE_FIELDS).some(key=>item[key]));
  if(entries.length)return entries.slice(0,16);
  // Older responses still have reviewed session examples. Reuse those rather
  // than fabricate new recommendations in a renderer after AI verification.
  const examples=(Array.isArray(final?.sessionExamples)?final.sessionExamples:[]).filter(e=>text(e?.example)||text(e?.teachingUse));
  if(examples.length)return examples.slice(0,16).map(e=>({session:text(e.session)||'수업 활동',situation:text(e.example),participationSupport:text(e.teachingUse)}));
  return [];
}

export function renderExecutionGuide(final){
  const entries=executionGuideEntries(final);if(!entries.length)return '';
  return `<section class="template-execution-guide"><h4>${EXECUTION_GUIDE_TITLE}</h4><p>수업 맥락에 맞게 활용할 수 있는 추천 예시입니다. 학생 반응은 실제 관찰 결과가 아닌 예상 예시입니다.</p>${entries.map(item=>`<section><h5>${esc(item.session)}</h5>${Object.entries(EXECUTION_GUIDE_FIELDS).filter(([key])=>item[key]).map(([key,label])=>`<p><strong>${label}</strong><br>${esc(item[key])}</p>`).join('')}</section>`).join('')}</section>`;
}

export function executionGuideMarkdown(final){
  const entries=executionGuideEntries(final);if(!entries.length)return '';
  return `## ${EXECUTION_GUIDE_TITLE}\n\n학생 반응은 수업을 준비하기 위한 예상 예시입니다.\n\n`+entries.map(item=>`### ${item.session}\n`+Object.entries(EXECUTION_GUIDE_FIELDS).filter(([key])=>item[key]).map(([key,label])=>`- ${label}: ${item[key]}`).join('\n')).join('\n\n');
}
