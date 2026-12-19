import {CONTEXT_SECTIONS} from './context_sections.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const CONTEXT_FIELDS = {grade:'학년 / 대상',subject:'과목 / 단원',duration:'수업 시간',classSize:'학생 수',wifi:'인터넷 환경',devices:'기기 사용',resources:'활용 가능한 자원',teachingStyle:'평소 수업 방식과 말투',teacherPriorities:'수업에서 지키고 싶은 원칙',studentContext:'학급 전체 특성'};
export const SUBJECTS = ['국어','도덕','사회','수학','과학','실과','영어','정보'];
import {cleanTraits} from './persona_profile.js';
import {knowledgeLevelFromText,spokenPersonaKeywords} from './persona_keywords.js';
import {ensurePersonaNames,descriptionWithBehaviors} from './persona_identity.js';
import {explicitBigFiveScores,personaBigFiveScores,withoutScoredBigFiveKeywords} from './persona_big_five.js';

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
      next.studentPersonas[i].bigFiveScores={...personaBigFiveScores(old),...explicitBigFiveScores(p.traits?.bigFive)};
    });
  }
  if(result.personaUpdates?.length) next.studentPersonas=(next.studentPersonas||[]).map(p=>{
    const changes=result.personaUpdates.filter(u=>u.personaId===p.id),traits={...cleanTraits(p.traits),...cleanTraits(Object.fromEntries(changes.map(u=>[u.field,u.value])))};
    const level=knowledgeLevelFromText(changes.findLast(u=>u.field==='priorKnowledge')?.value);
    const keywords=[...new Set([...(p.keywords||[]),...changes.flatMap(u=>spokenPersonaKeywords(u.value))])];
    const bigFiveScores={...personaBigFiveScores(p),...explicitBigFiveScores(changes.filter(u=>u.field==='bigFive').map(u=>u.value).join(', '))};
    return {...p,traits,keywords:withoutScoredBigFiveKeywords(keywords,bigFiveScores),bigFiveScores,...(level?{priorKnowledgeLevel:level}:{})};
  });
  if (result.specialistTeachers?.length) next.specialistTeachers = [...new Set([...(current.specialistTeachers || []),...result.specialistTeachers.filter(s=>SUBJECTS.includes(s))])];
  if(next.studentPersonas)next.studentPersonas=ensurePersonaNames(next.studentPersonas).map(p=>({...p,description:descriptionWithBehaviors(p)}));
  return next;
}

export function renderContextAssistant(a,section=a.activeSection||'basic') {
  if(!a.open)return '';
  const spec=CONTEXT_SECTIONS[section]||CONTEXT_SECTIONS.basic;
  if(section==='teacher')return `<section class="context-assistant context-assistant-inline" aria-label="교사 수업 방식과 원칙 음성 입력">
    <p class="context-inline-help">위 두 질문에 편하게 말로 답하거나 직접 적어 주세요. 말씀하신 내용은 해당 입력란에 나누어 정리합니다.</p>
    ${a.recording?'<p class="context-inline-status" role="status">듣고 있어요. 답변을 마치면 ‘녹음 종료’를 눌러 주세요.</p>':a.busy?'<p class="context-inline-status" role="status">말씀하신 내용을 두 입력란에 정리하고 있어요…</p>':''}
    <div class="context-assistant-actions"><button type="button" class="secondary" data-action="context-record" ${a.busy?'disabled':''}>${a.recording?'■ 녹음 종료':'🎙 말로 답하기'}</button><button type="button" class="primary" data-action="context-send" ${a.busy||a.recording?'disabled':''}>저장하기</button></div>
    ${a.questions.length?`<div class="context-questions"><b>조금 더 알려주세요</b><ul>${a.questions.map(q=>`<li>${esc(q)}</li>`).join('')}</ul><p>위 입력란에 내용을 덧붙이거나 말로 답해 주세요.</p></div>`:''}
    ${a.messages.length?`<details class="context-history"><summary>답변 정리 내역</summary><div class="context-messages">${a.messages.map(m=>`<div class="context-message ${m.role}"><b>${m.role==='user'?'선생님':'맥락 도우미'}</b><p>${esc(m.text)}</p></div>`).join('')}</div></details>`:''}
    ${a.transcript?`<details><summary>최근 음성 전사 원문</summary><p class="context-transcript">${esc(a.transcript)}</p></details>`:''}
    ${a.verified?'<p class="context-verified" role="status">✓ 입력 근거를 검토했습니다. 두 입력란에 정리된 내용을 확인해 주세요.</p>':''}
    ${a.changes.length?`<details class="context-changes"><summary>최근 자동 입력 근거 ${a.changes.length}개</summary>${a.changes.map(c=>`<p><b>${esc(CONTEXT_FIELDS[c.field]||c.field)}</b>: ${esc(c.value)}<br><small>근거: ${esc(c.sourceQuote)}</small></p>`).join('')}</details>`:''}
    <p class="context-rounds">추가 질문 ${a.questionRounds||0} / 3회 · 모르는 항목은 비워 두어도 됩니다.</p>
    <p class="field-help">녹음은 전사 후 앱 메모리에서 해제되며, 입력한 내용은 직접 수정할 수 있습니다.</p>
  </section>`;
  return `<section class="context-assistant" aria-label="${spec.title} 음성 도우미"><div class="assistant-heading"><div><h4>${spec.title} · 말로 함께 채우기</h4><p>${spec.prompt}</p></div><button type="button" class="text-button" data-action="context-open" ${a.busy||a.recording?'disabled':''}>닫기</button></div>
  <div class="context-messages" aria-live="polite">${a.messages.map(m=>`<div class="context-message ${m.role}"><b>${m.role==='user'?'선생님':'맥락 도우미'}</b><p>${esc(m.text)}</p></div>`).join('')}${a.busy?'<p role="status">말씀하신 내용을 채우고 확인하고 있어요…</p>':''}</div>
  ${a.questions.length?`<div class="context-questions"><b>조금 더 알려주세요</b><ul>${a.questions.map(q=>`<li>${esc(q)}</li>`).join('')}</ul></div>`:''}
  <label for="context-message">${spec.title}에 대한 답변</label><textarea id="context-message" maxlength="18000" placeholder="${esc(spec.example)}" ${a.busy||a.recording?'disabled':''}>${esc(a.draft)}</textarea>
  <div class="context-assistant-actions"><button type="button" class="secondary" data-action="context-record" ${a.busy?'disabled':''}>${a.recording?'■ 녹음 종료':'🎙 말로 답하기'}</button><button type="button" class="primary" data-action="context-send" ${a.busy||a.recording?'disabled':''}>저장하기</button></div>
  <p class="context-rounds">추가 질문 ${a.questionRounds||0} / 3회 · 모르는 항목은 비워 두어도 됩니다.</p>
  ${a.transcript?`<details><summary>최근 음성 전사 원문</summary><p class="context-transcript">${esc(a.transcript)}</p></details>`:''}
  ${a.verified?'<p class="context-verified">✓ 입력 근거를 검토했습니다. 자동으로 채운 내용을 확인해 주세요.</p>':''}
  ${a.changes.length?`<details class="context-changes"><summary>최근 자동 입력 근거 ${a.changes.length}개</summary>${a.changes.map(c=>`<p><b>${esc(CONTEXT_FIELDS[c.field]||c.field)}</b>: ${esc(c.value)}<br><small>근거: ${esc(c.sourceQuote)}</small></p>`).join('')}</details>`:''}
  <p class="field-help">선택한 항목의 정보만 채웁니다. 녹음은 전사 후 앱 메모리에서 해제되며, 입력한 내용은 직접 수정할 수 있습니다.</p></section>`;
}
