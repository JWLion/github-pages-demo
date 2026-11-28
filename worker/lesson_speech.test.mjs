import test from 'node:test';
import assert from 'node:assert/strict';
import {generateLessonSpeech} from './lesson_speech.js';
const script='여러분, 두 컵을 관찰하고 물방울이 생긴 위치를 비교해 봅시다. '.repeat(5);
test('short speech uses compressed audio, natural pacing instructions and no model storage',async()=>{
  const old=globalThis.fetch;
  globalThis.fetch=async(_,options)=>{const p=JSON.parse(options.body);assert.equal(p.audio.format,'mp3');assert.equal(p.store,false);assert.ok(p.max_completion_tokens<=6000);assert.match(p.messages[0].content,/약간 빠르게/);assert.match(p.messages[0].content,/속도를 늦추지/);return Response.json({choices:[{finish_reason:'stop',message:{audio:{data:btoa('mp3'),transcript:script}}}]});};
  try{const result=await generateLessonSpeech({OPENAI_API_KEY:'test'},{script});assert.equal(result.mime,'audio/mpeg');assert.equal(result.script,script.trim());}finally{globalThis.fetch=old;}
});
test('truncated speech and transient provider errors are retryable; invalid keys and quota are not',async()=>{
  const old=globalThis.fetch;
  try{
    globalThis.fetch=async()=>Response.json({choices:[{finish_reason:'length',message:{audio:{data:btoa('partial'),transcript:script.slice(0,15)}}}]});
    await assert.rejects(generateLessonSpeech({},{script}),e=>e.retryable===true);
    for(const [status,code,retryable] of [[503,'server_error',true],[429,'rate_limit_exceeded',true],[429,'insufficient_quota',false],[401,'invalid_api_key',false]]){
      globalThis.fetch=async()=>Response.json({error:{code,message:'Provider error'}},{status});
      await assert.rejects(generateLessonSpeech({},{script}),e=>e.retryable===retryable);
    }
  }finally{globalThis.fetch=old;}
});
