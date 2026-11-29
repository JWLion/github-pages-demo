// Opt-in live verification using synthetic elementary-school data only.
// Uses the existing key in memory; never writes keys, documents or audio.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';
const key=process.env.OPENAI_API_KEY||(await readFile(process.argv[2],'utf8')).match(/sk-[A-Za-z0-9_-]+/)?.[0];
if(!key)throw Error('OpenAI key is required');
const env={OPENAI_API_KEY:key,DEMO_ACCESS_CODE:'local-only-test-code',ALLOWED_ORIGINS:'https://demo.github.io'};
if(process.env.DEBUG_WORKFLOW==='1'){
  const upstream=globalThis.fetch;
  globalThis.fetch=async(url,options)=>{const response=await upstream(url,options);const request=JSON.parse(options.body),schema=request.text?.format?.name;if(['specialistFeedback','dialogueReview','lessonReview','finalReview'].includes(schema)){const json=await response.clone().json();console.log(JSON.stringify({debug:schema,output:json.output?.flatMap(o=>o.content||[]).map(c=>c.text).join('')}));}return response;};
}
async function call(route,body){const started=Date.now();const r=await worker.fetch(new Request('https://test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body),signal:AbortSignal.timeout(240000)}),env);const data=await r.json();console.log(JSON.stringify({stage:route,ok:r.ok,seconds:Math.round((Date.now()-started)/1000),...(r.ok?{}:{error:data.error,issues:data.issues})}));if(!r.ok)throw Object.assign(Error(data.error),data);return data;}
const plan='학교급: 초등학교\n학년: 5학년\n교과: 과학\n수업명: 물을 아끼는 방법\n목표: 생활 속 물 사용을 살펴보고 물을 아끼는 방법과 이유를 설명한다.\n시간: 40분\n도입(5분): 생활 속 물 사용을 생각한다.\n전개(25분): 물을 아낄 수 있는 방법을 토론하고 이유를 설명한다.\n정리(10분): 내가 실천할 방법 하나를 말한다.\n평가: 물을 아끼는 방법과 그 이유를 설명하는지 확인한다.';
const context={grade:'초등학교 5학년',subject:'과학',devices:'기기 없음',wifi:'사용 불가',teachingStyle:'짧게 질문하고 학생이 생각할 시간을 줍니다.',specialistTeachers:['과학'],studentPersonas:[{id:'p1',keywords:['개방성 · 호기심이 많음'],description:'물이 왜 부족해지는지 궁금해하며 구체적으로 질문함',traits:{priorKnowledge:'물을 아껴야 한다는 것은 알고 있음'}}]};
const setup=await call('setup',{plan,context});
const point={title:'생활 속 물 사용',quote:'생활 속 물 사용을 생각한다.'};
let opening,previousIssues=[];
for(let n=0;n<3;n++){try{opening=await call('lesson-opening',{plan,context,teacher:setup.teacher,point,previousIssues});break;}catch(error){if(!error.retryable||n===2)throw error;previousIssues=error.issues||[];}}
assert.equal(opening.validated,true);assert.doesNotMatch(opening.script,/태블릿|패들렛|활동지/);
const simulation=await call('simulate',{plan,context,teacher:setup.teacher,students:setup.students,point,transcript:[],opening:{script:opening.script,completed:true,skipped:true}});
assert.ok(simulation.turns.length);assert.ok(simulation.turns.every(t=>t.role==='student'&&t.validation));
const evaluation=await call('integration-feedback',{plan,context,transcript:simulation.turns,lessonScripts:[{scene:point.title,script:opening.script}],history:[],direction:'도입의 생활 경험과 과학적 이유 설명을 어떻게 연결하면 좋을까요?'});
assert.ok(evaluation.turns.length);assert.ok(evaluation.turns.every(t=>t.subject==='과학'&&plan.includes(t.planQuote)&&t.validation));
const final=await call('final',{plan,context,teacher:setup.teacher,students:setup.students,transcript:simulation.turns,integrationFeedback:evaluation.turns,feedback:'전체 40분은 유지해 주세요. 전개 중 2분은 짝과 물을 아끼는 방법을 한 가지씩 말하는 시간으로 바꿔 주세요.',approved:[]});
assert.ok(final.validation.checked);assert.ok(final.validation.checks.every(c=>c.reflected||c.notApplicable));assert.match(final.revisedPlan,/40분/);assert.match(final.revisedPlan,/2분/);
console.log(JSON.stringify({passed:true,scriptCharacters:opening.script.length,students:simulation.turns.length,teachers:evaluation.turns.length,verifiedRequests:final.validation.checks.length,repairs:final.validation.repairCount}));
