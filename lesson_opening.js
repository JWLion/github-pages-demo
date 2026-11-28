const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=v=>`${Math.floor((v||0)/60)}:${String(Math.floor((v||0)%60)).padStart(2,'0')}`;
export function createLessonOpening({api,getPayload,onChange,onComplete,onPause}){
  const state={phase:'idle',script:'',completed:false,error:'',elapsed:0,duration:0};
  let audio=null,url='',controller=null,version=0,pending=false;
  function changed(){onChange();}
  function release(){if(audio){audio.onended=null;audio.onerror=null;audio.onloadedmetadata=null;audio.ontimeupdate=null;audio.pause();audio.removeAttribute('src');audio.load();audio=null;}if(url)URL.revokeObjectURL(url);url='';}
  function pause(){version++;controller?.abort();controller=null;pending=false;audio?.pause();if(!state.completed)state.phase=state.script?'paused':'idle';changed();}
  function reset(){pause();release();Object.assign(state,{phase:'idle',script:'',completed:false,error:'',elapsed:0,duration:0});changed();}
  async function resume(){
    if(state.completed||pending||state.phase==='playing')return;
    const current=++version;state.error='';
    try{
      if(!audio){
        pending=true;state.phase='preparing';controller=new AbortController();changed();
        if(!state.script){const result=await api('lesson-opening',getPayload(),controller.signal);if(current!==version)return;state.script=result.script;changed();}
        const result=await api('lesson-speech',{script:state.script},controller.signal);
        if(current!==version)return;
        if(!result.base64||!result.script)throw Error('수업 음성 응답을 읽지 못했습니다. 다시 시도해 주세요.');
        state.script=result.script;
        const bytes=Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0));
        url=URL.createObjectURL(new Blob([bytes],{type:result.mime||'audio/wav'}));
        audio=new Audio(url);audio.preload='auto';
        audio.onloadedmetadata=()=>{
          if(!audio||!Number.isFinite(audio.duration))return;
          // A modest pace adjustment keeps a naturally spoken lesson near 3 minutes.
          audio.playbackRate=Math.min(1.2,Math.max(.8,audio.duration/180));
          state.duration=audio.duration/audio.playbackRate;changed();
        };
        audio.ontimeupdate=()=>{if(audio){state.elapsed=audio.currentTime/audio.playbackRate;const meter=document.querySelector('#lesson-audio-progress');if(meter){meter.max=state.duration||180;meter.value=state.elapsed;}const clock=document.querySelector('#lesson-audio-time');if(clock)clock.textContent=`${time(state.elapsed)} / ${time(state.duration)}`;}};
        audio.onended=()=>{if(state.phase!=='playing')return;state.completed=true;state.phase='complete';state.elapsed=state.duration;changed();onComplete(state.script);};
        audio.onerror=()=>{state.error='수업 음성을 재생하지 못했습니다. 다시 준비해 주세요.';state.phase='error';release();changed();onPause();};
        pending=false;controller=null;state.phase='ready';changed();
      }
      state.phase='playing';changed();
      await audio.play();
      if(current!==version)audio?.pause();
    }catch(error){
      if(current!==version)return;
      pending=false;controller=null;state.phase='paused';
      state.error=error.name==='NotAllowedError'?'브라우저에서 자동 재생을 기다리고 있습니다. 수업 이어 듣기를 눌러 주세요.':error.message;
      changed();onPause();
    }
  }
  function markup(){
    const busy=state.phase==='preparing',playing=state.phase==='playing';
    const label=state.completed?'음성 수업 완료':busy?'대본과 음성 준비 중…':playing?'주교사가 수업 중입니다':'주교사 음성 수업 · 약 3분';
    return `<section class="lesson-opening"><div class="lesson-opening-head"><div><span class="stage-overline">먼저 듣는 가상 수업</span><h3>${label}</h3></div>${!state.completed?`<button class="secondary" type="button" data-action="toggle-play">${playing||busy?'■ 정지':state.script?'▶ 수업 이어 듣기':'▶ 수업 준비하기'}</button>`:''}</div><p class="field-help">선택한 지도안 구간을 선생님의 수업 방식으로 진행합니다. 음성이 끝나면 학생과 교과 교사의 반응이 이어집니다. 이 목소리는 OpenAI가 생성한 AI 음성입니다.</p><div class="lesson-audio-meter"><progress id="lesson-audio-progress" max="${state.duration||180}" value="${state.elapsed}"></progress><span id="lesson-audio-time">${time(state.elapsed)} / ${state.duration?time(state.duration):'약 3:00'}</span></div>${state.error?`<p class="lesson-error" role="alert">${esc(state.error)}</p>`:''}${state.script?`<details class="lesson-script" ${state.completed?'':'open'}><summary>주교사 수업 대본${state.completed?' 다시 보기':''}</summary><div>${esc(state.script)}</div></details>`:'<p role="status">대본을 준비하면 이곳에 글로도 보여드립니다.</p>'}</section>`;
  }
  return {state,resume,pause,reset,markup,dispose:reset};
}
