import {retrieveCases,caseSources,groundCaseReferences} from './cases.js';
import {groundDraftLayout} from './source_grounding.js';

const compact=value=>String(value||'').replace(/\s+/g,'');
const unique=values=>[...new Set(values.filter(Boolean))];
const sample=(items,count)=>items.length<=count?items:Array.from({length:count},(_,i)=>items[Math.round(i*(items.length-1)/(count-1))]);
// Cover the end of long documents as well as their opening metadata. Keep the
// retrieval context bounded; it is not another copy of the entire uploaded PDF.
function excerpts(text,budget=1000){
  const lines=String(text||'').split(/\n+/).map(s=>s.trim()).filter(Boolean);
  const selected=sample(lines,8),each=Math.floor(budget/Math.max(1,selected.length));
  return selected.map(s=>s.slice(0,each)).join('\n');
}

export function finalEnrichmentTargets(plan,layout){
  const grounded=groundDraftLayout(layout,plan).layout;
  const targets=grounded.flow.filter(g=>g.steps.some(s=>s.content)).map((g,i)=>({
    id:`lesson-${i+1}`,label:g.label||`원문 수업 구간 ${i+1}`,
    sourceExcerpt:excerpts([g.label,g.duration,...g.steps.flatMap(s=>[s.stage,s.content,s.tool])].filter(Boolean).join('\n'),1400)
  }));
  if(targets.length)return targets;
  // Plain text/Markdown uploads do not always have a usable layout. Preserve
  // literal session labels, including grouped sessions such as 1~2차시.
  const parts=String(plan||'').split(/\n(?=\s*(?:#{1,6}\s*)?(?:제\s*)?\d+\s*(?:[~～–-]\s*\d+\s*)?차시)/);
  const sessions=parts.map(part=>({label:part.match(/^\s*(?:#{1,6}\s*)?((?:제\s*)?\d+\s*(?:[~～–-]\s*\d+\s*)?차시)[^\n]*/)?.[1],text:part})).filter(s=>s.label);
  if(sessions.length)return sessions.map((s,i)=>({id:`lesson-${i+1}`,label:s.label,sourceExcerpt:excerpts(s.text,1400)}));
  return [{id:'lesson-1',label:'원문 수업 활동',sourceExcerpt:excerpts(plan,1800)}];
}

export function retrieveFinalCases({plan='',layout,context={},feedback='',approved=[],students=[],transcript=[]}={}){
  const targets=finalEnrichmentTargets(plan,layout);
  const requests=unique([feedback,...approved.map(p=>p.revision)].flatMap(s=>String(s||'').split(/\n+/)).map(s=>s.trim()));
  const topic=excerpts(plan,550);
  const queries=[
    ...sample(requests,6).map(text=>({kind:'교사 수정 요청',query:`${text.slice(0,700)} ${context.subject||''} ${topic.slice(0,200)}`})),
    ...sample(targets,16).map(t=>({kind:t.label,query:t.sourceExcerpt})),
    {kind:'발문과 사고 과정',query:`${topic} 질문 발문 이유 근거 비교 설명 오개념`},
    {kind:'학생 참여 지원',query:`${topic.slice(0,300)} ${excerpts(students.map(s=>[s.priorKnowledge,s.participation,s.contextNote].filter(Boolean).join(' ')).join('\n'),350)} ${excerpts(transcript.filter(t=>t.role==='student'||t.studentId).map(t=>t.text).join('\n'),350)} 모둠 역할 참여 도움 단계`},
    {kind:'목표와 평가 연결',query:`${topic} 평가 관찰 산출물 기준 피드백 학습목표`}
  ];
  const ranked=queries.map(q=>({...q,sources:retrieveCases(context,q.query,3)}));
  const original=compact(plan);
  const pool=new Map();
  for(const q of ranked)q.sources.forEach((s,i)=>{
    const entry=pool.get(s.id)||{source:s,score:0,matchedFor:[]};
    entry.score+=1/(4+i);entry.matchedFor=unique([...entry.matchedFor,q.kind]);pool.set(s.id,entry);
  });
  const selected=[],seen=new Set(),perFile=new Map();let characters=0;
  const add=(s,pinned=false)=>{
    if(!s||seen.has(s.id)||selected.length>=12||characters+s.text.length>18000||(!pinned&&((perFile.get(s.file)||0)>=3||original.includes(compact(s.text)))))return false;
    seen.add(s.id);characters+=s.text.length;perFile.set(s.file,(perFile.get(s.file)||0)+1);
    selected.push({...s,matchedFor:pool.get(s.id)?.matchedFor||['교사가 승인한 사례']});return true;
  };
  // Keep the precise source a teacher discussed, then spread the remaining
  // budget over requests, later sessions, questioning, participation and assessment.
  for(const s of caseSources(approved.flatMap(p=>(p.caseReferences||[]).map(r=>r.sourceId))).slice(0,4))add(s,true);
  const lanes=[ranked.filter(q=>q.kind==='교사 수정 요청'),ranked.filter(q=>targets.some(t=>t.label===q.kind)),ranked.slice(-3)];
  for(let round=0;round<Math.max(...lanes.map(l=>l.length));round++)for(const lane of lanes){
    const q=lane[round];if(q)q.sources.some(s=>add(s));
  }
  for(const entry of [...pool.values()].sort((a,b)=>b.score-a.score))add(entry.source);
  return {lessonCases:selected,enrichmentTargets:targets};
}

export function finalPlanEvidence(result){
  return unique(String(result.revisedPlan||'').split(/\n+/).map(s=>s.trim()).filter(s=>compact(s).length>=4)).map((text,i)=>({id:`plan-${i+1}`,text}));
}

// A citation must be traceable in BOTH directions: a real source excerpt and
// a literal passage in the actual final lesson, not only an appendix/change log.
export function groundFinalCaseReferences(references,sources,result){
  const body=compact(result.revisedPlan),raw=Array.isArray(references)?references:[];
  return groundCaseReferences(raw,sources,6).flatMap(ref=>{
    const supplied=raw.find(r=>r.sourceId===ref.sourceId&&String(r.sourceQuote||'').trim()===ref.sourceQuote);
    const planQuote=String(supplied?.planQuote||'').trim();
    return planQuote.length>=12&&planQuote.length<=1000&&body.includes(compact(planQuote))&&ref.application.trim()?[{...ref,planQuote}]:[];
  });
}

export function enrichmentCoverage(review,targets,result,sources){
  const evidence=new Map(finalPlanEvidence(result).map(e=>[e.id,e.text])),issues=[];
  const checks=targets.map(target=>{
    const check=(review.enrichmentChecks||[]).find(c=>c.targetId===target.id);
    const quotes=(Array.isArray(check?.evidenceIds)?check.evidenceIds:[]).map(id=>evidence.get(id));
    const valid=Boolean(check?.reason?.trim())&&['enriched','preserved'].includes(check?.status)&&quotes.length>0&&quotes.every(Boolean);
    if(!valid)issues.push(`${target.label}: ${check?.status==='needs_revision'&&check.reason?check.reason:'교사가 바로 활용할 사례·발문·활동·확인 방법이 수업 본문에 구체적으로 반영됐는지 확인해 주세요. 원본 유지를 요청한 구간은 유지한 이유와 본문 근거를 확인해 주세요.'}`);
    return {targetId:target.id,label:target.label,status:valid?check.status:'needs_revision',reason:check?.reason||'',evidenceQuote:valid?quotes.join(' … '):''};
  });
  const references=groundFinalCaseReferences(result.caseReferences,sources,result);
  const raw=Array.isArray(result.caseReferences)?result.caseReferences:[];
  if(raw.length!==references.length)issues.push('참고 사례의 인용 문구와 이를 적용한 수업 본문을 다시 연결해 주세요. 실제 자료와 본문에 없는 출처·적용 설명은 제외해 주세요.');
  const rag=review.caseUse;
  if(!rag?.reason?.trim()||!['applied','not_applicable'].includes(rag?.status))issues.push(rag?.reason||'참고 사례가 실제 수업의 발문·활동·참여 지원·평가에 활용됐는지 확인해 주세요.');
  else if(rag.status==='applied'&&!references.length)issues.push('우수 사례를 적용했다고 판단했지만 실제 인용과 적용 본문이 연결되지 않았습니다. 출처와 수정한 수업 문구를 함께 제시해 주세요.');
  else if(rag.status==='not_applicable'&&raw.length)issues.push('사례를 활용하지 않았다는 검토와 출처 목록이 서로 다릅니다. 실제 반영된 내용을 기준으로 맞춰 주세요.');
  return {checks,references,issues};
}

export const FINAL_ENRICHMENT_INSTRUCTION=`
최종본은 원문의 문장을 다듬는 데서 끝내지 말고, 교사가 곧바로 수업할 수 있는 구체성으로 발전시키세요.
enrichmentTargets는 원문에서 확인한 차시/활동 구간입니다. 각 구간과 교사의 요청에 맞춰 lessonCases의 실제 수업 설계 방법을 적극 비교·선택하세요. matchedFor는 검색 단서이며 적합성이 검증됐다는 뜻은 아닙니다.
주제가 완전히 같은 사례가 없어도 질문을 단계화하는 방법, 비교할 자료의 구성, 모둠 역할 배분, 결과물 평가·피드백 같은 교수 방법을 현재 주제에 맞게 전환할 수 있습니다. 맞지 않는 자료를 억지로 인용하거나 자료 개수를 채우지 마세요.
수정 가능한 기존 활동을 다음의 실행 가능한 내용으로 정교화해 revisedPlan의 해당 차시·단계 본문에 넣으세요:
1. 실제로 소개할 상황이나 비교 사례와 학생이 관찰·판단할 차이. 가상의 상황·수치·학생 응답은 '수업용 가상 예시'로 명시하고 실제 사실이나 실제 학생 발화로 제시하지 않습니다.
2. 교사가 그대로 말할 수 있는 핵심 발문, 예상 가능한 반응/혼동, 이어지는 도움 발문.
3. 학생이 무엇을 어떤 순서로 하고 무엇을 남기는지(기존 활동의 산출물 또는 구두 응답)를 구체적으로 설명합니다.
4. 입력된 선행지식·소극적 참여·방해 행동 등에 맞는 참여 방법이나 도움을 현재 활동 안에 배치합니다. 모든 학생에게 같은 상투적인 지원을 붙이지 않습니다.
5. 목표 달성 여부를 무엇을 보고 확인하고 어떤 피드백으로 연결할지, 기존 평가를 관찰 가능한 표현으로 구체화합니다.
이는 새 활동을 무조건 추가하라는 뜻이 아닙니다. 기존 목표·차시·총시간·승인한 변경 범위 안에서 실행 방법을 풍부하게 쓰세요. 반복되는 내용은 한 번만 쓰고 해당 단계에 연결합니다. 교사가 '수정사항 없음/유지'로 지정한 항목은 수정하지 마세요. 답변하지 않은 체크리스트 질문을 변경 승인으로 해석하지 않습니다.
다른 사례의 도구·계정·준비물·데이터·기기 수량·성과를 현재 교실이 보유한 사실처럼 옮기지 마세요. 현재 도구로 실행 가능한 방법으로 바꾸고 근거 없는 준비물을 필수 조건으로 만들지 마세요. 초등 학년 수준에 맞게 난이도를 조정하세요.
caseReferences는 실제 적용한 사례만 최대 6개 반환하세요. sourceQuote는 제공된 자료의 정확한 연속 인용, application은 '어느 차시/단계에서 사례의 어떤 방법을 이 수업에 어떻게 바꾸어 적용했는지', planQuote는 revisedPlan에 실제로 작성한 적용 문장(12~1000자 그대로)입니다. 승인 제안에 출처가 있다는 이유만으로 최종본의 출처에 복사하지 마세요.
sessionExamples에는 실제 원문 차시/묶음별로 구체적 예시 하나 이상을 쓰고 teachingUse에 활용 시점·발문·학생이 할 일·확인 방법을 적으세요. 새 차시를 만들지 마세요. 본문에는 활동의 실행 방법을, 이 별도 항목에는 그때 활용할 상세 상황·예시를 담아 긴 내용을 중복하지 마세요. 변경 금지 항목은 예시로 우회하여 바꾸지 않습니다.
executionGuide는 화면과 PDF의 '수업 실행 상세 (추천 예시)' 영역입니다. 비워 두지 말고 원문 차시/묶음별 핵심 활동에 맞는 추천 예시를 작성하세요. session에는 실제 차시와 단계, situation에는 학생이 실제로 수행할 구체적 상황과 활동 순서, teacherPrompt에는 교사가 그대로 말할 수 있는 발문, expectedResponse에는 가능한 이해·혼동의 가상 학생 응답, followUp에는 그 응답에 이어질 도움 질문, participationSupport에는 설정된 학생별 참여 지원 방법, assessment에는 관찰할 증거와 이에 따른 피드백 문구를 모두 넣으세요. 항목당 1~3문장으로 충분하며 제목·시간·'내용 없음'만 적거나 sessionExamples를 그대로 복사하지 마세요. 제공된 lessonCases의 적합한 교수 방법을 현재 수업 안에서 구체화하고, 새로운 도구·차시·성과를 가정하지 마세요. 이 영역은 원문을 바꾸라는 지시가 아니라 실행을 돕는 선택 가능한 추천 예시입니다. 원문 유지 요청도 존중하세요. 실제 수업이나 교사 개입이 이미 진행되어 학생이 개선됐다고 쓰지 마세요. executionGuide는 revisedPlan에 중복하지 말고 별도 필드로만 반환하세요.
changeLog에는 '구체화함'만 쓰지 말고 원래 무엇이었고 어느 실행 방법/사례가 추가되어 어떻게 달라졌는지 간결히 적으세요.
`;

export const FINAL_ENRICHMENT_REVIEW_INSTRUCTION=`
추가로 우수 사례 활용과 수업의 구체성을 검토하세요. 검색 결과가 있다는 것만으로 사례가 적용됐다고 보지 마세요.
기존 활동을 구체화한 발문·도움말이나 '수업용 가상 예시'로 명시한 상황은 원문에 같은 문장이 없다는 이유만으로 근거 오류로 판정하지 마세요. 현재 교실의 실제 사실·보유 도구·실제 학생 반응을 꾸미거나 승인 범위를 바꾸는 경우와 구분하세요.
enrichmentChecks에 enrichmentTargets의 모든 id를 한 번씩 판정하세요. 각 차시의 핵심 활동에 실제 상황/예시, 교사의 구체적 발문, 학생의 실행/산출물, 필요한 참여 지원, 목표와 연결된 확인 방법이 적절히 포함되어 교사가 바로 사용할 수 있으면 enriched입니다. 해당 차시에서 무관한 항목을 억지로 요구하거나 모든 단계에 동일한 형식을 강요하지 마세요.
sessionExamples의 차시별 상세 예시와 활용법이 본문의 해당 활동과 연결되는지 확인하세요. 본문과 별도 사례의 내용·시간·사용 도구가 서로 다르거나, 변경할 차시의 예시가 없고 말만 구체화했다고 하면 needs_revision입니다. 유지하기로 한 차시에는 기존 예시만 보존해도 됩니다.
executionGuide의 추천 예시가 비어 있지 않고 수업 상황·교사 발문·예상 학생 반응·도움 질문·학생 참여 지원·배움 확인을 구체적으로 제시하는지 검토하세요. 실제 차시·활동·학년·도구와 연결되지 않거나 제목·시간만 채운 경우 issues에 구체적 보완 내용을 적으세요. 이 영역은 '추천 예시'로 표시되므로 원문에 같은 발문이 없다는 이유로 거부하지 마세요. 가상 응답을 이미 관찰한 사실이나 학습 효과로 단정하는 경우에는 수정하세요. 이 영역의 추천이 교사 요청 반영 근거가 되면 checks의 evidenceIds는 evidence 목록에서 선택할 수 있지만, 본문의 정교화를 판단하는 enrichmentChecks는 planEvidence만 사용하세요.
원본에 이미 충분한 내용이 있거나 교사가 해당 항목 유지를 요청했다면 preserved로 두고 구체적인 이유를 적으세요. '구체화한다/참여를 돕는다/평가한다'라는 선언이나 changeLog·출처·별도 사례 부록만 있고 실제 활동 본문이 빈약하면 needs_revision입니다.
evidenceIds는 planEvidence에서 실제 본문 문구만 선택하세요. 모든 enriched/preserved 판정에는 본문 근거와 이유가 필요합니다. 차시의 누락·시간 변경·새 도구의 무단 도입은 풍부한 사례로 상쇄되지 않습니다.
caseUse는 실제 자료의 방법을 현재 수업에 적합하게 적용하고 caseReferences의 sourceQuote, application, planQuote가 서로 맞으면 applied입니다. 주제·학년·자원 또는 교사의 유지 요청 때문에 참고할 방법이 적합하지 않으면 not_applicable과 구체적인 이유를 반환하세요. 자료가 적합한데 사용하지 않았거나 출처만 나열했다면 needs_revision으로 두고 어떤 방법을 어디에 구체화할지 설명하세요. 여러 적합한 방법을 조합할 수 있지만 최소 인용 개수를 강제하지 마세요.
issues에는 고칠 차시와 빠진 구체적 실행 내용을 명시하고, needs_revision이 하나라도 있으면 approved=false로 하세요. 단순히 더 좋은 아이디어가 떠올랐다는 이유로 재생성하지 마세요.
`;
