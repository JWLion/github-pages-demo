export const BASE_PERSONA_KEYWORDS=['사례로 이해','질문이 많음','발표에 신중','시각 자료 선호','토론 선호','혼자 탐구','사전지식 부족','사전지식 풍부','실생활 연결','근거를 따짐'];
export const BIG_FIVE_KEYWORDS=['개방성 · 호기심이 많음','개방성 · 새로운 활동을 꺼림','성실성 · 계획적임','성실성 · 과제를 끝내기 어려움','외향성 · 적극적으로 말함','외향성 · 조용히 생각함','우호성 · 협력적임','우호성 · 친구 의견을 받아들이기 어려움','정서적 안정성 · 차분함','정서적 안정성 · 쉽게 긴장함'];
export const BEHAVIOR_KEYWORDS=['수업시간에 떠듦','옆 친구의 수업 참여를 방해함','수업과 관련 없는 이야기를 자주 함'];
export const PRIOR_KNOWLEDGE_LEVELS=['상','중','하'];
export const VISIBLE_PERSONA_KEYWORDS=[...BIG_FIVE_KEYWORDS,...BEHAVIOR_KEYWORDS];
export const PERSONALITY_KEYWORDS=['신중함','도전적임','인내심이 있음','독립적임','공감하는 편','경쟁을 즐김'];
export const PERSONA_KEYWORDS=[...BASE_PERSONA_KEYWORDS,...VISIBLE_PERSONA_KEYWORDS,...PERSONALITY_KEYWORDS,'개방성 · 익숙한 방식 선호','성실성 · 유연하게 진행','우호성 · 비판적으로 검토'];
export function knowledgeLevelFromText(value){
  const t=String(value||'').replace(/\s+/g,'');
  if(PRIOR_KNOWLEDGE_LEVELS.includes(t))return t;
  const bare=t.match(/^(상|중|하)(?:수준|정도|입니다|예요|이에요)(?:[.!]|$)/);if(bare)return bare[1];
  return t.match(/(?:선행|사전)지식(?:상태|수준)?(?:은|는|이|가|:)?(상|중|하)(?:수준|정도|입니다|예요|이에요|[,.]|$)/)?.[1]||'';
}
export function personaKnowledgeLevel(persona){return Object.hasOwn(persona||{},'priorKnowledgeLevel')?(PRIOR_KNOWLEDGE_LEVELS.includes(persona.priorKnowledgeLevel)?persona.priorKnowledgeLevel:''):knowledgeLevelFromText(persona?.traits?.priorKnowledge);}
// Explicitly described characteristics only: disruptive behavior does not imply a personality score.
export function spokenPersonaKeywords(value){
  const parts=String(value||'').split(/[.!?。\n]|하지만|그런데/).map(s=>s.replace(/\s+/g,''));
  const aliases=[/호기심이많|호기심많/,/새로운활동을꺼|새활동을꺼/,/계획적/,/과제를끝내기어려|과제를끝내지못|과제를마치지못/,/적극적으로말/,/조용히생각/,/협력적/,/친구의?의견을받아들이기어려/,/차분/,/쉽게긴장|긴장을잘/,
    /수업시간에?떠[들듦]|수업중에?떠[들듦]/,/(?:옆)?친구.*(?:수업|참여|공부).*방해/,/수업과?(?:는)?(?:관련|상관)(?:이)?없는.*(?:이야기|말)|딴소리/];
  return VISIBLE_PERSONA_KEYWORDS.filter((keyword,i)=>parts.some(t=>!/[?？]|않|아니|안해|안함|모르|싶|예를들|일까|인가|인지|있으면|없으면|다면|라면/.test(t)&&(t.includes(keyword.replace(/\s+/g,''))||aliases[i].test(t))));
}
