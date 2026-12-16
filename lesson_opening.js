import {splitLessonScript,LESSON_VOICE_RATE} from './lesson_audio.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=v=>`${Math.floor((v||0)/60)}:${String(Math.floor((v||0)%60)).padStart(2,'0')}`;
export function createLessonOpening({api,getPayload,onChange,onComplete,onPause,onReady=()=>{},onError=()=>{},requestTimeoutMs=90000,retryDelayMs=700}){
  const state={phase:'idle',script:'',completed:false,error:'',elapsed:0,duration:0,readyParts:0,totalParts:0,notice:'',progressMessage:'',skipped:false,validationNote:''};
  let parts=[],currentPart=0,controller=null,version=0,pending=false,notified=false;
  const changed=()=>onChange();
  function releasePart(part){
    const audio=part.audio;
    if(audio){audio.onended=null;audio.onerror=null;audio.onloadedmetadata=null;audio.ontimeupdate=null;audio.pause();audio.removeAttribute('src');audio.load();}
    if(part.url)URL.revokeObjectURL(part.url);
    part.audio=null;part.url='';part.ready=false;part.seconds=0;
  }
  function updateTotals(){state.readyParts=parts.filter(p=>p.ready).length;state.totalParts=parts.length;state.duration=parts.reduce((n,p)=>n+(p.seconds||0)/LESSON_VOICE_RATE,0);}
  function pause(){version++;controller?.abort();controller=null;pending=false;parts.forEach(p=>p.audio?.pause());if(!state.completed)state.phase=state.script?'paused':'idle';changed();}
  function reset(){pause();parts.forEach(releasePart);parts=[];currentPart=0;notified=false;Object.assign(state,{phase:'idle',script:'',completed:false,error:'',elapsed:0,duration:0,readyParts:0,totalParts:0,notice:'',progressMessage:'',skipped:false,validationNote:''});changed();}
  async function request(route,payload,signal){
    const local=new AbortController();let timedOut=false;
    const abort=()=>local.abort();
    signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
    const timer=setTimeout(()=>{timedOut=true;local.abort();},requestTimeoutMs);
    try{return await api(route,payload,local.signal);}
    catch(error){if(timedOut)throw Object.assign(Error('음성 준비 응답이 늦어지고 있습니다.'),{retryable:true});throw error;}
    finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
  }
  function delay(signal){return new Promise((resolve,reject)=>{
    const abort=()=>{clearTimeout(timer);reject(new DOMException('Stopped','AbortError'));};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},retryDelayMs);
    signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
  });}
  async function requestPart(part,index,signal){
    for(let attempt=0;attempt<2;attempt++){
      try{return await request('lesson-speech',{script:part.input},signal);}
      catch(error){
        if(signal.aborted)throw error;
        if(attempt===1||!(error.retryable||error instanceof TypeError))throw Error(`${index+1}번째 음성 구간을 준비하지 못했습니다. ${error.message}`);
        state.progressMessage=`${index+1}번째 음성 구간을 다시 준비하고 있습니다…`;changed();await delay(signal);
      }
    }
  }
  function makeAudio(part,index,result,signal){
    return new Promise((resolve,reject)=>{
      if(!result.base64||!result.script?.trim())return reject(Error('음성 응답을 읽지 못했습니다. 다시 준비해 주세요.'));
      const bytes=Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0));
      part.url=URL.createObjectURL(new Blob([bytes],{type:result.mime||'audio/mpeg'}));
      const audio=new Audio(part.url);part.audio=audio;part.spoken=result.script.trim();audio.preload='auto';audio.playbackRate=LESSON_VOICE_RATE;audio.preservesPitch=true;
      let settled=false;
      const cleanup=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);};
      const fail=message=>{if(settled)return;settled=true;cleanup();releasePart(part);reject(Error(message));};
      const abort=()=>fail('음성 준비가 정지되었습니다.');
      const timer=setTimeout(()=>fail('음성 파일을 읽는 데 시간이 걸립니다. 다시 준비해 주세요.'),15000);
      signal.addEventListener('abort',abort,{once:true});
      audio.onloadedmetadata=()=>{
        if(settled||!Number.isFinite(audio.duration)||audio.duration<=0)return;
        settled=true;cleanup();part.seconds=audio.duration;part.ready=true;updateTotals();resolve();
      };
      audio.onerror=()=>{
        if(!settled){fail('준비된 음성 파일을 재생할 수 없습니다. 이 구간만 다시 준비해 주세요.');return;}
        if(part.audio!==audio)return;
        pause();
        releasePart(part);updateTotals();state.notice='';state.error='음성 재생에 문제가 생겼습니다. 다시 준비를 누르면 필요한 구간만 준비합니다.';state.phase='paused';changed();onPause();onError(state.error);
      };
      audio.ontimeupdate=()=>{
        if(index!==currentPart||part.audio!==audio)return;
        state.elapsed=parts.slice(0,index).reduce((n,p)=>n+(p.seconds||0)/LESSON_VOICE_RATE,0)+audio.currentTime/LESSON_VOICE_RATE;
        const meter=document.querySelector('#lesson-audio-progress');if(meter){meter.max=state.duration||180;meter.value=state.elapsed;}
        const clock=document.querySelector('#lesson-audio-time');if(clock)clock.textContent=`${time(state.elapsed)} / ${time(state.duration)}`;
      };
      audio.onended=()=>{
        if(state.phase!=='playing'||index!==currentPart||part.audio!==audio)return;
        if(index+1<parts.length){currentPart++;void playCurrent(version);}
        else{state.completed=true;state.phase='complete';state.elapsed=state.duration;changed();onComplete(state.script);}
      };
      if(signal.aborted)abort();else if(Number.isFinite(audio.duration))audio.onloadedmetadata();
    });
  }
  async function playCurrent(current){
    if(current!==version)return;
    const audio=parts[currentPart]?.audio;if(!audio)return;
    state.phase='playing';changed();
    try{await audio.play();if(current!==version)audio.pause();}
    catch(error){
      if(current!==version)return;
      state.phase='paused';state.error=error.name==='NotAllowedError'?'음성 수업은 준비됐습니다. 수업 이어 듣기를 눌러 재생해 주세요.':error.message;
      changed();onPause();onError(state.error);
    }
  }
  async function resume(){
    if(state.completed||pending||state.phase==='playing')return;
    const current=++version;state.error='';
    try{
      if(!parts.length||parts.some(p=>!p.ready)){
        pending=true;state.phase='preparing';controller=new AbortController();const signal=controller.signal;
        state.progressMessage=state.script?'음성을 준비하고 있습니다…':'주교사의 수업 대본을 만들고 있습니다…';changed();
        if(!state.script){
          let previousIssues=[];
          for(let attempt=0;attempt<3;attempt++){
            try{
              const result=await request('lesson-opening',{...getPayload(),previousIssues},signal);if(current!==version||signal.aborted)return;
              if(!result.script?.trim())throw Object.assign(Error('완성된 대본을 확인하고 있습니다.'),{retryable:true});
              state.script=result.script.trim();state.validationNote=result.validationNote||'';changed();break;
            }catch(error){
              if(current!==version||signal.aborted)return;
              if(attempt===2||!(error.retryable||error instanceof TypeError))throw error;
              previousIssues=error.issues||[];
              state.progressMessage=`대본을 아직 확인하지 못해 다시 생성하고 있습니다… (${attempt+2}/3)`;changed();await delay(signal);
            }
          }
        }
        if(!parts.length)parts=splitLessonScript(state.script).map(input=>({input,audio:null,url:'',ready:false,seconds:0,spoken:''}));
        updateTotals();state.progressMessage='수업 음성을 준비하고 있습니다…';changed();
        let next=0;
        async function prepareNext(){
          while(next<parts.length){
            const index=next++,part=parts[index];if(part.ready)continue;
            const result=await requestPart(part,index,signal);if(current!==version||signal.aborted)return;
            await makeAudio(part,index,result,signal);if(current!==version)return;
            state.progressMessage='수업 음성을 준비하고 있습니다…';changed();
          }
        }
        // Two short requests at a time; completed parts remain in memory on retry.
        await Promise.all(Array.from({length:Math.min(2,parts.length)},prepareNext));
        if(current!==version||signal.aborted)return;
        state.script=parts.map(p=>p.spoken).join('\n\n');pending=false;controller=null;state.phase='ready';
        state.notice='음성 수업이 모두 준비됐습니다.';changed();if(!notified){notified=true;onReady(state.script);}
      }
      await playCurrent(current);
    }catch(error){
      if(current!==version)return;
      controller?.abort();pending=false;controller=null;state.phase='paused';state.error=error.message;
      state.notice='';changed();onPause();onError(state.error);
    }
  }
  function skip(){
    if(!state.script||state.completed)return false;
    pause();state.skipped=true;state.completed=true;state.phase='complete';state.notice='대본으로 수업을 확인했습니다. 학생 반응을 이어서 보여드립니다.';state.error='';changed();onComplete(state.script);return true;
  }
  function markup(){
    const busy=state.phase==='preparing',playing=state.phase==='playing',allReady=parts.length>0&&parts.every(p=>p.ready);
    const label=state.completed?(state.skipped?'대본으로 수업 확인':'음성 수업 완료'):busy?'음성 수업을 준비하고 있어요':playing?'주교사가 수업 중입니다':'주교사 음성 수업';
    return `<section class="lesson-opening"><div class="lesson-opening-head"><div><span class="stage-overline">먼저 듣는 가상 수업</span><h3>${label}</h3></div><div class="lesson-opening-actions">${!state.completed?`<button class="secondary" type="button" data-action="toggle-play">${playing||busy?'■ 정지':allReady?'▶ 수업 이어 듣기':state.script?'▶ 음성 다시 준비':'▶ 수업 준비하기'}</button>`:''}<button type="button" class="secondary skip-feedback" data-action="skip-lesson" ${!state.script||state.completed?'disabled':''}>바로 학생 피드백보기</button></div></div><small class="lesson-voice-disclosure">AI 생성 음성 · 1.15배속</small><p class="field-help">선택한 지도안 구간을 선생님의 수업방식으로 예를 들어 진행합니다. 혹시 수업을 스킵하고 대본으로만 보고싶으시면 "바로 학생 피드백보기" 버튼을 눌러주세요.</p>${busy?`<p class="lesson-preparing" role="status">${esc(state.progressMessage)}${state.totalParts?`<span>${state.readyParts} / ${state.totalParts} 구간 준비 완료</span>`:''}</p>`:''}${state.notice?`<p class="lesson-ready" role="status">✓ ${esc(state.notice)}</p>`:''}${!state.skipped?`<div class="lesson-audio-meter"><progress id="lesson-audio-progress" max="${state.duration||180}" value="${state.elapsed}"></progress><span id="lesson-audio-time">${time(state.elapsed)} / ${allReady||state.completed?time(state.duration):'준비 중'}</span></div>`:''}${state.error?`<p class="lesson-error" role="alert">${esc(state.error)}<br>준비된 구간은 유지됩니다. 버튼을 눌러 이어서 준비할 수 있습니다.</p>`:''}${state.validationNote?`<p class="field-help">${esc(state.validationNote)}</p>`:''}${state.script?`<details class="lesson-script" ${state.completed?'':'open'}><summary>주교사 수업 대본${state.completed?' 다시 보기':''}</summary><div>${esc(state.script)}</div></details>`:'<p>대본을 준비하면 이곳에 글로도 보여드립니다.</p>'}</section>`;
  }
  return {state,resume,pause,reset,skip,markup,dispose:reset};
}
