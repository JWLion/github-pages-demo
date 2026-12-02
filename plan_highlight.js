// Match only text actually present in a formatted cell. Source labels may have
// moved into separate table headers; whitespace may change during PDF extraction.
function compactWithMap(value){
  const text=String(value??''),map=[];let compact='';
  for(let i=0;i<text.length;i++)if(!/[\s\u200B\uFEFF]/.test(text[i])){compact+=text[i];map.push(i);}
  return {text,compact,map};
}
const label=/^(?:소속권역|소속학교|이름|수업명|학교급|학년|교과|과목|단원|주제|난이도|수업\s*(?:유형|방법|방식|시간|목표|내용)|학습\s*목표|활용(?:할)?\s*AI\s*디지털\s*도구|활용\s*도구|도구|준비물|활동|목표|학생\s*수|성취기준|인공지능\s*관련\s*내용|교과\s*\+\s*AI\s*융합|차시|도입|전개|마무리|정리|평가|상|중|하)\s*[:：]\s*/;
const sourceRange=(mapped,start,length)=>[mapped.map[start],mapped.map[start+length-1]+1];

export function formattedQuoteRange(value,quote){
  const cell=compactWithMap(value),raw=String(quote??'').trim();
  if(!cell.compact||!raw)return null;
  const targets=[raw,raw.replace(label,'')].map(s=>compactWithMap(s).compact).filter(Boolean);
  // Prefer the complete quote (or its value without a known table label).
  for(const target of targets){
    const index=cell.compact.indexOf(target);
    if(index>=0)return sourceRange(cell,index,target.length);
  }
  const target=targets.at(-1);
  // A quoted paragraph may be split into several cells. Highlight each exact
  // passage, not incidental short words such as 교사, 과학, or 도입.
  if(cell.compact.length>=8&&target.includes(cell.compact))return [0,cell.text.length];
  // A quote may start/end halfway through adjacent paragraphs or table cells.
  const max=Math.min(cell.compact.length,target.length);
  for(let n=max;n>=12;n--){
    if(cell.compact.endsWith(target.slice(0,n)))return sourceRange(cell,cell.compact.length-n,n);
    if(cell.compact.startsWith(target.slice(-n)))return sourceRange(cell,0,n);
  }
  return null;
}
