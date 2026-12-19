const compact=v=>String(v||'').replace(/\s/g,'');
export function storeSceneScript(scenes,sceneId,scripts,script){
  const index=scenes.findIndex(s=>s.id===sceneId);
  const invalidated=index>=0&&scripts[sceneId]!==script?scenes.slice(index+1).map(s=>s.id):[];
  const next={...scripts,[sceneId]:script};
  for(const id of invalidated)delete next[id];
  return {scripts:next,invalidated};
}
export function buildLessonScenes(plan,layout,points=[]){
  const source=compact(plan),scenes=[];
  for(const [i,session] of (layout?.flow||[]).entries())for(const [j,step] of (session.steps||[]).entries()){
    if(!step.content?.trim()||!source.includes(compact(step.content)))continue;
    scenes.push({id:`scene-${i}-${j}`,sessionId:`session-${i}`,sessionLabel:session.label||`${i+1}차시`,stage:step.stage||'수업 활동',title:`${session.label||`${i+1}차시`} · ${step.stage||'수업 활동'}`,quote:step.content,tool:step.tool||'',questionToExplore:'이 장면에서 학생들이 이해한 점과 궁금한 점은 무엇일까요?'});
  }
  if(!scenes.length){
    const quotes=[...new Set(points.map(p=>p.quote).filter(q=>compact(q)&&source.includes(compact(q))))].sort((a,b)=>source.indexOf(compact(a))-source.indexOf(compact(b)));
    for(const [i,quote] of quotes.entries())scenes.push({id:`scene-${i}`,title:points.find(p=>p.quote===quote)?.title||`장면 ${i+1}`,quote});
  }
  if(!scenes.length&&plan.trim())scenes.push({id:'scene-0',title:'수업의 주요 내용',quote:plan.slice(0,1800)});
  return scenes;
}
export function lessonSceneGroups(scenes){
  const groups=new Map();
  scenes.forEach((scene,index)=>{
    const id=scene.sessionId||'source';
    if(!groups.has(id))groups.set(id,{id,label:scene.sessionLabel||'원문 수업',scenes:[]});
    groups.get(id).scenes.push({...scene,index,stage:scene.stage||scene.title||'수업 활동'});
  });
  return [...groups.values()];
}
export function lessonSceneGoal(plan,layout,scene){
  const grounded=value=>typeof value==='string'&&compact(value)&&compact(plan).includes(compact(value));
  const session=layout?.flow?.find((_,i)=>scene?.sessionId===`session-${i}`);
  const specific=[session?.objective,...(session?.objectives||[]).map(o=>typeof o==='string'?o:o.text)].filter(grounded);
  if(specific.length)return {label:'차시 학습목표',text:[...new Set(specific)].join('\n')};
  const common=(layout?.objectives||[]).map(o=>o.text).filter(grounded);
  return {label:common.length?'지도안 공통 학습목표':'학습목표',text:common.length?[...new Set(common)].join('\n'):'원문에 학습목표가 별도로 제시되지 않았습니다.'};
}
export function findLessonScene(scenes,point){
  const quote=compact(point?.quote);if(!quote)return 0;
  let best=0,score=0;
  scenes.forEach((scene,i)=>{const text=compact(scene.quote);let n=(text.includes(quote)||quote.includes(text))?10000:0;for(let p=0;p<quote.length-5;p+=6)if(text.includes(quote.slice(p,p+6)))n++;if(n>score){score=n;best=i;}});
  return best;
}
