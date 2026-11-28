// Opt-in: synthetic elementary lesson, real API + Chrome playback. Audio stays in memory.
import {readFile,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';
import {SAMPLE_PLAN} from '../sample_plan.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const key=process.env.OPENAI_API_KEY||(process.argv[2]?(await readFile(process.argv[2],'utf8')).match(/sk-[A-Za-z0-9_-]+/)?.[0]:'');
if(!key)throw Error('Provide a key file outside the repository or OPENAI_API_KEY');
const env={OPENAI_API_KEY:key,DEMO_ACCESS_CODE:'local-only-test-code',ALLOWED_ORIGINS:'https://demo.github.io'};
const root=fileURLToPath(new URL('../',import.meta.url));
const server=spawn(process.execPath,['preview.mjs'],{cwd:root,env:{...process.env,PORT:'3103'},windowsHide:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
const started=Date.now();let speechCalls=0;
try{
  const page=await browser.newPage({viewport:{width:1000,height:950}});
  await page.exposeFunction('localSpeechApi',async(route,body)=>{
    if(route==='lesson-speech')speechCalls++;
    const response=await worker.fetch(new Request('https://test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)}),env);
    const result=await response.json();if(!response.ok)throw Error(result.error);return result;
  });
  await page.goto('http://127.0.0.1:3103/');
  const result=await page.evaluate(async plan=>{
    const {createLessonOpening}=await import('./lesson_opening.js');
    document.body.innerHTML='<main style="max-width:850px;margin:35px auto" id="speech-test"></main>';
    let notifications=0;
    window.opening=createLessonOpening({api:(route,data)=>window.localSpeechApi(route,data),getPayload:()=>({plan,context:{grade:'초등학교 5학년',subject:'과학',teachingStyle:'관찰한 사실을 질문하고 예를 들어 설명합니다.'},teacher:{name:'주교사'},point:{title:'차가운 컵의 물방울',questionToExplore:'물방울의 위치를 관찰하고 그 까닭을 어떻게 설명할까요?'}}),onChange:()=>{document.querySelector('#speech-test').innerHTML=window.opening.markup();},onPause:()=>{},onReady:()=>notifications++,onComplete:()=>{}});
    await window.opening.resume();
    return {...window.opening.state,notifications};
  },SAMPLE_PLAN);
  assert.equal(result.error,'');assert.equal(result.phase,'playing');assert.equal(result.readyParts,result.totalParts);assert.ok(result.totalParts>=2);assert.equal(result.notifications,1);assert.ok(result.duration>60&&result.duration<300);
  await page.waitForTimeout(1200);
  assert.ok(await page.evaluate(()=>window.opening.state.elapsed>0));
  await mkdir(new URL('../../output/',import.meta.url),{recursive:true});
  await page.screenshot({path:fileURLToPath(new URL('../../output/lesson-audio-ready.png',import.meta.url))});
  console.log(JSON.stringify({speechCalls,readyParts:result.readyParts,notifications:result.notifications,playback:'playing',listeningSeconds:Math.round(result.duration),preparationSeconds:Math.round((Date.now()-started)/1000),spokenCharacters:result.script.length}));
  await page.evaluate(()=>window.opening.dispose());
}finally{await browser.close();server.kill();}
