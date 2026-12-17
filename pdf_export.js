import {fallbackLessonTemplate} from './lesson_template.js';
import {finalReviewNotes} from './final_review.js';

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
const cell=(value,header=false)=>({text:text(value)||' ',...(header?{bold:true,fillColor:'#E7EEF7',color:'#23445E'}:{})});
const spanning=(value,span,header=false)=>[{...cell(value,header),colSpan:span},...Array.from({length:span-1},()=>({}))];
const tableLayout={hLineWidth:()=>.5,vLineWidth:()=>.5,hLineColor:()=>'#B9C9DC',vLineColor:()=>'#B9C9DC',paddingLeft:()=>7,paddingRight:()=>7,paddingTop:()=>7,paddingBottom:()=>7};
const table=(widths,body,headerRows=0)=>({table:{widths,body,headerRows,dontBreakRows:false},layout:tableLayout,margin:[0,0,0,10]});
const section=title=>({text:title,bold:true,color:'#214D6C',fontSize:12,margin:[0,16,0,8],headlineLevel:1});

export function buildFinalPdf(final){
  if(!text(final?.revisedPlan)&&!text(final?.corePlan))throw Error('최종 수정본을 먼저 만들어 주세요.');
  const source=final.corePlan||final.revisedPlan;
  const layout=final.formatted?.identity?final.formatted:fallbackLessonTemplate(source,final.title||'');
  const i=layout.identity||{},title=text(final.title||i.lessonTitle||layout.title)||'AI 융합수업 지도안';
  const content=[{text:'수업연구실 · 최종 수정본',color:'#597C6A',fontSize:10,margin:[0,0,0,8]},
    {text:title,bold:true,fontSize:20,color:'#193D30',margin:[0,0,0,18]},
    table(['*'],[[cell('AIEDAP AI 융합수업 지도안',true)]])];
  const row=(a,b,c,d,e,f)=>[cell(a,true),cell(b),cell(c,true),cell(d),cell(e,true),cell(f)];
  const basic=[row('소속권역',i.region,'소속학교',i.school,'이름',i.author),[cell('수업명',true),...spanning(i.lessonTitle||title,5)],
    row('학교급',i.schoolLevel,'교과',i.subject,'단원',i.unit),[cell('주제',true),...spanning(i.topic,3),cell('난이도',true),cell(i.difficulty)],
    [cell('수업 유형',true),...spanning(i.lessonType,2),cell('수업 방식',true),...spanning(i.method,2)],
    [cell('활용할 AI\n디지털 도구',true),...spanning(i.tools,5)]];
  for(const goal of layout.objectives||[])basic.push([cell('수업 목표',true),...spanning(goal.label,2,true),...spanning(goal.text,3)]);
  basic.push([cell('차시',true),...spanning(i.sessions,2),cell('수업 시간',true),...spanning(i.duration,2)]);
  content.push(table([50,'*',50,'*',50,'*'],basic));
  if(layout.evaluation?.length){content.push(section('평가 계획'),table(['*','*','*','*'],[
    ['성취기준','상','중','하'].map(t=>cell(t,true)),...layout.evaluation.map(e=>[e.criterion,e.high,e.middle,e.low].map(v=>cell(v)))],1));}
  if(layout.flow?.length){content.push(section('차시별 수업 흐름'));for(const group of layout.flow){
    const label=[group.label,group.duration].filter(Boolean).join(' · ');
    const rows=(group.steps||[]).map(s=>[cell(label),cell(s.stage),cell(s.content),cell(s.tool)]);
    if(rows.length)content.push(table([56,44,'*',72],[['차시 · 시간','단계','수업 내용','활용 도구'].map(t=>cell(t,true)),...rows],1));
  }}
  if(layout.notes?.length){content.push(section('정교화 결과'));for(const note of layout.notes){
    if(note.heading)content.push({text:note.heading,bold:true,margin:[0,7,0,5]});
    for(const p of note.paragraphs||[])content.push({text:text(p),margin:[0,0,0,7]});
    if(note.items?.length)content.push({ul:note.items.map(text),margin:[0,0,0,10]});
  }}
  // Grounded layout can be incomplete. Keep any source text not represented in its cells.
  const remaining=remainingPlanLines(source,layout);
  if(remaining.length)content.push(section('AI 융합수업 지도안 추가 내용'),...remaining.map(line=>({text:line.replace(/^#{1,6}\s+/,''),margin:[0,0,0,7]})));
  if(final.sessionExamples?.length)content.push(section('차시별 소개 사례'),table([60,'*','*'],[
    ['차시','구체적인 사례','수업에서 활용'].map(t=>cell(t,true)),...final.sessionExamples.map(e=>[e.session,e.example,e.teachingUse].map(v=>cell(v)))],1));
  if(final.studentOpinions?.length){content.push(section('학생들의 예상 의견'));for(const student of final.studentOpinions){
    content.push({text:student.name,bold:true,color:'#275E46',margin:[0,8,0,5]});
    if(student.bullets?.length)content.push({ul:student.bullets.map(text),margin:[0,0,0,10]});
  }}
  const reviewNotes=finalReviewNotes(final);
  if(reviewNotes.length)content.push(section('사용 전에 선생님이 확인해 주세요'),{text:'다음은 AI가 확인을 마치지 못한 부분입니다. 각 내용과 확인 방법을 살펴봐 주세요.',margin:[0,0,0,7]},...reviewNotes.map(n=>({text:[{text:n.title+'\n',bold:true},n.detail+'\n'+n.action],margin:[0,0,0,10]})));
  if(final.caseReferences?.length){content.push(section('수정에 참고한 초등 우수 수업사례'));for(const r of final.caseReferences){
    content.push({text:r.title||r.file,bold:true,margin:[0,10,0,4]},
      {text:[r.file,r.location].filter(Boolean).join(' · '),color:'#52677A',fontSize:8.5,margin:[0,0,0,5]},
      {text:text(r.sourceQuote),margin:[9,0,0,6]});
    if(r.application)content.push({text:'적용 내용: '+r.application,margin:[0,0,0,10]});
  }}
  return {pageSize:'A4',pageMargins:[36,36,36,40],defaultStyle:{font:'NanumGothic',fontSize:9.5,lineHeight:1.3,color:'#203747'},
    info:{title,subject:'교사 피드백을 반영한 최종 AI 융합수업 지도안',creator:'수업연구실'},content,
    footer:(page,total)=>({text:`${page} / ${total}`,alignment:'center',fontSize:8,color:'#738073',margin:[0,13,0,0]}),
    pageBreakBefore:(node,following)=>node.headlineLevel===1&&!following.length};
}

let assetsPromise;
const assetUrl=name=>new URL('./vendor/pdf/'+name,import.meta.url).href;
function loadLibrary(){return new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=assetUrl('pdfmake.min.js');script.async=true;
  const timer=setTimeout(()=>{script.remove();reject(Error('PDF 도구를 불러오는 데 시간이 걸립니다. 다시 시도해 주세요.'));},30000);
  script.onload=()=>{clearTimeout(timer);resolve(window.pdfMake);};script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('PDF 도구를 불러오지 못했습니다. 페이지를 새로고침해 주세요.'));};document.head.append(script);
});}
async function loadFont(name){
  const response=await fetch(assetUrl(name),{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('PDF 한글 글꼴을 불러오지 못했습니다. 다시 시도해 주세요.');
  const bytes=new Uint8Array(await response.arrayBuffer());let binary='';
  for(let n=0;n<bytes.length;n+=32768)binary+=String.fromCharCode(...bytes.subarray(n,n+32768));
  return btoa(binary);
}
async function pdfAssets(){
  if(!assetsPromise)assetsPromise=Promise.all([loadLibrary(),loadFont('NanumGothic-Regular.ttf'),loadFont('NanumGothic-Bold.ttf')]).then(([pdfMake,regular,bold])=>({pdfMake,vfs:{'regular.ttf':regular,'bold.ttf':bold}})).catch(error=>{assetsPromise=null;throw error;});
  return assetsPromise;
}
export async function createFinalPdfBlob(final){
  const definition=buildFinalPdf(final),{pdfMake,vfs}=await pdfAssets();
  const fonts={NanumGothic:{normal:'regular.ttf',bold:'bold.ttf',italics:'regular.ttf',bolditalics:'bold.ttf'}};
  // Fonts are preloaded locally: the synchronous stream API surfaces layout errors to the caller.
  return new Promise((resolve,reject)=>{try{
    const stream=pdfMake.createPdf(definition,undefined,fonts,vfs).getStream(),chunks=[];
    stream.on('data',chunk=>chunks.push(chunk));stream.once('error',reject);stream.once('end',()=>resolve(new Blob(chunks,{type:'application/pdf'})));stream.end();
  }catch(error){reject(error);}});
}
export function finalPdfFilename(filename){return (text(filename).replace(/\.[^.]+$/,'').replace(/[<>:"/\\|?*\u0000-\u001F]/g,'_').slice(0,120)||'AI 융합수업 지도안')+'_수정본.pdf';}
export async function downloadFinalPdf(final,filename){
  const blob=await createFinalPdfBlob(final),url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=finalPdfFilename(filename);document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
