const text=value=>String(value??'').trim();
const normal=value=>text(value).replace(/[\s#*_`|:：\[\]()>•·-]/g,'');
const strings=value=>typeof value==='string'?[value]:Array.isArray(value)?value.flatMap(strings):value&&typeof value==='object'?Object.values(value).flatMap(strings):[];
const knownHeadings=new Set(['AIEDAPAI융합수업지도안','기본정보','수업정보','학습목표','수업목표','목표','평가계획','평가','차시별수업흐름','수업흐름','교수학습과정','정교화결과','수업내용','활용할AI디지털도구','단계','차시시간','성취기준','성취수준','상','중','하']);
export function remainingPlanLines(source,layout){
  const values=strings(layout).map(normal).filter(Boolean);
  const covered=value=>{const n=normal(value);return !n||knownHeadings.has(n)||values.some(v=>v.includes(n));};
  return text(source).split(/\r?\n/).map(line=>line.trim()).filter(line=>{
    if(!line||/^\s*[|\s:-]+\s*$/.test(line))return false;
    const content=line.replace(/^#{1,6}\s+/,'').replace(/^[-*•]\s+|^\d+[.)]\s+/,'');
    if(covered(content))return false;
    const pair=content.match(/^[^:：]{1,32}[:：]\s*(.+)$/);if(pair&&covered(pair[1]))return false;
    if(content.includes('|')&&content.split('|').every(covered))return false;
    return true;
  });
}

export function preservePlanContent(source,layout){
  const missing=remainingPlanLines(source,layout);
  if(!missing.length)return layout;
  return {...layout,notes:[...(layout.notes||[]),{heading:'수업 구성 보충',paragraphs:missing,items:[]}]};
}
