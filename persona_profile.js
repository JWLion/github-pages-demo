import {PERSONA_CRITERIA as SOURCE_CRITERIA} from './persona_catalog.js';
import {personaKnowledgeLevel} from './persona_keywords.js';
import {personaName} from './persona_identity.js';
import {BIG_FIVE_DIMENSIONS,personaBigFiveScores,bigFiveSummary} from './persona_big_five.js';
export const PERSONA_CRITERIA=SOURCE_CRITERIA.filter(c=>c.id!=='major');
export const PERSONA_FIELDS=PERSONA_CRITERIA.filter(c=>c.id!=='age').map(c=>c.id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function cleanTraits(traits={}) {
  return Object.fromEntries(PERSONA_FIELDS.filter(key=>typeof traits?.[key]==='string'&&traits[key].trim()).map(key=>[key,traits[key].trim().slice(0,1200)]));
}
export const SPARSE_PERSONA_CONFIRMATION='지금 상태로도 대화는 만들어지지만, 선생님께서 학생들에 대한 정보를 조금 더 주시면 제가 더 생생한 대화를 만들 수 있습니다. 그냥 진행할까요?';
const hasPersonaInfo=value=>typeof value==='string'&&Boolean(value.trim())&&!/^(?:모름|모르겠(?:음|어요|습니다)|잘\s*모르겠(?:음|어요|습니다)|미지정|미입력|미정|알\s*수\s*없음|없음|없어요|없습니다|선택\s*안\s*함|[-?？]+)[.!。\s]*$/.test(value.trim());
export function hasSparsePersonaInformation(context={}) {
  const personas=Array.isArray(context.studentPersonas)?context.studentPersonas:[];
  if(!personas.length)return true;
  const sparse=personas.filter(persona=>{
    const traits=cleanTraits(persona.traits);
    const keywords=(persona.keywords||[]).filter(hasPersonaInfo);
    // A behavior shortcut is also copied into the description; count it once.
    const description=String(persona.description||'').split(/\n+/).filter(line=>!keywords.includes(line.trim())).join('\n');
    const knowledge=Boolean(personaKnowledgeLevel(persona))||['priorKnowledge','misconceptions','achievement'].some(key=>hasPersonaInfo(traits[key]))||keywords.some(k=>/사전지식|선행지식/.test(k));
    const characteristics=Object.keys(personaBigFiveScores(persona)).length>0||keywords.some(k=>!/사전지식|선행지식/.test(k))||['bigFive','personality'].some(key=>hasPersonaInfo(traits[key]));
    const participation=['motivation','goalCommitment','selfEfficacy','stress','interest','emotion','questionBehavior','learningDifficulties','languageStyle','knowledgeChange'].some(key=>hasPersonaInfo(traits[key]));
    // Advisory only: at least half of the students have fewer than two sources
    // of useful information. Names, demographics and default labels don't count.
    return [knowledge,characteristics,participation,hasPersonaInfo(description),hasPersonaInfo(context.studentContext)].filter(Boolean).length<2;
  }).length;
  return sparse>=Math.ceil(personas.length/2);
}
export function renderPersonaSummary(persona,index,simulationState){
  const traits=cleanTraits(persona.traits),known=PERSONA_CRITERIA.filter(c=>traits[c.id]);
  return `<div class="profile-dialog-head"><h2 id="persona-profile-title">${esc(personaName(persona,index))} 프로필</h2><button type="button" class="secondary" data-close-profile aria-label="프로필 닫기">닫기</button></div><p class="field-help">선생님이 선택하거나 알려주신 내용입니다. 현재 열린 작업에서만 유지됩니다.</p>${personaKnowledgeLevel(persona)?`<h3>학생의 선행 지식상태</h3><p>${esc(personaKnowledgeLevel(persona))}</p>`:''}${bigFiveSummary(persona).length?`<h3>Big Five 성격 · 5점 척도</h3><ul>${bigFiveSummary(persona).map(value=>`<li>${esc(value)}</li>`).join('')}</ul>`:''}<h3>선택한 키워드</h3><div class="profile-keywords">${(persona.keywords||[]).map(k=>`<span class="persona-tag">${esc(k)}</span>`).join('')||'<p>아직 선택한 키워드가 없습니다.</p>'}</div>${persona.description?`<h3>선생님이 알려주신 특징</h3><p class="profile-description">${esc(persona.description)}</p>`:''}${known.length?`<h3>대화에서 정리한 특성</h3><dl class="profile-traits">${known.map(c=>`<dt>${esc(c.label)}</dt><dd>${esc(traits[c.id])}</dd>`).join('')}</dl>`:''}${simulationState?.memory?`<h3>가상 수업에서 나타난 반응</h3><p class="profile-description">${esc(simulationState.memory)}</p>${simulationState.emotion?`<p>현재 가상 반응의 정서: ${esc(simulationState.emotion)}</p>`:''}`:''}<p class="field-help">알려주지 않은 특성은 추정해서 채우지 않습니다. 실제 학생의 성격 진단이 아닙니다.</p>`;
}
const questions={
  priorKnowledge:'이미 아는 개념, 헷갈리는 개념, 처음 접하는 개념을 각각 알려주세요.',
  misconceptions:'어떤 오개념이나 대표적인 오답이 있나요? 없다면 “없음”이라고 알려주세요.',
  achievement:'학업 성취수준은 어떤가요? 앞서 말씀하신 사전지식과 다른 점도 알려주세요.',
  bigFive:'새로운 활동에 대한 개방성, 성실성, 외향성, 우호성, 정서적 안정성을 행동으로 설명해 주실 수 있나요?',
  personality:'성격을 표현하는 말 두세 가지는 무엇인가요?',
  motivation:'이 수업에 참여하려는 동기나 노력하는 이유가 있나요?',
  emotion:'수업을 시작할 때 어떤 기분일까요?',
  questionBehavior:'모르는 점을 바로 질문하나요, 망설이나요? 질문하는 모습을 알려주세요.',
  learningDifficulties:'인지·학습 전략·관계·정서 중 어려운 영역과 구체적인 상황이 있나요?',
  name:'사용하고 싶은 가상 이름이 있나요? 비워 두면 자동으로 만든 가상 이름을 사용합니다.',
  gender:'성별을 설정할 필요가 있나요? 필요 없으면 “미지정”으로 두셔도 됩니다.',
  grade:'이 가상 학생의 학교급과 학년은 무엇인가요?'
};
const hints={priorKnowledge:'개념마다 이미 아는 것(숙달), 헷갈리는 것(혼동), 처음 배우는 것(미지)을 적어 주세요.',misconceptions:'학생이 맞다고 생각하는 오개념과 대표적인 오답을 적어 주세요.',achievement:'학업 수준을 설명해 주세요. 사전지식과 다른 점이 있다면 함께 적어 주세요.',bigFive:'개방성·성실성·외향성·우호성·정서적 안정성이 수업에서 어떻게 드러나는지 알려주세요.',personality:'성격을 표현하는 말 두세 가지와 관찰한 행동을 적어 주세요.',motivation:'참여하려는 이유, 노력을 기울이는 정도, 어려워도 계속하려는 모습을 알려주세요.',goalCommitment:'목표를 끝까지 이루려는 정도를 알려주세요. 참여 동기와 다른 점이 있으면 함께 적어 주세요.',selfEfficacy:'스스로 할 수 있다고 생각하는 정도와 어려운 과제를 만났을 때의 행동을 적어 주세요.',stress:'학습이나 발표에서 느끼는 부담과 불안을 알려주세요.',interest:'이 주제에 관심이 있는지, 어떤 점을 궁금해하는지 적어 주세요.',emotion:'수업을 시작할 때의 기분을 적어 주세요. 이후 정서는 대화에 따라 달라집니다.',questionBehavior:'바로 질문하는지, 망설이는지와 실제 질문하는 모습을 알려주세요.',learningDifficulties:'개념 이해, 학습 전략, 친구 관계, 정서 중 어려운 영역과 구체적인 상황을 적어 주세요.',languageStyle:'교사·친구에게 쓰는 말투, 익숙한 어휘, 한국어 사용 정도 등을 적어 주세요.',name:'실명 대신 사용할 가상 이름입니다. 비워 두면 자동으로 만든 가상 이름을 사용합니다.',gender:'수업 탐색에 필요할 때만 설정하세요. 성별로 성격이나 능력을 추정하지 않습니다.',grade:'기본 정보와 학년이 다른 경우 적어 주세요. 나이는 따로 입력하지 않습니다.',family:'학습 어려움과 관련된 가상 배경이 필요할 때만 적어 주세요.',hobbies:'수업과 연결하고 싶은 취미나 선호를 적어 주세요.',knowledgeChange:'어떤 설명·반례·질문을 접하면 오개념을 바꾸거나 이해하도록 할지 알려주세요.',memory:'대화 내내 기억했으면 하는 내용이 있다면 적어 주세요. 직전 대화와 이해 상태는 자동으로 이어집니다.'};
export function missingPersonaQuestions(context={},focusId='') {
  const personas=(context.studentPersonas||[]).slice(0,8);
  const candidates=focusId?personas.filter(p=>p.id===focusId):personas;
  const result=[];
  for(const p of candidates){
    const index=personas.indexOf(p)+1,traits=cleanTraits(p.traits);
    for(const c of PERSONA_CRITERIA){
      if(c.id==='bigFive'&&Object.keys(personaBigFiveScores(p)).length===BIG_FIVE_DIMENSIONS.length)continue;
      if((c.id==='priorKnowledge'&&personaKnowledgeLevel(p))||!c.ask||!questions[c.id]||traits[c.id]||(c.id==='grade'&&context.grade))continue;
      result.push(`가상 학생 ${index}${p.name ? ` (${personaName(p,index-1)})` : ""} · ${c.label}: ${questions[c.id]}`);
      if(result.length===3)return result;
    }
  }
  return result;
}
export function renderPersonaProfile(persona,index){
  const traits=cleanTraits(persona.traits),groups=[...new Set(PERSONA_CRITERIA.map(c=>c.category))];
  return `<details class="persona-profile"><summary>학생 특성 자세히 설정 · ${Object.keys(traits).length}개 입력</summary><p class="field-help">알고 있는 내용만 적어 주세요. 모르는 항목은 비워 두거나 “모름·미지정”으로 남길 수 있습니다. 나이는 학년으로 대신합니다.</p>${groups.map(group=>`<fieldset class="persona-trait-group"><legend>${esc(group)}</legend>${PERSONA_CRITERIA.filter(c=>c.category===group&&c.id!=='age').map(c=>`<div class="field"><label for="trait-${index}-${c.id}">${esc(c.label)}${c.ask?'':' · 선택'}</label><textarea id="trait-${index}-${c.id}" data-persona-trait="${c.id}" maxlength="1200" placeholder="${c.id==='grade'?'비워 두면 기본 정보의 학년을 사용합니다.':'선생님이 알려주신 내용만 반영합니다.'}">${esc(traits[c.id]||'')}</textarea><small class="field-help">${esc(hints[c.id]||'')}</small></div>`).join('')}</fieldset>`).join('')}</details><button class="secondary persona-ask" type="button" data-action="persona-questions" data-id="${esc(persona.id)}">이 학생의 부족한 정보 질문받기</button>`;
}
export const PERSONA_SIMULATION_RULES=`학생의 traits와 교사가 직접 입력한 설명이 페르소나의 근거다. priorKnowledgeLevel의 상·중·하는 이 수업 주제의 선행지식 상태이며 지능·성격·인성 평가가 아니다. 교사가 선택한 떠들기·친구 방해·수업과 무관한 이야기·과제 미완료 같은 행동도 실제 가상 발화나 짧은 행동 묘사로 반영한다. 모든 반응을 모범 답변으로 바꾸거나 처음부터 협조적으로 교정하지 않는다. 교사의 개입이 있을 때 그 내용에 맞게 반응하며 단번에 완벽하게 개선되었다고 가정하지 않는다. Big Five만으로 문제 행동을 추론하지 않고 명시한 행동 설정에 따른다. 빈 항목을 실제 학생의 성격·성취·성별·가족사로 확정하지 않는다. 이름·성별에서 능력이나 행동을 추정하지 않는다. 나이는 초등 학년으로 대신한다. 초등학생의 구체적인 경험과 어휘 수준에 맞춰 반응한다. Big Five나 동기·몰입·자기효능감·스트레스 수치가 주어지면 발화에서는 점수가 아닌 행동으로 표현한다. 점수가 없으면 만들어내지 않는다. 성취수준과 선행지식, 성격 서술이 모순되면 단정하지 않는다. 혼동·오개념은 처음에 자신의 생각이 맞다고 믿되 반례나 추론 질문 등 실제 수업 근거를 접한 뒤에만 바뀐다. 이해 상태와 정서는 대화에 따라 변화할 수 있다. knowledgeChange에 설정한 전이 조건을 따르고, 직전 simulationState와 대화를 기억한다. 임의의 망각은 적용하지 않는다. simulationState는 가상 수업의 관찰 기록이며 실제 학생 진단이 아니다.`;
