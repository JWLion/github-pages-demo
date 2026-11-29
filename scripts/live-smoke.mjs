// Opt-in live API verification. Uses only synthetic lesson/context data and incurs API usage.
// node scripts/live-smoke.mjs <private-key-file> (or OPENAI_API_KEY environment variable)
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';
import {SAMPLE_PLAN,SAMPLE_LAYOUT} from '../sample_plan.js';
const key=process.env.OPENAI_API_KEY || (await readFile(process.argv[2],'utf8')).match(/sk-[A-Za-z0-9_-]+/)?.[0];
if(!key)throw new Error('OpenAI key is required');
const env={OPENAI_API_KEY:key,DEMO_ACCESS_CODE:'local-test-only-code',ALLOWED_ORIGINS:'https://demo.github.io',OPENAI_MODEL:'gpt-4o-mini'};
async function call(route,body){const response=await worker.fetch(new Request('https://local.test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body)}),env);const result=await response.json();if(!response.ok)throw new Error(result.error);return result;}
const result=await call('context-assist',{plan:SAMPLE_PLAN,context:{studentPersonas:[{id:'s1',keywords:[],description:''}]},message:'초등학교 5학년 24명이에요. 모둠별로 태블릿을 쓰고 인터넷은 사용 가능해요. 질문하고 기다려 주는 방식으로 가르쳐요. 발표에 신중하고 그래프 단위를 어려워하는 학생 한 명을 설정해 주세요. 수학 교사도 추가해 주세요.',history:[]});
assert.ok(result.updates.length>=3);assert.ok(result.updates.some(u=>u.field==='classSize'&&u.value.includes('24')));assert.ok(result.questions.length);assert.ok(result.studentPersonas.length);assert.ok(result.specialistTeachers.includes('수학'));
const context=Object.fromEntries(result.updates.map(u=>[u.field,u.value]));context.specialistTeachers=['수학'];context.studentPersonas=result.studentPersonas;
const setup=await call('setup',{plan:SAMPLE_PLAN,context});
// Text-only API smoke test; live-persona-lesson.mjs also verifies the real audio.
const point={title:'물방울 관찰',quote:SAMPLE_LAYOUT.flow[0].steps[0].content};
const opening=await call('lesson-opening',{plan:SAMPLE_PLAN,context,teacher:setup.teacher,point});
const simulation=await call('simulate',{plan:SAMPLE_PLAN,context,teacher:setup.teacher,students:setup.students,point,transcript:[],opening:{script:opening.script,completed:true,skipped:true}});
assert.ok(simulation.turns.length&&simulation.turns.every(t=>t.role==='student'));
const integration=await call('integration-feedback',{plan:SAMPLE_PLAN,context,transcript:simulation.turns,lessonScripts:[{script:opening.script}],history:[]});
assert.ok(integration.turns.some(t=>t.subject==='수학'&&t.sources.length));
console.log(JSON.stringify({contextFields:result.updates.map(u=>u.field),followups:result.questions.length,studentCount:setup.students.length,speakers:simulation.turns.map(t=>t.speaker),citations:integration.turns.map(t=>t.sources.map(s=>({subject:s.subject,page:s.page,codes:s.codes})))},null,2));
