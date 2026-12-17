import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
import {emptyChecklist,renderChecklistPanel} from '../checklist_stage.js';
import {pointFeedback,setPointFeedback,setAllFeedbackClear,collectTeacherFeedback} from '../feedback_form.js';
import {createFeedbackVoice} from '../feedback_voice.js';
import {finalReviewNotes,renderFinalReview,teacherReviewText} from '../final_review.js';
const review=()=>({...emptyChecklist(),result:{verification:{checked:true},findings:[
  {criterionId:2,criterion:{category:'분석',subcategory:'환경'},questions:['동선을 어떻게 구성하고 싶으신가요?'],quotes:[]},
  {criterionId:7,criterion:{category:'설계',subcategory:'활동'},questions:['역할을 어떻게 나누고 싶으신가요?'],quotes:[]}
]}});
test('per-point feedback combines only teacher answers and unchanged decisions, never unanswered questions',()=>{
  const r=review();setPointFeedback(r,'2',{text:'통로를 확보해 주세요.'});
  let result=collectTeacherFeedback(r,'모둠 수를 유지해 주세요.');
  assert.match(result.text,/분석 · 환경: 통로/);assert.match(result.text,/모둠 수/);assert.doesNotMatch(result.text,/역할|동선을 어떻게|설계 · 활동/);assert.equal(result.noChangesOnly,false);
  setPointFeedback(r,'7',{noChanges:true});result=collectTeacherFeedback(r);
  assert.match(result.text,/설계 · 활동: 수정사항 없음/);assert.equal(result.noChangesOnly,false);
});
test('bulk confirmation preserves written responses and reverses only its own blank selections',()=>{
  const r=review();setPointFeedback(r,'2',{text:'통로를 넓혀 주세요.'});
  setAllFeedbackClear(r,true);assert.equal(pointFeedback(r,'2').text,'통로를 넓혀 주세요.');assert.equal(pointFeedback(r,'2').noChanges,false);assert.equal(pointFeedback(r,'7').noChanges,true);
  setAllFeedbackClear(r,false);assert.equal(pointFeedback(r,'7').noChanges,false);assert.equal(pointFeedback(r,'2').text,'통로를 넓혀 주세요.');
  setPointFeedback(r,'7',{noChanges:true});setAllFeedbackClear(r,true);setAllFeedbackClear(r,false);assert.equal(pointFeedback(r,'7').noChanges,true);
});
test('unchanged toggles keep drafts available but omit them from the submitted instructions',()=>{
  const r=review();setPointFeedback(r,'2',{text:'실험 도구를 추가해 주세요.',transcript:'도구를 추가해 줘'});setPointFeedback(r,'2',{noChanges:true});
  assert.equal(collectTeacherFeedback(r).noChangesOnly,true);assert.doesNotMatch(collectTeacherFeedback(r).text,/실험 도구/);
  setPointFeedback(r,'2',{noChanges:false});assert.match(collectTeacherFeedback(r).text,/실험 도구/);assert.equal(pointFeedback(r,'2').transcript,'도구를 추가해 줘');
});
test('all-clear without findings can proceed and empty unconfirmed feedback cannot',()=>{
  const r=emptyChecklist();assert.equal(collectTeacherFeedback(r).text,'');setAllFeedbackClear(r,true);assert.equal(collectTeacherFeedback(r).noChangesOnly,true);assert.match(collectTeacherFeedback(r).text,/원본.*유지/);
});
test('cards provide independent text, voice and unchanged controls with escaped teacher text',()=>{
  const r=review();setPointFeedback(r,'2',{text:'<script>alert(1)</script>',noChanges:true});
  const html=renderChecklistPanel(r,{phase:'recording',target:'7',status:'녹음 중'});
  assert.match(html,/data-point-feedback="2"[^>]*disabled/);assert.match(html,/data-voice-target="7"[^>]*>■ 음성 입력 종료/);
  assert.match(html,/data-point-no-changes="7"[^>]*disabled/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
});
function recordingFixture(api,append){
  let stopped=0;const tracks={getTracks:()=>[{stop:()=>stopped++}]};
  class Recorder{
    static instances=[];static isTypeSupported(){return true;}
    constructor(){this.state='inactive';this.mimeType='audio/webm';Recorder.instances.push(this);}
    start(){this.state='recording';}
    stop(){this.state='inactive';this.ondataavailable?.({data:new Blob(['audio'])});this.done=this.onstop?.();}
  }
  const errors=[];const voice=createFeedbackVoice({api,append,blobBase64:async()=>btoa('audio'),Recorder,getStream:async()=>tracks,onError:e=>errors.push(e)});
  return {voice,Recorder,errors,tracks,get stopped(){return stopped;}};
}
test('voice results append to the original card and preserve text typed while transcribing',async()=>{
  let resolve;const result=new Promise(r=>resolve=r);const responses={2:'기존 입력',7:'다른 항목'};let call;
  const f=recordingFixture(async(route,data)=>{call={route,data};return result;},(target,r)=>responses[target]+='\n'+r.organized);
  await f.voice.start('2');f.voice.stop();await f.voice.start('7');assert.equal(f.Recorder.instances.length,1);
  responses[2]+=' + 전사 중 직접 입력';resolve({organized:'음성으로 남긴 의견',transcript:'말한 원문'});await f.Recorder.instances[0].done;
  assert.match(responses[2],/전사 중 직접 입력\n음성/);assert.equal(responses[7],'다른 항목');assert.equal(f.voice.state.target,'2');assert.equal(f.voice.busy,false);assert.equal(call.route,'voice-feedback');assert.equal(call.data.existingFeedback,'');assert.equal(f.stopped,1);
});
test('cancelling transcription prevents late results from entering another card',async()=>{
  let resolve,signal;const pending=new Promise(r=>resolve=r);const appended=[];
  const f=recordingFixture(async(_,__,s)=>{signal=s;return pending;},(target,r)=>appended.push({target,r}));
  await f.voice.start('2');f.voice.stop();await Promise.resolve();f.voice.stop(true);
  assert.equal(signal.aborted,true);resolve({organized:'취소한 내용'});await f.Recorder.instances[0].done;assert.deepEqual(appended,[]);assert.deepEqual(f.errors,[]);assert.equal(f.voice.busy,false);
});
test('permission completion after cancellation releases the microphone without starting a recorder',async()=>{
  let resolve,stopped=0;const pending=new Promise(r=>resolve=r);
  class Recorder{static isTypeSupported(){return true;}constructor(){throw Error('must not start');}}
  const voice=createFeedbackVoice({api:()=>{},append:()=>{},blobBase64:()=>{},Recorder,getStream:()=>pending});
  const start=voice.start('2');voice.stop(true);resolve({getTracks:()=>[{stop:()=>stopped++}]});await start;assert.equal(stopped,1);assert.equal(voice.busy,false);
});
test('final notes preserve specific concerns and quantities but replace implementation names',()=>{
  const raw='layout: candidate.flow[0].steps[1].duration: request-2 정리 10분 중 2분 요청이 12분으로 변경됨';
  const value=teacherReviewText(raw);assert.match(value,/10분 중 2분/);assert.match(value,/12분/);assert.doesNotMatch(value,/candidate|flow|steps|duration|request-2|layout/);
  const notes=finalReviewNotes({reviewWarnings:[raw,raw,'final: grounded=false, complete=false'],validation:{checks:[{text:'짝과 먼저 대화해 주세요.',reflected:false,reason:'revisedPlan에 없음'}]}});
  assert.equal(notes.length,3);assert.match(notes[0].action,/제안 다시 확인/);assert.match(notes[1].title,/활동 시간/);
  assert.match(teacherReviewText('TypeError: fetch failed'),/AI가 이 부분의 확인/);
  const html=renderFinalReview({reviewWarnings:['<script>원문과 비교해 주세요.</script>']});assert.doesNotMatch(html,/<script>/);assert.match(html,/&lt;script&gt;/);
});
test('unchanged-only submission advances with no invented AI revision proposals',async()=>{
  const old=globalThis.fetch;globalThis.fetch=async()=>{throw Error('must not generate proposals');};
  const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://demo.github.io'};
  try{
    const r=await worker.fetch(new Request('https://api.test/api/feedback',{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify({plan:'초등학교 4학년 과학 수업. 두 컵을 관찰하고 차이를 말한 뒤 모둠 친구들과 생각을 나눕니다.',context:{},feedback:'전 항목 추가확인필요내역 없음 — 원본 내용을 유지해 주세요.',noChangesOnly:true})}),env);
    assert.equal(r.status,200);const data=await r.json();assert.deepEqual(data.proposals,[]);assert.match(data.summary,/원본 내용을 유지/);
  }finally{globalThis.fetch=old;}
});
