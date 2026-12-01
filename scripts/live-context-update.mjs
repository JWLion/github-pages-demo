// Optional real API check using synthetic lesson/context only. Never prints the key.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';
import {mergeContextPatch} from '../context_assistant.js';
const key=process.env.OPENAI_API_KEY||(await readFile(process.argv[2],'utf8')).match(/sk-[A-Za-z0-9_-]+/)?.[0];
if(!key)throw Error('API key is required');
const env={OPENAI_API_KEY:key,DEMO_ACCESS_CODE:'local-only-test-code',ALLOWED_ORIGINS:'https://demo.github.io'};
if(process.env.DEBUG_CONTEXT==='1'){
  const upstream=globalThis.fetch;
  globalThis.fetch=async(url,options)=>{const res=await upstream(url,options),name=JSON.parse(options.body).text?.format?.name;if(['studentTurn','dialogueReview'].includes(name)&&res.ok){const data=await res.clone().json();console.log(JSON.stringify({stage:name,result:data.output.flatMap(o=>o.content||[]).map(c=>c.text||'').join('')}));}return res;};
}
async function call(route,body){const res=await worker.fetch(new Request('https://test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body),signal:AbortSignal.timeout(180000)}),env);const result=await res.json();assert.equal(res.status,200,result.error);return result;}
const plan='학교급: 초등학교\n학년: 5학년\n교과: 과학\n목표: 차가운 컵 바깥에 생긴 물방울을 관찰하고 자신의 생각을 설명한다.\n전개: 차가운 물이 담긴 컵을 관찰하며 물방울이 어디에서 왔는지 이야기한다.';
let context={grade:'초등학교 5학년',subject:'과학',studentPersonas:[{id:'a',keywords:['수업시간에 떠듦','수업과 관련 없는 이야기를 자주 함'],description:'쉬는 시간 이야기를 꺼내 옆 친구와 이야기합니다.'}]};
const message='와이파이는 잘 되고 태블릿은 학생마다 한 대씩 있어요. 가상 학생 1의 선행 지식은 하입니다. 수업시간에 떠들고 옆 친구에게 수업과 관련 없는 이야기를 자주 해요.';
const assisted=await call('context-assist',{context,message,history:[],questionRounds:1});context=mergeContextPatch(context,assisted);
assert.equal(context.wifi,'사용 가능');assert.equal(context.devices,'학생 개인 기기');assert.equal(context.studentPersonas[0].priorKnowledgeLevel,'하');
const setup=await call('setup',{plan,context});assert.equal(setup.students[0].priorKnowledgeLevel,'하');
const reactions=await call('simulate',{plan,context,teacher:setup.teacher,students:setup.students,point:{title:'물방울 관찰',quote:'차가운 물이 담긴 컵을 관찰하며 물방울이 어디에서 왔는지 이야기한다.'},transcript:[],opening:{completed:true,skipped:true,script:'차가운 컵 바깥을 살펴봅시다. 물방울이 보이나요? 이 물방울은 어디에서 왔을까요? 컵에서 물이 새어 나온 것인지, 다른 곳에서 온 것인지 자신의 생각을 말해 보세요. 친구와 생각이 달라도 먼저 들은 다음 관찰한 사실과 연결해서 말해 봅시다.'}});
assert.ok(reactions.turns.length);assert.ok(reactions.turns.every(t=>t.validation));
// Inspect the dialogue and behavior note together; do not require one fixed wording.
assert.match(reactions.turns.map(t=>t.text+' '+t.meta).join('\n'),/옆|쉬는|친구|딴|떠|수다|점심|장난/);
console.log(JSON.stringify({passed:true,wifi:context.wifi,devices:context.devices,knowledge:setup.students[0].priorKnowledgeLevel,student:reactions.turns.map(t=>t.text)}));
