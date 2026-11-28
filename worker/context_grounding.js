// Only teacher-authored speech/text can authorize Step 2 autofill.
import {PERSONA_FIELDS} from '../persona_profile.js';
import {isElementaryGrade} from '../elementary_scope.js';
const compact = value => String(value || '').replace(/\s+/g,'');
const fields = ['grade','subject','duration','classSize','wifi','devices','resources','teachingStyle','teacherPriorities','studentContext'];
const options = {
  wifi: {
    '사용 가능':/(?:와이파이|인터넷|wifi).*(?:가능|잘돼|잘되|다돼|다되|다되고|연결돼|연결되)/i,
    '제한적':/(?:와이파이|인터넷|wifi).*(?:제한|불안정|가끔|느려|느리|끊)/i,
    '사용 어려움':/(?:와이파이|인터넷|wifi).*(?:불가|안돼|안되|없|어려)/i
  },
  devices: {
    '학생 개인 기기':/(?:개인|각자|1인1|일인일|한명당).*(?:기기|태블릿|컴퓨터|노트북|휴대폰|스마트폰)/,
    '모둠별 기기':/(?:모둠|조별|조마다).*(?:기기|태블릿|컴퓨터|노트북)/,
    '교사 기기만':/(?:교사|선생님|저|제|나).*(?:기기|태블릿|컴퓨터|노트북).*(?:만|한대)/,
    '기기 없음':/(?:기기|태블릿|컴퓨터|노트북).*(?:없|못쓰|못써|사용안)/
  }
};
export function groundContextResult(result, message, teacherHistory, subjects, context={}) {
  const latest = compact(message);
  const evidence = [...teacherHistory.map(m=>compact(m.text)),latest].filter(Boolean);
  const supported = (item,sources) => typeof item?.sourceQuote==='string' && compact(item.sourceQuote).length>=2 && sources.some(text=>text.includes(compact(item.sourceQuote)));
  const updates = (result.updates||[]).filter(u=>fields.includes(u.field)&&supported(u,[latest])&&typeof u.value==='string'&&u.value.trim()).filter(u=>{
    const value=compact(u.value),quote=compact(u.sourceQuote);
    if(u.field==='grade'&&!isElementaryGrade(u.value))return false;
    if(options[u.field]) {
      if(!Object.hasOwn(options[u.field],u.value))return false;
      if(quote===value)return true;
      if((u.value==='사용 가능'||(u.field==='devices'&&u.value!=='기기 없음'))&&/안돼|안되|않|없|불가|못/.test(quote))return false;
      const matches=Object.entries(options[u.field]).filter(([,pattern])=>pattern.test(quote));
      return matches.length===1 && matches[0][0]===u.value;
    }
    // A valid citation alone must not permit an invented or contradictory value.
    return quote.includes(value);
  });
  const personas=result.studentPersonas||[];
  const studentPersonas=personas.length>0&&personas.length<=8&&personas.every(p=>supported(p,evidence)) ? personas.map(p=>({
    ...p,description:compact(p.sourceQuote).includes(compact(p.description))&&p.description?.trim()?p.description:p.sourceQuote,
    keywords:(p.keywords||[]).filter(k=>compact(p.sourceQuote).includes(compact(k))),
    traits:Object.fromEntries((Array.isArray(p.traits)?p.traits:[]).filter(t=>PERSONA_FIELDS.includes(t.field)&&(t.field!=='grade'||isElementaryGrade(t.value))&&supported(t,evidence)&&t.value?.trim()&&compact(t.sourceQuote).includes(compact(t.value))).map(t=>[t.field,t.value.slice(0,1200)]))
  })) : [];
  const specialistTeachers=(result.specialistTeachers||[]).filter(t=>supported(t,[latest])&&subjects.includes(t.subject)&&compact(t.sourceQuote).includes(t.subject)).map(t=>t.subject);
  const personaUpdates=(result.personaUpdates||[]).filter(u=>context.studentPersonas?.some(p=>p.id===u.personaId)&&PERSONA_FIELDS.includes(u.field)&&(u.field!=='grade'||isElementaryGrade(u.value))&&supported(u,[latest])&&typeof u.value==='string'&&u.value.trim()&&compact(u.sourceQuote).includes(compact(u.value))).map(u=>({...u,value:u.value.slice(0,1200)}));
  return {updates,studentPersonas,specialistTeachers,personaUpdates};
}
