import {executionGuideFixture} from './review_fixture.mjs';
import {approvedEnrichmentReview} from './review_fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
import {explicitRequestConflicts,revisionRequirements} from './validation.js';
const plan='수업명: 두 컵 관찰\n학년: 초등학교 4학년\n수업 시간: 40분\n도입 5분, 전개 25분, 정리 10분\n관찰한 사실과 생각을 구분한다.';
const conflict='전체 수업 시간을 정확히 40분으로 유지해 주세요. 동시에 동일한 수업의 전체 시간을 정확히 50분으로 바꿔 주세요. 두 시간 조건을 모두 반드시 충족해 주세요.';
const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://demo.github.io'};
const call=feedback=>worker.fetch(new Request('https://test/api/final',{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify({plan,context:{},feedback,approved:[],students:[],transcript:[]})}),env);
const output=value=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});

test('live-site regression: impossible simultaneous total durations are rejected without generating a draft',async()=>{
  const old=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw Error('must not generate');};
  try{const r=await call(conflict);assert.equal(r.status,400);const body=await r.json();assert.match(body.error,/40분과 50분/);assert.equal(body.revisedPlan,undefined);assert.equal(body.formatted,undefined);assert.equal(body.retryable,false);assert.equal(calls,0);}finally{globalThis.fetch=old;}
});

test('duration corrections, separate lessons and examples are not simultaneous conflicts',()=>{
  for(const feedback of [
    '전체 수업 시간 40분 대신 전체 수업 시간을 50분으로 바꿔 주세요.',
    '1차시 전체 시간 40분, 2차시 전체 시간 50분으로 두 시간 조건을 동시에 모두 반영해 주세요.',
    '예를 들면 전체 시간 40분과 전체 시간 50분을 동시에 요구할 수 있지만 가정일 뿐입니다. 두 조건 모두 반영하라는 뜻은 아닙니다.'
  ])assert.deepEqual(explicitRequestConflicts(revisionRequirements(feedback)),[],feedback);
  assert.equal(explicitRequestConflicts(revisionRequirements(conflict)).length,1);
});

test('threshold output does not claim passed validation despite per-request checkmarks',async()=>{
  const old=globalThis.fetch;
  const accepted={approved:true,complete:true,grounded:true,consistent:true,issues:[]};
  try{for(const verdict of [
    {...accepted,approved:false},{...accepted,complete:false},{...accepted,grounded:false},
    {...accepted,consistent:false},{issues:[]},{...accepted,emptyReason:true}
  ]){
    let drafts=0,reviews=0;
    globalThis.fetch=async(_,options)=>{
      const p=JSON.parse(options.body),data=JSON.parse(p.input);
      if(p.text.format.name==='final'){drafts++;return output({title:'두 컵 관찰',revisedPlan:plan,changeLog:[],executionGuide:executionGuideFixture,sessionExamples:[],studentOpinions:[]});}
      if(p.text.format.name==='layout')return output({title:'수업',identity:{},objectives:[],evaluation:[],flow:[],notes:[]});if(p.text.format.name==='outputReview')return output(accepted);assert.equal(p.text.format.name,'finalReview');reviews++;
      return output({...verdict,...approvedEnrichmentReview(data),checks:data.requirements.map(r=>({requestId:r.id,status:'reflected',evidenceIds:[data.evidence.find(e=>e.text.includes('40분')).id],reason:verdict.emptyReason?'':'전체 수업 시간 문구가 있음'}))});
    };
    const r=await call('전체 수업 시간 40분을 유지해 주세요.');assert.equal(r.status,200);const body=await r.json();assert.ok(body.revisedPlan);assert.ok(body.formatted);assert.equal(body.validation.checked,false);assert.ok(body.reviewWarnings.length);assert.equal(drafts,4);assert.equal(reviews,4);
  }}finally{globalThis.fetch=old;}
});
