// Opt-in real API verification with a synthetic elementary lesson; API usage is billed.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';
const key=process.env.OPENAI_API_KEY||(process.argv[2]?(await readFile(process.argv[2],'utf8')).match(/sk-[A-Za-z0-9_-]+/)?.[0]:'');
if(!key)throw Error('Provide OPENAI_API_KEY or a key file outside this repository');
const env={OPENAI_API_KEY:key,DEMO_ACCESS_CODE:'local-only-test-code',ALLOWED_ORIGINS:'https://demo.github.io'};
async function call(route,body){const r=await worker.fetch(new Request('https://test/api/'+route,{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body),signal:AbortSignal.timeout(180000)}),env);const data=await r.json();if(!r.ok)throw Error(data.error);return data;}
const plan='학교급: 초등학교\n수업명: 우리 주변의 문제를 해결하는 토론\n교과: 국어\n학습 목표: 주장과 근거를 구분하고 서로의 의견에 질문할 수 있다.\n시간: 40분\n도입: 학교생활에서 바꾸고 싶은 문제를 나눈다.\n전개: 모둠별로 하나의 문제를 골라 해결 주장을 만들고 근거를 들어 토론한다.\n정리: 친구의 의견을 들은 뒤 달라진 생각을 적는다.';
const context={grade:'초등학교 5학년',subject:'국어',classSize:'20명',duration:'40분',devices:'모둠별 기기',teachingStyle:'생각할 시간을 주고 학생들의 말을 먼저 듣습니다.'};
const feedback='발표를 망설이는 학생도 토론 전에 자기 생각을 준비하고 근거를 말해볼 수 있게 바꾸고 싶어요. 목표와 수업 시간은 그대로 유지해주세요.';
const result=await call('feedback',{plan,context,feedback,transcript:[]});
const proposal=result.proposals.find(p=>p.caseReferences.length);
assert.ok(proposal,'No grounded exemplar references returned');
console.log(JSON.stringify({stage:'proposals',count:result.proposals.length,referenced:result.proposals.filter(p=>p.caseReferences.length).length,source:proposal.caseReferences[0].title,location:proposal.caseReferences[0].location}));
const discussion=await call('proposal-discuss',{plan,context,feedback,proposal,history:[],question:'모둠마다 태블릿이 한 대뿐입니다. 이 제안을 짝과 먼저 2분 동안 말하는 활동으로 구체화해 주세요. 기존 활동 시간 안에서 조정해주세요.'});
assert.ok(discussion.hasRevision&&discussion.candidateRevision.length>20);
console.log(JSON.stringify({stage:'discussion',hasRevision:discussion.hasRevision,references:discussion.caseReferences.length}));
const approved=[{title:proposal.title,revision:discussion.candidateRevision,caseReferences:discussion.caseReferences.length?discussion.caseReferences:proposal.caseReferences}];
const final=await call('final',{plan,context,feedback,approved,students:[],transcript:[]});
assert.ok(final.caseReferences.length);assert.ok(final.revisedPlan.includes('승인한 제안에서 참고한 초등 수업사례'));
console.log(JSON.stringify({stage:'final',references:final.caseReferences.length,formatted:!!final.formatted,changes:final.changeLog.length}));
