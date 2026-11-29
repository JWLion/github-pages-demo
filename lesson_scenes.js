const compact=v=>String(v||'').replace(/\s/g,'');
export function buildLessonScenes(plan,layout,points=[]){
  const source=compact(plan),scenes=[];
  for(const [i,session] of (layout?.flow||[]).entries())for(const [j,step] of (session.steps||[]).entries()){
    if(!step.content?.trim()||!source.includes(compact(step.content)))continue;
    scenes.push({id:`scene-${i}-${j}`,title:`${session.label||`${i+1}차시`} · ${step.stage||'수업 활동'}`,quote:step.content,tool:step.tool||'',questionToExplore:'이 장면에서 학생들이 이해한 점과 궁금한 점은 무엇일까요?'});
  }
  if(!scenes.length){
    const quotes=[...new Set(points.map(p=>p.quote).filter(q=>compact(q)&&source.includes(compact(q))))].sort((a,b)=>source.indexOf(compact(a))-source.indexOf(compact(b)));
    for(const [i,quote] of quotes.entries())scenes.push({id:`scene-${i}`,title:points.find(p=>p.quote===quote)?.title||`장면 ${i+1}`,quote});
  }
  if(!scenes.length&&plan.trim())scenes.push({id:'scene-0',title:'수업의 주요 내용',quote:plan.slice(0,1800)});
  return scenes;
}
export function findLessonScene(scenes,point){
  const quote=compact(point?.quote);if(!quote)return 0;
  let best=0,score=0;
  scenes.forEach((scene,i)=>{const text=compact(scene.quote);let n=(text.includes(quote)||quote.includes(text))?10000:0;for(let p=0;p<quote.length-5;p+=6)if(text.includes(quote.slice(p,p+6)))n++;if(n>score){score=n;best=i;}});
  return best;
}
