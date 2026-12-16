import {BEHAVIOR_KEYWORDS} from './persona_keywords.js';

const surnames=['김','이','박','최','정','강','윤','한'];
const givenNames=['수현','지민','서준','도윤','하린','민서','지우','유진','시우','예린','다온','수빈'];
export const personaName=(persona,index=0)=>persona?.traits?.name?.trim()||persona?.name||`가상 학생 ${index+1}`;
export function newPersona(existing=[]){
  const used=new Set(existing.map(personaName));
  const available=surnames.flatMap(s=>givenNames.map(n=>s+n)).filter(n=>!used.has(n));
  const name=available[Math.floor(Math.random()*available.length)]||`가상 학생 ${existing.length+1}`;
  return {id:crypto.randomUUID(),name,keywords:[],description:''};
}
export function defaultStudentPersonas(){
  const first=newPersona();
  return ensureChallengingPersona([first,newPersona([first])]);
}
export function ensurePersonaNames(personas=[]){
  const result=[];
  for(const persona of personas)result.push({...persona,name:persona.name||persona.traits?.name||newPersona([...personas.filter(p=>p.name||p.traits?.name),...result]).name});
  return result;
}
export function toggleBehaviorText(description,keyword,checked){
  const lines=String(description||'').split('\n');
  if(checked){if(!lines.some(line=>line.trim()===keyword))lines.push(keyword);}
  else return lines.filter(line=>line.trim()!==keyword).join('\n').trim();
  return lines.join('\n').trim();
}
export function descriptionWithBehaviors(persona){
  return (persona.keywords||[]).filter(k=>BEHAVIOR_KEYWORDS.includes(k)).reduce((text,k)=>toggleBehaviorText(text,k,true),persona.description||'');
}

export function hasChallengingPersona(personas=[]){
  return personas.some(persona=>(persona.keywords||[]).some(k=>BEHAVIOR_KEYWORDS.includes(k)));
}

// A deliberate virtual-classroom condition, not a claim about real students.
// Preserve identities and teacher input; add only the minimum simulation behavior.
export function ensureChallengingPersona(personas=[]){
  const result=personas.length?personas:[newPersona()];
  if(hasChallengingPersona(result))return result;
  return result.map((persona,index)=>index===result.length-1?{
    ...persona,
    keywords:[...(persona.keywords||[]),BEHAVIOR_KEYWORDS[0]],
    description:toggleBehaviorText(persona.description,BEHAVIOR_KEYWORDS[0],true)
  }:persona);
}
