import {scopedContextResult} from './context_sections.js';
import {mergeContextPatch,CONTEXT_FIELDS} from './context_assistant.js';
import {PERSONA_CRITERIA} from './persona_profile.js';

export function createContextAssistant({api,getContext,setContext,render,toast,blobBase64}) {
  const state = {activeSection:'basic',open:false,busy:false,recording:false,reviewed:false,verified:false,used:false,messages:[],questions:[],changes:[],draft:'',transcript:'',focusPersonaId:'',questionRounds:0};
  const threads=new Map();
  const threadKeys=['messages','questions','changes','draft','transcript','focusPersonaId','verified'];
  function selectSection(section,open=false){
    if(state.busy||state.recording)return;
    if(state.activeSection!==section){threads.set(state.activeSection,Object.fromEntries(threadKeys.map(k=>[k,state[k]])));
      Object.assign(state,{messages:[],questions:[],changes:[],draft:'',transcript:'',focusPersonaId:'',verified:false},threads.get(section)||{});}
    state.activeSection=section;state.open=open;render();
  }
  let recorder = null, stream = null, timer = null, discard = false;
  async function analyze(message, alreadyBusy=false) {
    if (state.busy && !alreadyBusy) return;
    const history = state.messages.slice(-24);
    if (message) state.messages.push({role:'user',text:message});
    state.busy=true; state.verified=false; state.open=true; state.draft=''; render();
    try {
      const result = scopedContextResult(await api('context-assist',{section:state.activeSection,context:getContext(),history,message,focusPersonaId:state.focusPersonaId,questionRounds:state.questionRounds,currentQuestions:state.questions}),state.activeSection);
      setContext(mergeContextPatch(getContext(),result));
      state.verified=result.verification?.checked===true;
      state.questions=state.questionRounds>=3?[]:result.questions||[];
      if(state.questions.length)state.questionRounds=Math.min(3,state.questionRounds+1);
      state.messages.push({role:'assistant',text:result.reply,questions:state.questions});
      state.changes=result.updates||[];
      if (result.studentPersonas?.length) state.changes.push({field:'학생 페르소나',value:`${result.studentPersonas.length}명 구성`,sourceQuote:result.studentPersonas.map(p=>p.sourceQuote).join(' / ')});
      if (result.specialistTeachers?.length) state.changes.push({field:'추가 교사',value:result.specialistTeachers.join(', '),sourceQuote:'교사의 명시적 추가 요청'});
      for(const u of result.personaUpdates||[]){const index=getContext().studentPersonas.findIndex(p=>p.id===u.personaId)+1;state.changes.push({field:`가상 학생 ${index} · ${PERSONA_CRITERIA.find(c=>c.id===u.field)?.label||u.field}`,value:u.value,sourceQuote:u.sourceQuote});}
      if (state.changes.length) {state.used=true; state.reviewed=false;}
    } catch(error) {
      // The displayed questions predate this answer and may now be answered.
      // Keep them in history for a retry, but do not present them as new requests.
      state.questions=[];
      state.messages.push({role:'assistant',text:`처리하지 못했습니다: ${error.message} 같은 답변을 다시 보내거나 입력란을 직접 수정해 주세요.`});
      state.draft=message; toast(error.message);
    } finally {state.busy=false; render();}
  }
  async function audio(file) {
    if (!file || state.busy) return;
    if (!file.size || file.size>8*1024*1024) return toast('0~8MB 범위의 녹음 파일을 선택해 주세요.');
    const ext = file.name?.split('.').at(-1)?.toLowerCase();
    const mime = ({mp3:'audio/mpeg',mpeg:'audio/mpeg',mpga:'audio/mpeg',m4a:'audio/mp4',mp4:'audio/mp4',wav:'audio/wav',webm:'audio/webm',ogg:'audio/ogg',flac:'audio/flac'})[ext] || file.type;
    state.busy=true;state.open=true;render();
    try {
      const result=await api('context-transcribe',{base64:await blobBase64(file),mime});
      file=null;
      state.transcript=result.transcript;
      await analyze(result.transcript,true);
    } catch(error) {toast(error.message); state.busy=false;render();}
    finally {file=null;}
  }
  function stop(cancel=false) {
    discard=cancel; clearTimeout(timer);
    if(recorder?.state==='recording') recorder.stop();
    stream?.getTracks().forEach(t=>t.stop());stream=null;recorder=null;state.recording=false;
  }
  async function record() {
    if(state.recording) {stop();return;}
    if(state.busy) return;
    if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('마이크를 지원하는 Chrome 또는 Edge를 사용하거나 입력란에 직접 적어 주세요.');
    state.busy=true;render();
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      const mimeType=['audio/webm','audio/mp4','audio/ogg'].find(t=>MediaRecorder.isTypeSupported(t));
      const current=new MediaRecorder(stream,mimeType?{mimeType}:undefined);
      recorder=current;discard=false;let chunks=[],size=0;
      current.ondataavailable=e=>{if(e.data.size){chunks.push(e.data);size+=e.data.size;if(size>8*1024*1024) stop();}};
      current.onstop=()=>{const blob=new Blob(chunks,{type:current.mimeType||'audio/webm'});chunks=[];state.recording=false;state.busy=false;if(discard){render();return;}void audio(blob);};
      current.onerror=()=>{stop(true);toast('녹음을 진행하지 못했습니다. 입력란에 직접 적거나 다시 녹음해 주세요.');};
      current.start(1000);state.recording=true;state.busy=false;
      timer=setTimeout(()=>stop(),180000);render();
    } catch(error){stop(true);state.busy=false;render();toast(error.name==='NotAllowedError'?'마이크 권한을 허용해 주세요.':error.message);}
  }
  function send(){
    if(state.busy||state.recording)return;
    // Teacher voice mode shares the original two fields instead of a second draft box.
    const fields=state.activeSection==='teacher'?['teachingStyle','teacherPriorities']:[];
    const context=getContext();
    const message=state.draft.trim()||fields.filter(key=>String(context[key]||'').trim()).map(key=>`${CONTEXT_FIELDS[key]}: ${String(context[key]).trim()}`).join('\n');
    if(message)return analyze(message);
    if(fields.length)toast('평소 수업 방식이나 지키고 싶은 원칙을 입력하거나 말로 답해 주세요.');
  }
  return {state,audio,record,stop,selectSection,askPersona:id=>{if(state.busy||state.recording)return;selectSection('students',true);state.focusPersonaId=id;void analyze('');},send,toggle:()=>{if(state.busy||state.recording)return;state.open=!state.open;render();}};
}
