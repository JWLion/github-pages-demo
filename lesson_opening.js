const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// The lesson is text only. Cancelling or changing scenes invalidates late results.
export function createLessonOpening({api,getPayload,onChange=()=>{},onComplete=()=>{},onPause=()=>{},requestTimeoutMs=90000,retryDelayMs=700}){
  const state={phase:'idle',script:'',completed:false,error:'',progressMessage:''};
  let controller=null,version=0,pending=false;
  function pause(){version++;controller?.abort();controller=null;pending=false;if(!state.completed)state.phase='idle';onChange();}
  function reset(){pause();Object.assign(state,{phase:'idle',script:'',completed:false,error:'',progressMessage:''});onChange();}
  function restore(script){reset();if(script){Object.assign(state,{phase:'complete',script,completed:true});onChange();}}
  async function request(payload,signal){
    const local=new AbortController();let timedOut=false;
    const abort=()=>local.abort();signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
    const timer=setTimeout(()=>{timedOut=true;local.abort();},requestTimeoutMs);
    try{return await api('lesson-opening',payload,local.signal);}
    catch(error){if(timedOut)throw Object.assign(Error('대본 준비 응답이 늦어지고 있습니다.'),{retryable:true});throw error;}
    finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
  }
  function delay(signal){return new Promise((resolve,reject)=>{
    const abort=()=>{clearTimeout(timer);reject(new DOMException('Stopped','AbortError'));};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},retryDelayMs);
    signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
  });}
  async function resume(){
    if(pending||state.completed)return;
    const current=++version;controller=new AbortController();const signal=controller.signal;
    pending=true;state.phase='preparing';state.error='';state.progressMessage='선택한 구간의 수업 대본을 만들고 있습니다…';onChange();
    try{
      let previousIssues=[];
      for(let attempt=0;attempt<3;attempt++){
        try{
          const result=await request({...getPayload(),previousIssues},signal);
          if(current!==version||signal.aborted)return;
          if(!result.script?.trim())throw Object.assign(Error('완성된 대본을 확인하지 못했습니다.'),{retryable:true});
          Object.assign(state,{script:result.script.trim(),phase:'complete',completed:true,progressMessage:''});
          pending=false;controller=null;onChange();onComplete(state.script);return;
        }catch(error){
          if(current!==version||signal.aborted)return;
          if(attempt===2||!(error.retryable||error instanceof TypeError))throw error;
          previousIssues=error.issues||[];state.progressMessage=`대본을 다시 준비하고 있습니다… (${attempt+2}/3)`;onChange();await delay(signal);
        }
      }
    }catch(error){
      if(current!==version)return;
      pending=false;controller=null;state.phase='error';state.error=error.message;onChange();onPause();
    }
  }
  function markup(){
    if(state.script)return `<div class="lesson-script-text">${esc(state.script)}</div>`;
    return `<div class="script-placeholder" role="status">${state.phase==='preparing'?'<span class="inline-spinner" aria-hidden="true"></span>':''}<p>${esc(state.error||state.progressMessage||'대본을 준비하면 이곳에 표시됩니다.')}</p>${state.phase!=='preparing'?'<button class="secondary" type="button" data-action="retry-script">대본 준비하기</button>':''}</div>`;
  }
  return {state,resume,pause,reset,restore,markup,dispose:reset};
}
