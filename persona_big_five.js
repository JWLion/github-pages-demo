export const BIG_FIVE_DIMENSIONS=[
  {id:'openness',label:'개방성',low:'익숙한 활동 선호',high:'새로운 활동에 호기심'},
  {id:'conscientiousness',label:'성실성',low:'계획·마무리에 도움 필요',high:'계획적으로 끝까지 수행'},
  {id:'extraversion',label:'외향성',low:'조용히 생각하는 편',high:'적극적으로 말하는 편'},
  {id:'agreeableness',label:'우호성',low:'친구 의견 수용에 도움 필요',high:'협력하고 의견을 수용'},
  {id:'emotionalStability',label:'정서적 안정성',low:'쉽게 긴장하는 편',high:'차분하게 대응하는 편'}
];
export const BIG_FIVE_LEVELS=['매우 낮음','낮음','보통','높음','매우 높음'];
export function normalizeBigFiveScores(value={}){
  return Object.fromEntries(BIG_FIVE_DIMENSIONS.flatMap(d=>/^[1-5]$/.test(String(value?.[d.id]??''))?[[d.id,Number(value[d.id])]]:[]));
}
// Scores come only from an explicit selection or a teacher's stated numeric score.
export function explicitBigFiveScores(value=''){
  const text=String(value),scores={};
  for(const d of BIG_FIVE_DIMENSIONS){
    const pattern=new RegExp(`${d.label.replace(/ /g,'\\s*')}(?:은|는|이|가)?\\s*[:：]?\\s*([1-5])\\s*(?:점|/\\s*5)`,'g');
    const matches=[...text.matchAll(pattern)];
    if(matches.length!==1)continue;
    const match=matches[0],start=Math.max(text.lastIndexOf('.',match.index),text.lastIndexOf(',',match.index),text.lastIndexOf('\n',match.index))+1;
    const clause=text.slice(start).split(/[,.\n]/)[0];
    if(/모르|아니|않|가정|예를|라면|다면|인가|일까|[?？]/.test(clause))continue;
    scores[d.id]=Number(match[1]);
  }
  return scores;
}
export function personaBigFiveScores(persona={}){
  return Object.hasOwn(persona,'bigFiveScores')?normalizeBigFiveScores(persona.bigFiveScores):explicitBigFiveScores(persona.traits?.bigFive);
}
export function bigFiveSummary(persona){
  const scores=personaBigFiveScores(persona);
  return BIG_FIVE_DIMENSIONS.filter(d=>scores[d.id]).map(d=>`${d.label} ${scores[d.id]}/5 · ${BIG_FIVE_LEVELS[scores[d.id]-1]}`);
}
export function withoutScoredBigFiveKeywords(keywords=[],scores={}){
  return keywords.filter(k=>!BIG_FIVE_DIMENSIONS.some(d=>scores[d.id]&&(String(k).startsWith(d.label+' · ')||(d.id==='agreeableness'&&String(k).startsWith('친화성 · ')))));
}
export function personaDisplayKeywords(persona={}){
  return [...withoutScoredBigFiveKeywords(persona.keywords,personaBigFiveScores(persona)),...bigFiveSummary(persona)];
}
export const BIG_FIVE_SIMULATION_RULES='bigFiveScores는 교사가 정한 가상 성격의 1~5점 척도이며 1=매우 낮음, 2=낮음, 3=보통, 4=높음, 5=매우 높음이다. 점수는 좋고 나쁨의 평가가 아니다. openness=개방성, conscientiousness=성실성, extraversion=외향성, agreeableness=우호성, emotionalStability=정서적 안정성이다. 정서적 안정성은 높은 점수일수록 차분한 방향이며 불안정성 점수가 아니다. 같은 특성의 과거 키워드나 traits.bigFive 서술과 충돌하면 최신 bigFiveScores를 우선한다. 미선택 특성의 점수는 추정하지 않는다. 숫자를 대사로 읽지 말고 장면 속 말투와 행동에 반영한다. 성격 점수만으로 방해 행동을 추론하지 않는다.';
