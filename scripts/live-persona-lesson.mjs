// Opt-in verification with synthetic data. Audio stays in memory; API usage is billed.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';
import {mergeContextPatch} from '../context_assistant.js';
import {splitLessonScript} from '../lesson_audio.js';
const key=process.env.OPENAI_API_KEY||(await readFile(process.argv[2],'utf8')).match(/sk-[A-Za-z0-9_-]+/)?.[0];
if(!key)throw Error('OpenAI key is required');
const env={OPENAI_API_KEY:key,DEMO_ACCESS_CODE:'local-only-test-code',ALLOWED_ORIGINS:'https://demo.github.io'};
async function call(route,body){const r=await worker.fetch(new Request('https://test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body),signal:AbortSignal.timeout(240000)}),env);const data=await r.json();if(!r.ok)throw Error(data.error);return data;}
const plan='초등학교 5학년 과학 수업. 목표: 물의 증발과 응결을 주변 현상과 연결하여 설명한다. 도입: 차가운 컵 표면의 물방울을 관찰한다. 전개: 컵 안 물이 밖으로 나온 것인지, 공기 중 수증기가 응결한 것인지 비교하고 근거를 말한다. 정리: 증발과 응결의 차이를 자기 말로 설명한다. 수업 시간: 40분.';
let context={grade:'초등학교 5학년',subject:'과학 · 물의 상태 변화',classSize:'20명',teachingStyle:'관찰한 사실을 먼저 묻고 학생이 생각할 시간을 줍니다.',specialistTeachers:['과학'],studentPersonas:[{id:'p1',keywords:[],description:'',traits:{hobbies:'축구'}}]};
const result=await call('context-assist',{context,focusPersonaId:'p1',history:[],message:'이 학생은 증발은 알아요. 차가운 컵 표면의 물방울은 컵 안 물이 새어 나온 것이라고 생각해요. 모르는 점을 바로 질문해요. 수업을 시작할 때 기대하고 있어요.'});
assert.ok(result.personaUpdates.length>=2);context=mergeContextPatch(context,result);assert.equal(context.studentPersonas[0].traits.hobbies,'축구');
console.log(JSON.stringify({stage:'persona',fields:result.personaUpdates.map(u=>u.field),followups:result.questions}));
const setup=await call('setup',{plan,context});
const point={title:'차가운 컵의 물방울',quote:'컵 안 물이 밖으로 나온 것인지, 공기 중 수증기가 응결한 것인지 비교',questionToExplore:'컵 표면의 물방울을 어떻게 설명할까?'};
const opening=await call('lesson-opening',{plan,context,teacher:setup.teacher,point});
console.log(JSON.stringify({stage:'script',characters:opening.script.length}));
const speechParts=[];
for(const scriptPart of splitLessonScript(opening.script))speechParts.push(await call('lesson-speech',{script:scriptPart}));
assert.ok(speechParts.every(p=>p.mime==='audio/mpeg'&&p.base64&&p.script));
const speech={script:speechParts.map(p=>p.script).join('\n\n')};
console.log(JSON.stringify({stage:'audio',parts:speechParts.length,bytes:speechParts.reduce((n,p)=>n+Buffer.from(p.base64,'base64').length,0),spokenCharacters:speech.script.length}));
const simulation=await call('simulate',{plan,context,teacher:setup.teacher,students:setup.students,point,transcript:[],opening:{script:speech.script,completed:true}});
assert.ok(simulation.turns.some(t=>t.role==='student'&&t.simulationState?.memory));assert.ok(simulation.turns.every(t=>t.role==='student'));
const integration=await call('integration-feedback',{plan,context,transcript:simulation.turns,lessonScripts:[{script:speech.script}],history:[]});assert.ok(integration.turns.some(t=>t.subject==='과학'&&t.sources.length));
console.log(JSON.stringify({stage:'reactions',speakers:simulation.turns.map(t=>t.speaker),studentStates:simulation.turns.filter(t=>t.role==='student').map(t=>t.simulationState)}));
