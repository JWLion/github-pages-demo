import {buildLessonScenes,lessonSceneGroups,lessonSceneGoal} from '../lesson_scenes.js';
const compact=value=>String(value||'').replace(/\s/g,'');
const sceneInfo=scene=>({id:scene.id,sessionId:scene.sessionId,session:scene.sessionLabel||'원문 수업',stage:scene.stage||'수업 활동',sourceQuote:scene.quote});

export function buildLessonProgression(plan,layout,point,scripts={}){
  const scenes=buildLessonScenes(plan,layout);
  let index=scenes.findIndex(s=>s.id===point?.id&&compact(s.quote)===compact(point?.quote));
  if(index<0)index=scenes.findIndex(s=>compact(s.quote)===compact(point?.quote));
  if(index<0){
    const quote=compact(point?.quote)&&compact(plan).includes(compact(point.quote))?point.quote:String(plan||'').slice(0,1800);
    return {current:{stage:point?.stage||'수업 활동',sourceQuote:quote},currentLesson:null,previousLesson:null,nextLesson:null,priorScripts:[],plannedPrerequisites:[]};
  }
  const current=scenes[index],groups=lessonSceneGroups(scenes),groupIndex=groups.findIndex(g=>g.scenes.some(s=>s.id===current.id));
  const groupInfo=group=>group?{label:group.label,goal:lessonSceneGoal(plan,layout,group.scenes[0]).text,steps:group.scenes.map(sceneInfo)}:null;
  // Earlier generated scenes are rehearsal context, never evidence of real student outcomes.
  // Future scenes and unknown ids cannot leak into the current lesson as prior events.
  const previous=scenes.slice(0,index),knownScripts=previous.filter(s=>typeof scripts?.[s.id]==='string'&&scripts[s.id].trim());
  const priorScripts=knownScripts.slice(-9).map(s=>({...sceneInfo(s),script:scripts[s.id].trim().slice(0,2400)}));
  const prerequisiteIds=new Set([...(groups[groupIndex-1]?.scenes||[]),...groups[groupIndex].scenes.filter(s=>s.index<index)].map(s=>s.id));
  return {current:sceneInfo(current),currentLesson:groupInfo(groups[groupIndex]),previousLesson:groupInfo(groups[groupIndex-1]),nextLesson:groupInfo(groups[groupIndex+1]),priorScripts,
    plannedPrerequisites:previous.filter(s=>prerequisiteIds.has(s.id)&&!scripts?.[s.id]).map(sceneInfo)};
}

export const LESSON_PROGRESS_INSTRUCTION=`
learningProgression은 전체 수업 안에서 현재 장면이 어디에 있는지 알려줍니다. 도입·전개·마무리는 서로 다른 수업이 아니라 한 차시의 연속 단계입니다.
currentLesson.goal과 steps를 보고 한 가지 핵심 주제·사례·질문을 도입에서 제기하고, 전개에서는 그 질문을 탐구·구체화하며, 마무리에서는 같은 질문의 답과 배움을 정리하도록 설계하세요. 현재 선택한 단계만 대본으로 쓰되 앞뒤 흐름을 연결하는 짧은 발문을 포함하세요. 전개·마무리를 새 수업의 인사나 새 주제로 다시 시작하지 마세요.
priorScripts가 있으면 이미 작성한 앞 장면의 구체적 사례·핵심 용어·열어 둔 질문을 이어받으세요. 단순히 '앞에서 배운 내용을 떠올려 봅시다'라고만 쓰지 말고 어떤 개념이나 질문을 어떻게 확장할지 표현하세요. 원문이나 현재 입력과 충돌하는 이전 대본의 오류는 이어받지 마세요.
2차시 이후에는 previousLesson의 핵심 개념·활동을 짧게 연결하고 이번 차시에서 무엇을 더 알아보는지 설명하세요. 이전 차시 전체를 반복하거나 다른 주제로 갑자기 전환하지 마세요. 원문이 주제를 전환하는 경우에는 원문이 제시한 공통 학습목표나 연결점만 사용하세요.
plannedPrerequisites는 원문에 계획되어 있으나 대본을 아직 만들지 않은 앞 단계입니다. 그 계획을 바탕으로 연결할 수 있지만 특정 실험 결과나 학생의 대답이 이미 나왔다고 꾸미지 마세요. priorScripts도 실제 수업 기록이 아닌 가상 교사 대본입니다. 학생의 행동·성취를 관찰한 사실로 간주하지 마세요. 미래 단계의 결과를 앞당기거나 새로운 준비물·차시·활동을 추가하지 마세요.
`;
export const LESSON_PROGRESS_REVIEW_INSTRUCTION=`
learningProgression과 대조해 현재 장면의 연결성도 검토하세요. 같은 차시의 도입 질문·사례가 전개에서 탐구되고 마무리에서 정리되는가? priorScripts의 핵심 용어·사례·미해결 질문과 충돌하거나 불필요하게 수업을 처음부터 시작하지 않는가? 다음 차시는 이전 차시의 배움을 구체적으로 이어받는가? 원문에 없는 연결을 억지로 만들거나 앞 장면의 학생 대답·성과를 지어내지는 않았는가? 관련 앞 단계가 있는 경우 구체적 연결 없이 독립된 새 수업처럼 시작하면 issues에 현재 대본의 문구와 이어받을 내용을 적어 수정하도록 하세요. 앞 단계 대본이 아직 없는 경우 원문의 계획에 근거한 연결은 허용합니다. 현재 선택한 단계만 생성하는 것이므로 다른 단계 전체를 대본에 넣으라고 요구하지 마세요.
`;
