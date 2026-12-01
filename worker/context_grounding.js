// Only teacher-authored speech/text can authorize Step 2 autofill.
import {PERSONA_FIELDS} from '../persona_profile.js';
import {isElementaryGrade} from '../elementary_scope.js';
import {CONTEXT_OPTIONS,extractEnvironmentUpdates,supportedEnvironmentOption} from '../context_options.js';
import {spokenPersonaKeywords,knowledgeLevelFromText,PRIOR_KNOWLEDGE_LEVELS} from '../persona_keywords.js';
const compact = value => String(value || '').replace(/\s+/g,'');
const fields = ['grade','subject','duration','classSize','wifi','devices','resources','teachingStyle','teacherPriorities','studentContext'];
const explicitLevel=item=>item.field!=='priorKnowledge'||!PRIOR_KNOWLEDGE_LEVELS.includes(compact(item.value))||knowledgeLevelFromText(item.sourceQuote)===compact(item.value);
export function groundContextResult(result, message, teacherHistory, subjects, context={}) {
  const latest = compact(message);
  const evidence = [...teacherHistory.map(m=>compact(m.text)),latest].filter(Boolean);
  const supported = (item,sources) => typeof item?.sourceQuote==='string' && compact(item.sourceQuote).length>=2 && sources.some(text=>text.includes(compact(item.sourceQuote)));
  const updates = (result.updates||[]).filter(u=>fields.includes(u.field)&&supported(u,[latest])&&typeof u.value==='string'&&u.value.trim()).filter(u=>{
    const value=compact(u.value),quote=compact(u.sourceQuote);
    if(u.field==='studentContext'&&!/학급|학생들|아이들|전체|모든|우리반/.test(quote)){
      const names=(context.studentPersonas||[]).flatMap(p=>[p.name,p.traits?.name]).filter(Boolean).map(compact);
      if(names.some(name=>quote.includes(name))||/(?:가상)?학생[1-8]|[1-8]번학생/.test(quote))return false;
      const before=latest.slice(0,latest.indexOf(quote));
      const recent=before.slice(Math.max(before.lastIndexOf('학급'),before.lastIndexOf('학생들'),before.lastIndexOf('우리반'))+1);
      if(names.some(name=>recent.includes(name)))return false;
    }
    if(u.field==='grade'&&!isElementaryGrade(u.value))return false;
    if(CONTEXT_OPTIONS[u.field]) return supportedEnvironmentOption(u.field,u.value,message);
    // A valid citation alone must not permit an invented or contradictory value.
    return quote.includes(value);
  });
  for(const update of extractEnvironmentUpdates(message)) {
    const index=updates.findIndex(u=>u.field===update.field);if(index>=0)updates[index]=update;else updates.push(update);
  }
  const personas=result.studentPersonas||[];
  const studentPersonas=personas.length>0&&personas.length<=8&&personas.every(p=>supported(p,evidence)) ? personas.map(p=>({
    ...p,description:compact(p.sourceQuote).includes(compact(p.description))&&p.description?.trim()?p.description:p.sourceQuote,
    keywords:[...new Set([...(p.keywords||[]).filter(k=>compact(p.sourceQuote).includes(compact(k))),...spokenPersonaKeywords(p.sourceQuote)])],
    traits:Object.fromEntries((Array.isArray(p.traits)?p.traits:[]).filter(t=>PERSONA_FIELDS.includes(t.field)&&explicitLevel(t)&&(t.field!=='grade'||isElementaryGrade(t.value))&&supported(t,evidence)&&t.value?.trim()&&compact(t.sourceQuote).includes(compact(t.value))).map(t=>[t.field,t.value.slice(0,1200)]))
  })) : [];
  const specialistTeachers=(result.specialistTeachers||[]).filter(t=>supported(t,[latest])&&subjects.includes(t.subject)&&compact(t.sourceQuote).includes(t.subject)).map(t=>t.subject);
  const personaUpdates=(result.personaUpdates||[]).filter(u=>context.studentPersonas?.some(p=>p.id===u.personaId)&&PERSONA_FIELDS.includes(u.field)&&explicitLevel(u)&&(u.field!=='grade'||isElementaryGrade(u.value))&&supported(u,[latest])&&typeof u.value==='string'&&u.value.trim()&&compact(u.sourceQuote).includes(compact(u.value))).map(u=>({...u,value:u.value.slice(0,1200)}));
  return {updates,studentPersonas,specialistTeachers,personaUpdates};
}
