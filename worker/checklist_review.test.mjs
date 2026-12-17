import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from './worker.js';
import {CHECKLIST_CRITERIA,checklistAnchors,checklistIssues,checklistResult,checklistFeedbackContext} from './checklist_review.js';
import {renderChecklistPanel} from '../checklist_stage.js';
const plan='학교급: 초등학교\n학년: 5학년\n주제: AI와 환경\n활동: AI가 답한 환경 보호 방법을 모둠별로 읽고 발표한다.\n평가: 소감을 발표한다.';
const anchors=checklistAnchors(plan);
const assessment=()=>({assessments:CHECKLIST_CRITERIA.map(c=>({criterionId:c.id,status:'needs_confirmation',sourceIds:[],reason:`기준 ${c.id}에 대한 확인 기록이 원문에 없어 확인이 필요합니다.`,questions:[`기준 ${c.id}의 내용을 실제 수업 여건에서 확인하셨나요?`],priority:3}))});
const ok={approved:true,complete:true,grounded:true,consistent:true,issues:[]};
const output=value=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});
const env={OPENAI_API_KEY:'test',DEMO_ACCESS_CODE:'abcdefghijklmnop',ALLOWED_ORIGINS:'https://demo.github.io'};
const call=body=>worker.fetch(new Request('https://test/api/checklist-review',{method:'POST',headers:{Origin:env.ALLOWED_ORIGINS,'x-demo-access-code':env.DEMO_ACCESS_CODE},body:JSON.stringify(body)}),env);

test('catalog preserves all 15 original CP949 CSV questions',()=>{
  const csv=new TextDecoder('euc-kr').decode(readFileSync(new URL('../Rag/비판적 검토 질문 - 최종-축약 15문항.csv',import.meta.url)));
  assert.equal(CHECKLIST_CRITERIA.length,15);
  CHECKLIST_CRITERIA.forEach((c,i)=>{assert.equal(c.id,i+1);assert.ok(csv.includes(c.question)||csv.includes('"'+c.question.replaceAll('"','""')+'"'));});
});
test('missing, duplicated and invented evidence cannot pass local checklist validation',()=>{
  assert.deepEqual(checklistIssues(assessment(),anchors),[]);
  for(const change of [r=>r.assessments.pop(),r=>r.assessments[0].criterionId=2,r=>r.assessments[0].sourceIds=['made-up'],r=>r.assessments[0].status='needs_revision',r=>r.assessments[0].reason='',r=>Object.assign(r.assessments[9],{status:'needs_revision',sourceIds:['source-4']})]){
    const result=assessment();change(result);assert.ok(checklistIssues(result,anchors).length);assert.throws(()=>checklistResult(result,anchors));
  }
});
test('display integrates questions into at most five criteria without declarative findings',()=>{
  const result=assessment();Object.assign(result.assessments[10],{status:'needs_revision',priority:5,sourceIds:['source-5']});
  const visible=checklistResult(result,anchors);
  assert.equal(visible.findings.length,5);assert.equal(visible.checkedCount,15);assert.equal(visible.findings[0].criterionId,11);
  assert.deepEqual(visible.findings[0].quotes,['평가: 소감을 발표한다.']);assert.deepEqual(visible.findings[0].criterion,CHECKLIST_CRITERIA[10]);
  const html=renderChecklistPanel({result:visible});assert.doesNotMatch(html,/검토 기준 11|checklist-criterion/);assert.match(html,/checklist-followups[\s\S]*기준 11의 내용을 실제 수업 여건에서 확인하셨나요\?/);assert.match(html,/자동 적용되지/);
  assert.match(html,/details data-checklist-id="11" open/);assert.equal((html.match(/<details /g)||[]).length,5);
  assert.doesNotMatch(renderChecklistPanel({result:visible,expandedIds:[]}),/data-checklist-id="[^"]+" open/);
  assert.match(html,/data-checklist-quote="평가: 소감을 발표한다\."/);
  assert.doesNotMatch(html,/checklist-reason|checklist-kind|기준 11에 대한 확인 기록/);
  const clean={assessments:assessment().assessments.map(r=>({...r,status:'sufficient',questions:[]}))};assert.equal(checklistResult(clean,anchors).findings.length,0);
});
test('missing, declarative, repeated, excessive and overlong questions cannot be displayed',()=>{
  for(const questions of [undefined,[],['환경 점검이 필요합니다.'],['같은 질문인가요?',' 같은 질문인가요？ '],['첫 질문인가요?','둘째 질문인가요?','셋째 질문인가요?'],['가'.repeat(220)+'?'],[null]]){
    const value=assessment();value.assessments[0].questions=questions;
    assert.ok(checklistIssues(value,anchors).length);assert.throws(()=>checklistResult(value,anchors));
  }
  const repeated=assessment();repeated.assessments[1].questions=repeated.assessments[0].questions;
  assert.ok(checklistIssues(repeated,anchors).some(s=>s.includes('중복')));
  const sufficient=assessment();sufficient.assessments[0].status='sufficient';
  assert.ok(checklistIssues(sufficient,anchors).length);
});
test('legacy responses do not restore old judgments and question text is escaped',()=>{
  const visible=checklistResult(assessment(),anchors);
  delete visible.findings[0].questions;
  visible.findings[1].questions=['<script>alert("test")</script> 확인하셨나요?'];
  const html=renderChecklistPanel({result:visible});
  assert.doesNotMatch(html,/검토 기준 1|확인 기록이 원문에 없어|<script>/);assert.match(html,/&lt;script&gt;/);
});
test('checklist generation repairs invalid evidence before returning independently reviewed findings',async()=>{
  const old=globalThis.fetch;let generations=0,reviews=0;
  globalThis.fetch=async(_,options)=>{
    const p=JSON.parse(options.body),data=JSON.parse(p.input);
    if(p.text.format.name==='checklist'){
      generations++;assert.equal(data.originalPlan,plan);assert.equal(data.criteria.length,15);assert.equal(data.transcript,undefined);assert.equal(data.context,undefined);
      const value=assessment();if(generations===1)value.assessments[0].sourceIds=['fake'];else assert.match(data.reviewIssues.join(' '),/sourceIds/);return output(value);
    }
    assert.equal(data.operation,'checklist');reviews++;return output(ok);
  };
  try{const response=await call({plan,transcript:[{text:'Invented lesson'}],revisedPlan:'Not the original'});assert.equal(response.status,200);const result=await response.json();assert.equal(result.findings.length,5);assert.equal(result.verification.checked,true);assert.equal(generations,2);assert.equal(reviews,2);}finally{globalThis.fetch=old;}
});
test('checklist returns review warnings after three regenerations',async()=>{
  const old=globalThis.fetch;let reviews=0;
  globalThis.fetch=async(_,options)=>{const p=JSON.parse(options.body);if(p.text.format.name==='checklist')return output(assessment());reviews++;return output({...ok,approved:false,grounded:false,issues:['문서에 없는 판단입니다.']});};
  try{const response=await call({plan});assert.equal(response.status,200);const result=await response.json();assert.equal(result.findings.length,5);assert.equal(result.verification.checked,false);assert.equal(result.verification.thresholdReached,true);assert.ok(result.reviewWarnings.length);assert.equal(reviews,4);}finally{globalThis.fetch=old;}
});
test('question defects are repaired by local and independent validation before display',async()=>{
  const old=globalThis.fetch;let generations=0,reviews=0;
  globalThis.fetch=async(_,options)=>{
    const p=JSON.parse(options.body),data=JSON.parse(p.input);
    if(p.text.format.name==='checklist'){
      generations++;assert.match(p.instructions,/정중한 의문문/);
      const value=assessment();
      if(generations===1)value.assessments[0].questions=[];
      if(generations===2){assert.match(data.reviewIssues.join(' '),/질문/);value.assessments[0].questions=['없는 로봇을 모든 학생에게 지급하셨나요?'];}
      if(generations===3)assert.match(data.reviewIssues.join(' '),/로봇/);
      return output(value);
    }
    reviews++;assert.match(p.instructions,/questions도 원문 전체/);
    return output(generations===2?{...ok,approved:false,grounded:false,issues:['1번 questions가 원문에 없는 로봇의 존재를 전제합니다.']}:ok);
  };
  try{
    const response=await call({plan});assert.equal(response.status,200);
    const result=await response.json();assert.equal(generations,3);assert.equal(reviews,3);
    assert.equal(result.verification.checked,true);assert.deepEqual(result.findings[0].questions,assessment().assessments[0].questions);
  }finally{globalThis.fetch=old;}
});
test('advisory references use canonical criteria and cannot inject invented source quotes',()=>{
  const value=checklistFeedbackContext([{criterionId:11,criterion:{question:'fake'},questions:['학습목표 도달 여부를 소감 발표에서 어떻게 확인할지 계획하셨나요?'],quotes:['평가: 소감을 발표한다.','없는 문장'],reason:'교사에게 확인 요청'},{criterionId:99}],plan);
  assert.equal(value.length,1);assert.deepEqual(value[0].criterion,CHECKLIST_CRITERIA[10]);assert.deepEqual(value[0].quotes,['평가: 소감을 발표한다.']);
  assert.deepEqual(value[0].questions,['학습목표 도달 여부를 소감 발표에서 어떻게 확인할지 계획하셨나요?']);
});
test('new flow has no attention gate or subject-teacher UI and uses stages 2 through 6',()=>{
  const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  assert.doesNotMatch(app,/api\('attention'|attentionStage|renderIntegrationPanel|state\.integration|stage\s*===\s*7/);
  assert.match(app,/startScene\(0,true\)/);assert.match(app,/3: '시뮬레이션', 4: '교사 피드백', 5: 'AI 제안 확인', 6:/);
  assert.match(app,/api\('checklist-review',\{plan:state.plan\}\)/);
  const context=readFileSync(new URL('../context_stage.js',import.meta.url),'utf8');assert.match(context,/시뮬레이션 시작하기/);
});
