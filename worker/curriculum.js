import corpus from './curriculum_data.js';
import {isElementaryGrade} from '../elementary_scope.js';

export const SUBJECTS = ['국어','도덕','사회','수학','과학','실과','영어','정보'];
export const selectedSubjects = context => [...new Set((Array.isArray(context?.specialistTeachers) ? context.specialistTeachers : []).filter(s => SUBJECTS.includes(s)))];
const documents = new Map(corpus.documents.map(doc => [doc.id,doc]));

export function retrieveCurriculum(subject, query, grade = '', count = 3) {
  if (!SUBJECTS.includes(subject)||(grade&&!isElementaryGrade(grade))) return [];
  const tokens = [...new Set((String(query).match(/[가-힣a-zA-Z]{2,}/g)||[]).map(t=>t.slice(0,2).toLowerCase()))].slice(0,120);
  const number=Number(String(grade).match(/[1-6]/)?.[0]);
  const level = number ? String(number<=2?2:number<=4?4:6) : '';
  const scores = new Map();
  for (const token of tokens) {
    const postings=corpus.index[token] || [];
    const weight=Math.log(1+corpus.chunks.length/(1+postings.length));
    for(const i of postings) if(corpus.chunks[i].subject===subject) scores.set(i,(scores.get(i)||0)+weight);
  }
  const ranked = [...scores].map(([i,score]) => {
    const chunk=corpus.chunks[i];
    score /= Math.sqrt(Math.max(300,chunk.text.length)/600);
    score *= chunk.codes.length ? 1.3 : .4;
    if (level && chunk.codes.length) score *= chunk.codes.some(code => code.startsWith('['+level)) ? 2 : .25;
    return {chunk,score};
  }).sort((a,b) => b.score-a.score);
  const result = [], pages = new Set();
  for (const {chunk,score} of ranked) {
    if (score <= 0 || result.length >= count) break;
    const key = `${chunk.document}:${chunk.page}`;
    if (pages.has(key)) continue;
    pages.add(key);
    const doc = documents.get(chunk.document);
    result.push({id:chunk.id, subject, file:doc.file, page:chunk.page, codes:chunk.codes, text:chunk.text, ocr:doc.ocr});
  }
  return result;
}

export function curriculumTeachers(context, plan) {
  return selectedSubjects(context).map(subject => ({id:`subject-${subject}`, name:`${subject} 교사`, subject,
    styleSummary:`${subject} 교육과정의 관점에서 교과융합 활동과 학생의 이해를 함께 검토합니다.`,
    sources:retrieveCurriculum(subject, `${context.subject || ''} ${plan.slice(0,4000)}`, context.grade)}));
}
