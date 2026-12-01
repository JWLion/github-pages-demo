// Deterministic recovery for explicit basic facts. Never fill from model guesses.
const uncertain=/[?？]|예시|예를\s*들|가정|만약|모르|미정|아마|일지도|인지|이거나|또는|아니|아닌|아닙|없|않/;
export function explicitContextFacts(message,context={},questions=[]){
  const candidates=[],names=(context.studentPersonas||[]).flatMap(p=>[p.name,p.traits?.name]).filter(Boolean);
  const add=(field,value,sourceQuote)=>candidates.push({field,value:value.trim(),sourceQuote:sourceQuote.trim()});
  for(const clause of String(message||'').split(/(?<=[.!?。！？\n])|그리고|그런데/).map(s=>s.trim()).filter(Boolean)){
    const individual=/(?:가상\s*)?학생\s*[1-8]|[1-8]\s*번\s*학생/.test(clause)||names.some(n=>clause.includes(n));
    if(uncertain.test(clause))continue;
    if(!individual){
      const grades=[...clause.matchAll(/(?:초등학교|초등|초)\s*([1-6])\s*학년|(?<!\d)([1-6])\s*학년/g)];
      if(grades.length===1&&!/중학교|고등학교|중등|고등|교과서|작년|지난해|내년|동생|자녀/.test(clause)){
        add('grade',grades[0][0],grades[0][0]);
        const after=clause.slice(grades[0].index+grades[0][0].length).match(/^\s*(?:이고|이고요|이며|이고,|,)?\s*(\d{1,3}\s*명)/);
        if(after)add('classSize',after[1],after[1]);
      }
      const size=clause.match(/(?:우리\s*반|학급\s*(?:인원)?|(?:전체\s*)?학생\s*수|수업\s*인원)(?:은|는|이|가|:|：|\s)*\s*(\d{1,3}\s*명)/);
      if(size)add('classSize',size[1],size[0]);
      if(/^\s*\d{1,3}\s*명(?:입니다|이에요|이예요|이요|이야|이야요)?[.。]?\s*$/.test(clause)&&questions.some(q=>/학생.*몇\s*명|인원|학생\s*수/.test(q)))add('classSize',clause.match(/\d{1,3}\s*명/)[0],clause);
      const time=clause.match(/수업\s*시간(?:은|는|이|:|：|\s)*\s*(\d+\s*분)/);if(time)add('duration',time[1],time[0]);
      if(/(?:저는|나는|제가|제\s*수업|저의\s*수업|평소\s*(?:저는|수업))/.test(clause)&&/질문|설명|수업|가르|말투|기다|토론/.test(clause)&&!/중요|원칙|지키|우선/.test(clause))add('teachingStyle',clause,clause);
    }
  }
  return ['grade','classSize','duration','teachingStyle'].flatMap(field=>{
    const items=candidates.filter(c=>c.field===field),distinct=[...new Set(items.map(i=>i.value.replace(/\s/g,'')))];
    if(field==='teachingStyle')return items.slice(0,1); // Remaining style sentences are covered by semantic review.
    return distinct.length===1?[items.at(-1)]:[];
  });
}
