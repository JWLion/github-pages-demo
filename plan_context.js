// Only explicit source labels populate the four basic fields; no subject/grade inference.
const compact=v=>String(v||'').replace(/\s/g,'');
const aliases={grade:['학년','대상','대상 학년','학년 / 대상','학교급 / 학년','수업 대상'],subject:['교과','과목','교과 / 단원','과목 / 단원'],unit:['단원','단원명'],duration:['수업 시간','차시별 수업 시간','차시당 수업 시간','학습 시간','총 수업 시간','소요 시간'],classSize:['학생 수','대상 학생 수','학급 인원','수업 인원','학습자 수']};
const labels=new Map(Object.entries(aliases).flatMap(([key,names])=>names.map(name=>[compact(name),key])));
const plain=s=>s.replace(/^\s*#{1,6}\s*/,'').replace(/^\s*[-•]\s+/,'').replace(/\*\*/g,'').trim();
const labelKey=s=>labels.get(compact(plain(s).replace(/[:：]\s*$/,'')));
export function extractPlanBasics(text){
  const lines=String(text||'').split(/\r?\n/).map(plain).filter(Boolean),records=[];
  const add=(label,value,quote)=>{const field=labelKey(label);if(field&&value?.trim()&&!labelKey(value))records.push({field,value:plain(value),sourceQuote:quote});};
  for(let i=0;i<lines.length;i++){
    const line=lines[i],cells=line.split(/\||\t/).map(s=>s.trim()).filter(Boolean);
    if(cells.length>1){
      const next=lines.slice(i+1).find(row=>!/^[:|\s-]+$/.test(row));
      const nextCells=next?.split(/\||\t/).map(s=>s.trim()).filter(Boolean)||[];
      if(cells.filter(labelKey).length>=2&&nextCells.length===cells.length&&!nextCells.some(labelKey))cells.forEach((label,j)=>add(label,nextCells[j],line+'\n'+next));
      else for(let j=0;j<cells.length-1;j++)if(labelKey(cells[j]))add(cells[j],cells[j+1],line);
    }
    const entries=(cells.length>1?cells:[line]).flatMap(cell=>cell.split(/\s+(?=(?:학년|대상 학년|교과|과목|단원|수업 시간|학생 수)\s*[:：])/));
    for(const entry of entries){const match=entry.match(/^([^:：|]{1,24})\s*[:：]\s*(.+)$/);if(match)add(match[1],match[2],line);}
    if(labelKey(line)&&lines[i+1])add(line,lines[i+1],line+'\n'+lines[i+1]);
  }
  const candidates={grade:[],subject:[],unit:[],duration:[],classSize:[]};
  const push=(field,value,record)=>{if(value)candidates[field].push({value:value.trim(),sourceQuote:record.sourceQuote});};
  for(const r of records){
    if(/예시|예\s*[:：]|미정|추정|미기재|미지정|모름|불명|확인 필요|또는|혹은|□|☐/.test(r.value))continue;
    if(r.field==='grade'){
      if(/중학교|고등학교|중등|고등|유치|대학/.test(r.value))continue;
      const grades=r.value.match(/(?<!\d)(?:(?:초등학교|초등)\s*)?[1-6]\s*(?:[~·,～-]\s*[1-6]\s*)?학년/g)||[];
      // Separate class counts or alternative grade statements are ambiguous.
      if(grades.length===1&&!/[7-9]\s*학년/.test(r.value))push('grade',grades[0],r);
      else if(/^[1-6](\s*[~～-]\s*[1-6])?$/.test(r.value))push('grade',r.value+'학년',r);
      const counts=r.value.match(/\d+\s*명/g)||[];if(counts.length===1&&(grades.length===1||/학생/.test(r.value))&&!/모둠|그룹|중에서|참여 학생|교사/.test(r.value))push('classSize',counts[0],r);
    }else if(r.field==='classSize'){
      const counts=r.value.match(/\d+\s*명/g)||[];
      if(counts.length===1&&!/모둠|그룹|약|내외/.test(r.value))push('classSize',counts[0],r);
      else if(/^[1-9]\d{0,2}$/.test(r.value))push('classSize',r.value+'명',r);
    }else if(r.field==='duration'){
      if(/\d+\s*(?:[~～-]\s*\d+\s*)?(?:분|시간)/.test(r.value)&&r.value.length<70)push('duration',r.value,r);
    }else if(r.value.length<100)push(r.field,r.value,r);
  }
  const values={},evidence=[];
  const unique=field=>{const items=candidates[field],different=new Set(items.map(x=>compact(x.value)));return different.size===1?items[0]:null;};
  for(const field of ['grade','subject','duration','classSize']){
    let item=unique(field);
    if(field==='subject'&&item){const unit=unique('unit');if(unit&&!compact(item.value).includes(compact(unit.value)))item={value:item.value+' · '+unit.value,sourceQuote:item.sourceQuote+'\n'+unit.sourceQuote};}
    if(item){values[field]=item.value;evidence.push({field,...item});}
  }
  return {values,evidence};
}
