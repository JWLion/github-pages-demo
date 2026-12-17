// One recorder at a time. A recording remains bound to the card that started it.
export function createFeedbackVoice({api,append,onChange=()=>{},onError=()=>{},blobBase64,getStream=()=>navigator.mediaDevices.getUserMedia({audio:true}),Recorder=globalThis.MediaRecorder}){
  const state={phase:'idle',target:'',status:''};
  let recorder,stream,controller,version=0;
  const change=()=>onChange(state);
  const release=()=>{stream?.getTracks().forEach(t=>t.stop());stream=null;};
  async function start(target){
    if(state.phase!=='idle')return;
    if(!Recorder){onError('이 브라우저는 녹음을 지원하지 않습니다. Chrome 또는 Edge에서 다시 시도해 주세요.');return;}
    const turn=++version;state.target=target;state.phase='requesting';state.status='마이크를 연결하고 있습니다.';change();
    try{
      const acquired=await getStream();
      if(turn!==version){acquired.getTracks().forEach(t=>t.stop());return;}
      stream=acquired;
      const mimeType=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg'].find(t=>Recorder.isTypeSupported(t));
      const current=new Recorder(stream,mimeType?{mimeType}:undefined);recorder=current;
      let chunks=[];
      current.ondataavailable=e=>{if(turn===version&&e.data.size)chunks.push(e.data);};
      current.onstop=async()=>{
        if(turn!==version){chunks=[];return;}
        recorder=null;release();state.phase='processing';state.status='이 항목의 음성을 전사하고 의견을 정리하고 있습니다.';change();
        try{
          const audio=new Blob(chunks,{type:current.mimeType||'audio/webm'});chunks=[];
          if(!audio.size)throw Error('녹음된 음성이 없습니다. 다시 시도해 주세요.');
          if(audio.size>8*1024*1024)throw Error('녹음은 8MB 이하로 해 주세요.');
          controller=new AbortController();
          const result=await api('voice-feedback',{base64:await blobBase64(audio),mime:audio.type,existingFeedback:''},controller.signal);
          if(turn!==version)return;
          if(!result.organized?.trim())throw Error('정리된 음성 의견이 없습니다. 다시 말씀해 주세요.');
          // Append to the latest input, so text edited during transcription survives.
          append(target,result);state.status='이 항목에 음성 의견을 추가했습니다. 내용을 직접 수정할 수 있습니다.';
        }catch(error){if(turn===version){state.status=error.message;onError(error.message);}}
        finally{if(turn===version){controller=null;state.phase='idle';change();}}
      };
      current.onerror=()=>{if(turn!==version)return;stop(true);state.status='녹음을 완료하지 못했습니다. 다시 시도해 주세요.';change();onError(state.status);};
      current.start();state.phase='recording';state.status='녹음 중입니다. 말씀을 마치면 음성 입력 종료를 눌러 주세요.';change();
    }catch(error){
      if(turn!==version)return;
      release();recorder=null;state.phase='idle';state.status=error.name==='NotAllowedError'?'마이크 사용 권한을 허용해 주세요.':'녹음을 시작하지 못했습니다.';change();onError(state.status);
    }
  }
  function stop(discard=false){
    if(discard){version++;controller?.abort();controller=null;state.phase='idle';state.status='녹음을 취소했습니다.';release();}
    if(recorder&&recorder.state!=='inactive')recorder.stop();
    if(discard){recorder=null;change();}
  }
  return {state,start,stop,get busy(){return state.phase!=='idle';}};
}
