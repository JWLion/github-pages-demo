// Opt-in: synthetic elementary lesson only. Checks real AI review and subject-specific feedback.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';
const key=process.env.OPENAI_API_KEY||(await readFile(process.argv[2],'utf8')).match(/sk-[A-Za-z0-9_-]+/)?.[0];
if(!key)throw Error('OpenAI key is required');
const env={OPENAI_API_KEY:key,DEMO_ACCESS_CODE:'local-only-test-code',ALLOWED_ORIGINS:'https://demo.github.io'};
const quote='물을 아낄 수 있는 방법을 토론하고 이유를 설명한다.';
const plan=`학교급: 초등학교\n학년: 5학년\n교과: 과학\n수업명: 물을 아끼는 방법\n목표: 생활 속 물 사용을 살펴보고 물을 아끼는 방법과 이유를 설명한다.\n시간: 40분\n도입: 생활 속 물 사용을 생각한다.\n전개: ${quote}\n정리: 내가 실천할 방법 하나를 말한다.\n평가: 물을 아끼는 방법과 그 이유를 설명하는지 확인한다.`;
const body={plan,context:{grade:'초등학교 5학년',subject:'과학',devices:'기기 없음',wifi:'사용 불가',specialistTeachers:['국어','수학','도덕']},history:[],direction:'각 교과의 지식과 사고방식으로 더할 수 있는 배움을 알려주세요.',transcript:[{role:'student',text:'물은 아껴야 하지만 왜 어떤 방법이 더 나은지 설명하기 어려워요.'}],lessonScripts:[{scene:'전개',script:'오늘은 생활 속 물 사용을 생각해 봅시다. 물을 아끼는 방법을 친구들과 토론하고 각 방법의 이유를 설명해 주세요.'}]};
const upstream=globalThis.fetch;let seeded=false,seedRejected=false,reviews=0;const started=Date.now();
globalThis.fetch=async(url,options)=>{
  const p=JSON.parse(options.body),data=JSON.parse(p.input);
  if(p.text?.format?.name==='specialistFeedback'&&!seeded){seeded=true;return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({line:'국어 관점에서는 학생들이 물을 절약하는 여러 방법에 대해 이야기를 나누고 그렇게 생각하는 까닭을 말하도록 지도하면 좋겠습니다.',intention:'절약 이유 표현',sourceIds:[],location:'전개',planQuote:quote,cognition:{concept:'말하기',thinking:'물 절약 방법에 대한 자기 생각을 설명하기',contribution:'절약 방법을 토론하는 수업에 각자 생각하는 이유를 말하는 활동을 더합니다.',question:'물을 아끼는 어떤 방법이 좋으며, 그 이유는 무엇인가요?'}})}]}]});}
  const response=await upstream(url,options);
  if(p.text?.format?.name==='integrationReview'&&response.ok){const result=await response.clone().json();const review=JSON.parse(result.output.flatMap(o=>o.content||[]).map(c=>c.text||'').join(''));reviews++;if(reviews===1)seedRejected=!review.approved;console.log(JSON.stringify({review:data.candidate.subject,...review}));}
  return response;
};
try{
  const response=await worker.fetch(new Request('https://test/api/integration-feedback',{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body),signal:AbortSignal.timeout(240000)}),env);
  const result=await response.json();assert.equal(response.status,200,result.error);assert.equal(seedRejected,true,'A paraphrase of the existing lesson must be rejected.');assert.ok(result.turns.length>=2,'Expected at least two useful subject perspectives for this synthetic lesson.');
  assert.ok(result.turns.every(t=>t.validation&&plan.includes(t.planQuote)&&Object.values(t.cognition).every(Boolean)));assert.equal(new Set(result.turns.map(t=>t.cognition.contribution)).size,result.turns.length);
  console.log(JSON.stringify({passed:true,seconds:Math.round((Date.now()-started)/1000),seedRejected,reviews,turns:result.turns.map(({subject,text,cognition})=>({subject,text,cognition})),notice:result.notice}));
}finally{globalThis.fetch=upstream;}
