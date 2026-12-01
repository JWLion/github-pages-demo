const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const CONTEXT_FIELDS = {grade:'학년 / 대상',subject:'과목 / 단원',duration:'수업 시간',classSize:'학생 수',wifi:'인터넷 환경',devices:'기기 사용',resources:'활용 가능한 자원',teachingStyle:'평소 수업 방식과 말투',teacherPriorities:'수업에서 지키고 싶은 원칙',studentContext:'학급 전체 특성'};
export const SUBJECTS = ['국어','도덕','사회','수학','과학','실과','영어','정보'];
import {cleanTraits} from './persona_profile.js';
import {knowledgeLevelFromText,spokenPersonaKeywords} from './persona_keywords.js';
import {ensurePersonaNames,descriptionWithBehaviors} from './persona_identity.js';

export function mergeContextPatch(current, result) {
  const next = {...current};
  for (const update of result.updates || []) if (Object.hasOwn(CONTEXT_FIELDS,update.field)) next[update.field] = update.value;
  if (result.studentPersonas?.length) {
    next.studentPersonas=(current.studentPersonas||[]).map(p=>({...p,keywords:[...(p.keywords||[])],traits:cleanTraits(p.traits)}));
    result.studentPersonas.slice(0,8).forEach((p,i)=>{
      const old=next.studentPersonas[i]||{};
      const descriptions=[old.description,p.description].filter(Boolean);
      next.studentPersonas[i]={...old,id:old.id||crypto.randomUUID(),keywords:[...new Set([...(old.keywords||[]),...(p.keywords||[])])],description:[...new Set(descriptions)].join('\n'),traits:{...cleanTraits(old.traits),...cleanTraits(p.traits)}};
      const level=knowledgeLevelFromText(p.traits?.priorKnowledge);if(level)next.studentPersonas[i].priorKnowledgeLevel=level;
    });
  }
  if(result.personaUpdates?.length) next.studentPersonas=(next.studentPersonas||[]).map(p=>{
    const changes=result.personaUpdates.filter(u=>u.personaId===p.id),traits={...cleanTraits(p.traits),...cleanTraits(Object.fromEntries(changes.map(u=>[u.field,u.value])))};
    const level=knowledgeLevelFromText(changes.findLast(u=>u.field==='priorKnowledge')?.value);
    const keywords=[...new Set([...(p.keywords||[]),...changes.flatMap(u=>spokenPersonaKeywords(u.value))])];
    return {...p,traits,keywords,...(level?{priorKnowledgeLevel:level}:{})};
  });
  if (result.specialistTeachers?.length) next.specialistTeachers = [...new Set([...(current.specialistTeachers || []),...result.specialistTeachers.filter(s=>SUBJECTS.includes(s))])];
  if(next.studentPersonas)next.studentPersonas=ensurePersonaNames(next.studentPersonas).map(p=>({...p,description:descriptionWithBehaviors(p)}));
  return next;
}

export function renderContextAssistant(a) {
  return `<section class="context-assistant" aria-label="음성으로 수업 맥락 채우기"><div class="assistant-heading"><div><h3>[음성모드] 편하게 말로 알려주시면 제가 채워드릴게요</h3><p>수업 상황을 편하게 이야기하면 아래 입력란을 정리하고, 필요한 내용을 더 물어봅니다.<br>(아래 칸에 직접 채우시는 것도 가능합니다)</p></div><button type="button" class="secondary" data-action="context-open" ${a.busy || a.recording ? 'disabled' : ''}>${a.open ? '대화 접기' : '대화 시작'}</button></div>
    ${a.open ? `<div class="context-messages" aria-live="polite">${a.messages.map(m=>`<div class="context-message ${m.role}"><b>${m.role==='user'?'선생님':'맥락 도우미'}</b><p>${esc(m.text)}</p></div>`).join('')}${a.busy?'<p role="status">말씀하신 내용을 채우고, 누락·근거·대상을 검증하고 있어요…</p>':''}</div>
    ${a.focusPersonaId?'<p class="field-help">지금은 선택한 가상 학생의 특성을 채우고 있습니다. <button type="button" class="text-button" data-action="context-general">학급 전체 대화로 돌아가기</button></p>':''}
    <p class="context-rounds">추가 질문 ${a.questionRounds||0} / 3회 · 지금까지 알려주신 내용은 유지됩니다. 모르는 항목은 비워 두고 진행해도 됩니다.</p>
    ${a.questions.length?`<div class="context-questions"><b>조금 더 알려주세요</b><ul>${a.questions.map(q=>`<li>${esc(q)}</li>`).join('')}</ul></div>`:a.questionRounds>=3?'<p class="context-rounds">추가 질문을 마쳤습니다. 주어진 정보만으로 진행하며, 필요하면 아래에서 직접 수정할 수 있습니다.</p>':''}
    <label for="context-message">수업 상황 또는 질문에 대한 답변</label><textarea id="context-message" maxlength="18000" placeholder="예: 초등 5학년 24명이고, 모둠마다 태블릿이 있어요. 발표를 어려워하는 학생의 반응을 보고 싶어요." ${a.busy||a.recording?'disabled':''}>${esc(a.draft)}</textarea>
    <div class="context-assistant-actions"><button type="button" class="secondary" data-action="context-record" ${a.busy?'disabled':''}>${a.recording?'■ 녹음 종료':'🎙 말로 답하기'}</button><button type="button" class="primary" data-action="context-send" ${a.busy||a.recording?'disabled':''}>보내고 자동 채우기</button></div>`:''}
    <div class="context-audio"><label class="file-label" for="context-audio">녹음 파일 업로드</label><input id="context-audio" type="file" accept=".mp3,.m4a,.mp4,.wav,.webm,.ogg,.flac,.mpeg,.mpga" ${a.busy||a.recording?'disabled':''}><small>MP3, M4A, WAV 등 · 최대 8MB. 음성을 전사한 뒤 입력란을 채웁니다.</small></div>
    ${a.transcript?`<details><summary>최근 음성 전사 원문</summary><p class="context-transcript">${esc(a.transcript)}</p></details>`:''}
    ${a.verified?'<p class="context-verified" role="status">✓ 입력 근거와 누락 여부를 검증했습니다. 채워진 내용을 최종 확인해 주세요.</p>':''}
    ${a.changes.length?`<details class="context-changes"><summary>최근 자동 입력 근거 ${a.changes.length}개</summary>${a.changes.map(c=>`<p><b>${esc(CONTEXT_FIELDS[c.field]||c.field)}</b>: ${esc(c.value)}<br><small>근거: ${esc(c.sourceQuote)}</small></p>`).join('')}</details>`:''}
    <p class="field-help">대화와 녹음은 AI 분석에 사용됩니다. 앱은 대화·음성 파일을 저장하지 않습니다. 자동 입력한 내용은 아래에서 직접 수정하세요.</p></section>`;
}
