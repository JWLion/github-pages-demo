const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);

import {renderContextAssistant,CONTEXT_FIELDS} from './context_assistant.js';
import {ELEMENTARY_GRADES} from './elementary_scope.js';
import {BEHAVIOR_KEYWORDS,PRIOR_KNOWLEDGE_LEVELS,personaKnowledgeLevel} from './persona_keywords.js';
import {BIG_FIVE_DIMENSIONS,BIG_FIVE_LEVELS,personaBigFiveScores,withoutScoredBigFiveKeywords} from './persona_big_five.js';
import {CONTEXT_SECTIONS} from './context_sections.js';
import {CONTEXT_OPTIONS} from './context_options.js';
import {personaName,descriptionWithBehaviors} from './persona_identity.js';

export function readContextForm(form,current={}) {
  const data = {...current,...Object.fromEntries([...new FormData(form)].filter(([key])=>!key.startsWith('knowledge-')&&!key.startsWith('big-five-')))};
  data.studentPersonas = [...form.querySelectorAll('[data-persona-card]')].map(card => {
    const old=(current.studentPersonas||[]).find(p=>p.id===card.dataset.personaId)||{};
    const level=card.querySelector('[data-persona-level]:checked')?.value||'';
    const bigFiveScores=Object.fromEntries([...card.querySelectorAll('[data-big-five][data-assigned="true"]')].map(input=>[input.dataset.bigFive,Number(input.value)]));
    return {...old,id:card.dataset.personaId,
      bigFiveScores,
      keywords:withoutScoredBigFiveKeywords([...new Set([...(old.keywords||[]).filter(k=>!BEHAVIOR_KEYWORDS.includes(k)),...[...card.querySelectorAll('[data-persona-keyword]:checked')].map(input=>input.value)])],bigFiveScores),
      priorKnowledgeLevel:PRIOR_KNOWLEDGE_LEVELS.includes(level)?level:'',
      description:card.querySelector('[data-persona-description]')?.value.trim()||''};
  });
  return data;
}

export function renderContextStage(context, keywordOptions, assistant,planBasics={evidence:[]}) {
  const c = context || {};
  const personas = Array.isArray(c.studentPersonas) ? c.studentPersonas : [];
  const option = (value, current) => `<option value="${esc(value)}" ${current === value ? 'selected' : ''}>${esc(value)}</option>`;
  const section=(key,body)=>{
    const spec=CONTEXT_SECTIONS[key],active=(assistant.activeSection||'basic')===key;
    const teacherVoice=key==='teacher'&&active&&assistant.open;
    const voice=active?renderContextAssistant(assistant,key):'';
    const fields=`<fieldset class="context-fields" ${assistant.busy||assistant.recording?'disabled':''}>${body}</fieldset>`;
    return `<section class="context-section ${active?'is-active':''}" data-context-section="${key}"><div class="context-section-head"><h3><button type="button" data-action="context-section" data-section="${key}" aria-expanded="${active}" aria-controls="context-body-${key}" ${assistant.busy||assistant.recording?'disabled':''}><span class="section-number">${spec.number}</span>${spec.title}<span class="section-chevron" aria-hidden="true">${active?'−':'+'}</span></button></h3><button type="button" class="context-voice-button" data-action="context-voice" data-section="${key}" ${assistant.busy||assistant.recording?'disabled':''} aria-label="${spec.title} ${teacherVoice?'음성모드 끄기':'음성모드'}" ${key==='teacher'?`aria-pressed="${Boolean(teacherVoice)}"`:''}>🎙 ${teacherVoice?'음성모드 끄기':'음성모드'}</button></div><div class="context-section-body" id="context-body-${key}" ${active?'':'hidden'}>${teacherVoice?'':`<p class="context-section-guide">${spec.prompt}</p>`}${key==='teacher'?fields+voice:voice+fields}</div></section>`;
  };
  return `<div class="stage-scroll context-scroll"><div class="stage-overline">STEP 02 · CONTEXT</div><h2 class="stage-heading">이 초등 수업의 맥락을 알려주세요</h2><p class="stage-desc">한 항목씩 열어 작성해 주세요. 각 항목의 음성모드로 말하거나 직접 입력할 수 있습니다.</p><form id="context-form"><datalist id="big-five-ticks"><option value="1"></option><option value="2"></option><option value="3"></option><option value="4"></option><option value="5"></option></datalist><div class="context-columns"><div class="context-column" aria-label="기본정보와 수업환경">
${section('basic',`<p class="field-help">원본 AI 융합수업 지도안에 명시된 정보만 미리 채웠습니다. 비어 있는 항목은 직접 입력하거나 대화로 알려주세요.</p>
        ${planBasics.evidence.length?`<details class="plan-basic-evidence"><summary>원본에서 확인한 기본정보 · ${planBasics.evidence.length}개</summary>${planBasics.evidence.map(e=>`<p><b>${esc(CONTEXT_FIELDS[e.field])}</b>: ${esc(e.value)}${c[e.field]!==e.value?' <span>· 현재 입력값은 수정됨</span>':''}<br><small>${esc(e.sourceQuote)}</small></p>`).join('')}</details>`:''}
        <div class="field-grid">
          <div class="field"><label for="grade">초등 학년 / 대상</label><input id="grade" name="grade" list="elementary-grades" placeholder="예: 초등학교 5학년" value="${esc(c.grade || '')}"><datalist id="elementary-grades">${ELEMENTARY_GRADES.map(v=>`<option value="${v}"></option>`).join('')}</datalist><small class="field-help">초등학교 1~6학년 수업을 지원합니다.</small></div>
          <div class="field"><label for="subject">과목 / 단원</label><input id="subject" name="subject" placeholder="예: 과학 · 물질의 상태" value="${esc(c.subject || '')}"></div>
          <div class="field"><label for="duration">수업 시간</label><input id="duration" name="duration" placeholder="예: 40분" value="${esc(c.duration || '')}"></div>
          <div class="field"><label for="classSize">학생 수</label><input id="classSize" name="classSize" placeholder="예: 28명" value="${esc(c.classSize || '')}"></div>
        </div>`)}
${section('environment',`<div class="field-grid">
          <div class="field"><label for="wifi">인터넷 환경</label><select id="wifi" name="wifi"><option value="">선택해 주세요</option>${CONTEXT_OPTIONS.wifi.map(value => option(value, c.wifi)).join('')}</select></div>
          <div class="field"><label for="devices">기기 사용</label><select id="devices" name="devices"><option value="">선택해 주세요</option>${CONTEXT_OPTIONS.devices.map(value => option(value, c.devices)).join('')}</select></div>
        </div>
        <div class="field"><label for="resources">활용 가능한 자원</label><input id="resources" name="resources" placeholder="예: 빔 프로젝터, 활동지" value="${esc(c.resources || '')}"></div>`)}
</div><div class="context-column" aria-label="교사와 학생 페르소나">${section('teacher',`<p class="persona-help">평소 선생님의 스타일을 알려주세요. <strong>주교사는 이 도구를 사용하는 선생님입니다.</strong></p><div class="primary-teacher-label">주교사 · 나</div>
        <div class="field"><label for="teachingStyle">평소 수업 방식과 말투</label><textarea id="teachingStyle" name="teachingStyle" placeholder="예: 일상 사례로 시작하고, 질문을 통해 개념을 이끌어냅니다.">${esc(c.teachingStyle || '')}</textarea></div>
        <div class="field"><label for="teacherPriorities">수업에서 지키고 싶은 원칙</label><textarea id="teacherPriorities" name="teacherPriorities" placeholder="예: 학생이 직접 자료를 해석하도록 기다립니다.">${esc(c.teacherPriorities || '')}</textarea></div>`)}
${section('students',`<p class="persona-help">여기서 만든 가상 학생이 시뮬레이션에 등장합니다. 각 학생의 키워드를 고르고, 필요하면 특징을 자세히 적어 주세요.</p>
        <p class="persona-simulation-note">다양한 교실 상황을 살펴볼 수 있도록 수업에 비협조적인 행동을 하는 가상 학생을 최소 1명 포함합니다. 아래 행동 키워드로 대상을 바꿀 수 있습니다.</p>
        <div class="field"><label for="studentContext">학급 전체의 사전지식과 참여 특성</label><textarea id="studentContext" name="studentContext" placeholder="예: 데이터 분석 경험은 적지만 사회 문제에 대한 관심은 높습니다.">${esc(c.studentContext || '')}</textarea><div class="field-help">실제 학생의 이름이나 민감한 개인정보는 입력하지 않아도 됩니다.</div></div>
        <div class="persona-editor-list">${personas.map((persona, index) => `<section class="persona-editor" data-persona-card data-persona-id="${esc(persona.id)}">
          <div class="persona-editor-head"><strong>${esc(personaName(persona,index))} <small>가상 학생 ${index + 1}</small></strong><button type="button" class="text-button" data-action="remove-persona" data-id="${esc(persona.id)}" ${personas.length === 1 ? 'disabled' : ''}>삭제</button></div>
          <div class="field"><label>학생의 선행 지식상태</label><div class="persona-keywords">${PRIOR_KNOWLEDGE_LEVELS.map(level=>`<label class="keyword-choice"><input type="radio" name="knowledge-${esc(persona.id)}" data-persona-level value="${level}" ${personaKnowledgeLevel(persona)===level?'checked':''}><span>${level}</span></label>`).join('')}</div><small class="field-help">이 수업 주제에 대한 선행지식입니다. 모르면 선택하지 않아도 됩니다.</small></div>
          <div class="field big-five-field"><p class="big-five-title">Big Five 성격 · 5점 척도 · 선택</p><p class="field-help">가로 슬라이더를 움직여 선택하세요. 1 매우 낮음 · 3 보통 · 5 매우 높음</p><div class="big-five-scale">${BIG_FIVE_DIMENSIONS.map(d=>{const score=personaBigFiveScores(persona)[d.id],id=`big-five-${persona.id}-${d.id}`;return `<div class="big-five-row"><label for="${esc(id)}" title="1 · ${d.low} / 5 · ${d.high}">${d.label}</label><input type="range" id="${esc(id)}" name="${esc(id)}" min="1" max="5" step="1" value="${score||3}" data-big-five="${d.id}" data-assigned="${Boolean(score)}" list="big-five-ticks" aria-label="${esc(personaName(persona,index))} ${d.label}" aria-valuetext="${score?`${score}점 · ${BIG_FIVE_LEVELS[score-1]}`:'미선택'}"><output for="${esc(id)}">${score?`${score}점 · ${BIG_FIVE_LEVELS[score-1]}`:'선택 전'}</output></div>`;}).join('')}</div><small class="field-help">회색 슬라이더는 아직 미선택입니다. 모르는 특성은 비워 두어도 됩니다.</small><button type="button" class="text-button big-five-reset" data-action="clear-big-five" data-id="${esc(persona.id)}">성격 척도 선택 초기화</button></div>
          <div class="field"><label for="persona-${index}">추가로 알려줄 특징 · 선택</label><div class="persona-keywords behavior-shortcuts">${BEHAVIOR_KEYWORDS.map(keyword=>`<label class="keyword-choice"><input type="checkbox" data-persona-keyword data-persona-behavior value="${esc(keyword)}" ${(persona.keywords||[]).includes(keyword)?'checked':''}><span>${esc(keyword)}</span></label>`).join('')}</div><small class="field-help">선택한 특징은 아래에 입력됩니다. 구체적인 상황을 덧붙여 주세요.</small><textarea id="persona-${index}" data-persona-description placeholder="수업시간에 일어나서 뒤에 있는 실험도구를 만집니다.">${esc(descriptionWithBehaviors(persona))}</textarea></div>
          <button type="button" class="text-button" data-action="show-persona-profile" data-id="${esc(persona.id)}">프로필 보기</button><p class="field-help">대화로 알려주신 세부 특성도 유지됩니다. 필요한 경우에만 프로필을 열어 확인하세요.</p>
        </section>`).join('')}</div>
        <button type="button" class="secondary add-persona" data-action="add-persona" ${personas.length >= 8 ? 'disabled' : ''}>+ 학생 페르소나 추가</button>
        <p class="field-help">시뮬레이션에는 최대 8명의 가상 학생을 설정할 수 있습니다.</p>`)}
</div></div></form>
    <label class="context-review"><input id="context-reviewed" type="checkbox" ${assistant.reviewed?'checked':''} ${assistant.busy||assistant.recording?'disabled':''}><span>${assistant.used?'자동 입력한':'입력한'} 기본 정보·환경·교사·학생 설정을 검토했습니다.</span></label>
  </div><div class="panel-footer context-footer"><span class="footer-hint">입력 내용은 다음 단계의 시뮬레이션 조건이 됩니다.<br>전체 내용 확인한 후 검토 여부에 체크해주세요.</span><button type="submit" form="context-form" class="primary next-step" ${assistant.busy || assistant.recording || !assistant.reviewed ? 'disabled' : ''}>시뮬레이션 시작하기 →</button></div>`;
}
