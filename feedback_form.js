const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function pointFeedback(checklist,id){return checklist.responses?.[id]||{text:'',transcript:'',noChanges:false};}
export function setPointFeedback(checklist,id,patch){
  checklist.responses||={};checklist.responses[id]={...pointFeedback(checklist,id),...patch};
  checklist.allClear=false;checklist.bulkNoChangeIds=[];
}
export function setAllFeedbackClear(checklist,checked){
  checklist.responses||={};
  if(checked){
    checklist.bulkNoChangeIds=[];
    for(const f of checklist.result?.findings||[]){
      const id=String(f.criterionId),entry=pointFeedback(checklist,id);
      if(!entry.text.trim()&&!entry.noChanges){checklist.responses[id]={...entry,noChanges:true};checklist.bulkNoChangeIds.push(id);}
    }
  }else for(const id of checklist.bulkNoChangeIds||[])checklist.responses[id]={...pointFeedback(checklist,id),noChanges:false};
  checklist.allClear=checked;if(!checked)checklist.bulkNoChangeIds=[];
}
export function collectTeacherFeedback(checklist,notes=''){
  const entries=(checklist.result?.findings||[]).flatMap(f=>{
    const entry=pointFeedback(checklist,String(f.criterionId));
    if(!entry.noChanges&&!entry.text.trim())return [];
    const title=`${f.criterion.category} · ${f.criterion.subcategory}`;
    return [{text:entry.noChanges?`${title}: 수정사항 없음 — 이 항목의 원본 내용을 유지해 주세요.`:`${title}: ${entry.text.trim()}`,noChanges:entry.noChanges}];
  });
  const extra=String(notes).trim();
  if(!entries.length&&checklist.allClear&&!extra)entries.push({text:'전 항목 추가확인필요내역 없음 — 원본 AI 융합수업 지도안의 내용을 유지해 주세요.',noChanges:true});
  return {text:[...entries.map(e=>e.text),extra?`추가 의견: ${extra}`:''].filter(Boolean).join('\n\n'),noChangesOnly:!extra&&entries.length>0&&entries.every(e=>e.noChanges)};
}
export function voiceButton(voice,target,disabled=false){
  const active=voice.target===target,busy=voice.phase&&voice.phase!=='idle';
  const recording=active&&voice.phase==='recording';
  const label=recording?'■ 음성 입력 종료':active&&voice.phase==='processing'?'음성 정리 중…':active&&voice.phase==='requesting'?'마이크 연결 중…':'🎙 음성 피드백';
  return `<button type="button" class="voice-button ${recording?'recording':''}" data-action="toggle-voice" data-voice-target="${esc(target)}" ${disabled||(busy&&!recording)?'disabled':''}>${label}</button>`;
}
export function voiceStatus(voice,target){return voice.target===target&&voice.status?`<p class="voice-status" role="status" aria-live="polite">${esc(voice.status)}</p>`:'';}
