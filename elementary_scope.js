export const ELEMENTARY_GRADES=Array.from({length:6},(_,i)=>`초등학교 ${i+1}학년`);
export function isElementaryGrade(value){
  const text=String(value||'').trim();
  const numbers=[...text.matchAll(/(\d+)\s*학년/g)].map(m=>Number(m[1]));
  return !!text&&!/중학|중등|고등|고교|대학|성인|유치|유아|(?:^|\s)[중고]\s*\d/.test(text)&&numbers.every(n=>n>=1&&n<=6)&&/(?:[1-6]\s*학년|초[1-6](?!\d)|초등.*복식)/.test(text);
}
export function assertElementaryContext(context={}){
  if(context.grade&&!isElementaryGrade(context.grade))throw Error('이 도구는 초등 수업을 지원합니다. 대상 학년을 초등학교 1~6학년으로 알려주세요.');
  for(const p of context.studentPersonas||[])if(p.traits?.grade&&!isElementaryGrade(p.traits.grade))throw Error('학생 페르소나의 학년도 초등학교 1~6학년으로 설정해 주세요.');
}
export function assertElementaryPlan(text,layout){
  const level=layout?.identity?.schoolLevel||'';
  const stated=String(text||'').match(/학교급\s*[:：]?\s*([^\n]{1,20})/)?.[1]||'';
  if(/중학교|중등|고등|고교|대학|유치|유아/.test(level+' '+stated))throw Error('초등 AI 융합수업 지도안을 올려 주세요. 이 도구의 분석과 수정 제안은 초등 수업에 맞춰 제공됩니다.');
}
export const ELEMENTARY_INSTRUCTION='수업 설계·면담·페르소나·가상 수업·개선 제안은 초등학교 1~6학년만 지원합니다. 입력된 초등 학년의 언어 수준, 구체적 조작·관찰 경험, 설명 길이와 집중 시간을 고려하세요. 성취기준은 제공된 초등 자료에서만 인용하고 다른 학교급으로 확대하지 마세요. 학년이 없으면 미지정으로 두고 임의로 채우지 마세요. 추가 질문은 맥락 면담 단계에서 허용된 횟수 안에서만 하며 이후에는 주어진 정보로 진행하세요. 문서 전사·원문 정리는 원문을 그대로 보존하세요.';
