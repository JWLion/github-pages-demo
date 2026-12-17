import {EXECUTION_GUIDE_FIELDS} from '../execution_guide.js';
export const compact=value=>String(value||'').replace(/\s+/g,'');
const toolPattern=/태블릿|태블렛|노트북|컴퓨터|크롬북|스마트폰|패들렛|캔바|유튜브|구글|챗GPT|ChatGPT|프로젝터|전자칠판|활동지|학습지|색연필|색종이|가위|온도계|현미경|실험키트|티처블\s*머신|엔트리/gi;
const digital=/태블릿|태블렛|노트북|컴퓨터|크롬북|스마트폰|패들렛|캔바|유튜브|구글|챗GPT|ChatGPT|프로젝터|전자칠판|티처블|엔트리/i;
export function teachingEvidence(plan,context={},point={}){
  const quote=point.quote&&compact(plan).includes(compact(point.quote))?point.quote:plan.slice(0,1800);
  const source=[plan,context.resources||'',context.devices||'',context.wifi||''].join('\n');
  const allowedTools=[...new Set(source.match(toolPattern)||[])].filter(t=>context.devices!=='기기 없음'||!digital.test(t));
  return {sceneQuote:quote,allowedTools,devices:context.devices||'미지정',wifi:context.wifi||'미지정',resources:context.resources||'미지정',rule:'미지정 자원은 확보된 것으로 가정하지 않는다. AI 융합수업 지도안에 있는 도구도 교사가 사용 불가라고 했다면 사용하지 않는다.'};
}
export function unsupportedTools(script,evidence){return [...new Set(String(script).match(toolPattern)||[])].filter(t=>!evidence.allowedTools.some(a=>compact(a).toLowerCase()===compact(t).toLowerCase()));}
export function isRepeated(text,history=[]){
  const value=compact(text).replace(/[^가-힣a-z0-9]/gi,'').toLowerCase();if(!value)return true;
  const grams=t=>new Set(Array.from({length:Math.max(0,t.length-2)},(_,i)=>t.slice(i,i+3)));
  const a=grams(value);
  return history.some(turn=>{const old=compact(turn.text).replace(/[^가-힣a-z0-9]/gi,'').toLowerCase();if(value===old)return true;if(Math.min(value.length,old.length)<20)return false;const b=grams(old);return [...a].filter(x=>b.has(x)).length/Math.max(1,a.size+b.size-[...a].filter(x=>b.has(x)).length)>.7;});
}
export function revisionRequirements(feedback,approved=[],priorities=''){
  const requests=[];
  for(const [source,text] of [['교사 피드백',feedback],['교사 원칙',priorities],...approved.map((p,i)=>[`승인 제안 ${i+1}`,p.revision])]){
    for(const part of String(text||'').split(/\n+|(?<=[.!?。])\s+/).map(s=>s.trim()).filter(Boolean))requests.push({id:`request-${requests.length+1}`,source,text:part});
  }
  return requests;
}
export function finalEvidence(result){
  const lines=[...String(result.revisedPlan||'').split(/\n+/),...(result.sessionExamples||[]).flatMap(e=>[e.example,e.teachingUse]),...(result.executionGuide||[]).flatMap(e=>Object.keys(EXECUTION_GUIDE_FIELDS).map(key=>e[key]))].map(s=>String(s||'').trim()).filter(s=>compact(s).length>=4);
  return [...new Set(lines)].map((text,i)=>({id:`e${i+1}`,text}));
}
const totalMinutes=text=>String(text||'').match(/(?:전체|총)\s*(?:수업\s*)?시간(?:을|은|이|:|：|\s)*(?:정확히\s*)?(\d+)\s*분/);
export function explicitRequestConflicts(requirements){
  const feedback=requirements.filter(r=>r.source==='교사 피드백');
  const text=feedback.map(r=>r.text).join(' ');
  // Only enforce explicit simultaneous constraints for the same lesson. A later
  // correction, alternative, or separately numbered lesson is not a conflict.
  if(!/동시에|동일한\s*수업/.test(text)||!/(?:모두|둘\s*다|두\s*(?:시간\s*)?조건)[^.]*?(?:충족|유지|반영)/.test(text)||/\d+\s*차시|예를\s*들|가정|만약/.test(text))return [];
  const minutes=[...new Set(feedback.map(r=>totalMinutes(r.text)?.[1]).filter(Boolean))];
  return minutes.length>1?[`같은 수업의 전체 시간을 ${minutes.join('분과 ')}분으로 동시에 맞출 수 없습니다. 적용할 수업 시간 하나를 정해 피드백을 수정해 주세요.`]:[];
}
// Check explicit "within this stage" durations independently of the LLM verdict.
// Scope to unambiguous stage headings/table rows; multiple lessons need semantic review.
export function explicitTimingIssues(result,requirements){
  const plan=String(result.revisedPlan||'').replace(/\*\*/g,''),issues=[];
  for(const request of requirements){
    const expected=request.text.match(/(도입|전개|정리)(?:\s*단계)?\s*(\d+)\s*분\s*중/);
    if(!expected)continue;
    const pattern=new RegExp('(?:^|\\n)\\s*(?:#{1,6}\\s*|[|*-]\\s*)?'+expected[1]+'(?:\\s*단계)?\\s*(?:[|:：-]|\\()?\\s*(?:약\\s*)?(\\d+)\\s*분','g');
    const times=[...new Set([...plan.matchAll(pattern)].map(m=>Number(m[1])))];
    if(times.length===1&&times[0]!==Number(expected[2]))issues.push(`${request.id}: ${expected[1]} ${expected[2]}분 안의 활동을 요청했지만 결과는 ${times[0]}분입니다. 전체 시간에 활동 시간을 더하지 말고 해당 단계 안에 포함하세요.`);
  }
  return issues;
}
export function checkCoverage(review,requirements,result){
  const evidence=finalEvidence(result);
  const target=compact(evidence.map(e=>e.text).join('\n'));
  return requirements.map(r=>{
    const check=review.checks?.find(c=>c.requestId===r.id);
    const quotes=Array.isArray(check?.evidenceIds)?check.evidenceIds.map(id=>evidence.find(e=>e.id===id)?.text):[];
    const reflected=check?.status==='reflected'&&Boolean(check.reason?.trim())&&quotes.length>0&&quotes.every(q=>compact(q).length>=4&&target.includes(compact(q)));
    const notApplicable=check?.status==='not_applicable'&&r.source==='교사 피드백'&&Boolean(check.reason)&&!/[주해]세요|바꾸|추가|유지|반영|제외|수정|해야|하지\s*않|하지\s*말|원해|싶/.test(r.text);
    return {...r,reflected,notApplicable,evidenceQuote:reflected?quotes.join(' … '):'',reason:check?.status==='reflected'&&!reflected?'검증 결과의 근거가 실제 본문과 일치하지 않습니다.':check?.reason||'반영 근거를 확인하지 못했습니다.'};
  });
}
const BASE_DIALOGUE_REVIEW_INSTRUCTION='독립적인 대화 품질 검증 에이전트입니다. 평가 대상은 candidate 하나뿐입니다. previous나 studentReactions 자체의 부족함을 candidate의 문제로 오인하지 마세요. candidate.role=student는 수업에 대한 가상 학생 반응이며, role=teacher는 교사를 돕는 교과융합 개선 제안입니다. candidate가 previous의 발언과 의미상 중복·반복인지, 현재 수업과 교사 개입에 구체적으로 반응하는지, 페르소나/교과 관점에 부합하는지 검토하세요. previous가 비어 있으면 반복이라고 판정할 수 없습니다. lessonScript의 설명을 자신의 말로 이해하거나 질문하는 것은 정상적인 학습 반응입니다. 이해 확인·의견·질문·오개념 중 새 학습 신호가 하나 있으면 충분하며 억지로 모두 요구하지 마세요. 교과 교사가 아직 안 한 발문이나 활동을 권고하는 것은 허용하되 이미 수행했거나 도구를 보유한 사실로 꾸미면 거부하세요. 앞선 반응을 바꿔 말했을 뿐이거나, 수업 맥락과 무관하거나, 없는 자료·도구·수치·출처를 사실처럼 말한 구체적인 문제만 approved=false로 판정하고 reason에 해당 발언을 인용하세요. requiredBehaviorCues가 있으면 candidate.text에 그중 한 가지 행동이 실제 대사나 괄호 행동으로 나타나는지 확인하세요. meta에만 행동을 썼거나, 모범 답변·학습 질문만 하고 선택한 행동이 전혀 드러나지 않으면 거부하세요. 이후 교사 개입으로 학생 반응이 변하는 것은 허용합니다. 학생 페르소나에 떠들기·친구 방해·수업과 관련 없는 이야기 등의 행동이 명시되어 있으면 그 행동을 표현한 발화나 짧은 행동 묘사는 탐색 대상입니다. 학습 내용과 무관하다는 이유만으로 거부하거나 모범 답변으로 고치라고 요구하지 마세요. 해당 행동 설정이나 교사의 개입과의 연결이 없는 임의 발언, 같은 말을 그대로 반복하는 경우는 기존 기준으로 검사하세요. 학생 설정의 오개념은 성찰 대상이므로 사실 오류라는 이유만으로 막지 마세요. 별도의 더 좋은 아이디어가 있다는 이유로 유효한 피드백을 거부하지 마세요. 지정된 응답 형식의 모든 판단 항목과 간결한 reason을 반환하세요. 양보다 질을 우선합니다.';

export const DIALOGUE_REVIEW_INSTRUCTION=BASE_DIALOGUE_REVIEW_INSTRUCTION+`
추가 검증 기준: candidate.kind=classroom인 teacher는 교과 평가가 아니라 가상 주교사의 실제 수업 발화다. direction을 수업 대사로 구체화하고 선택된 학생에게 말하는지 검사한다. interactionMode=direct인 학생은 최신 intervention.text(실제 선생님의 말)에 구체적으로 반응해야 하며, 가상교사 발화를 꾸미거나 사용자 말을 못 들은 듯 원래 질문을 반복하면 거부한다. direct 응답에 반드시 새 질문을 붙일 필요는 없다. interactionMode=guide인 학생은 운영 지시 자체가 아니라 직전 가상교사의 말에 반응해야 한다. askedQuestions와 previous에서 이미 묻거나 답을 들은 질문을 말만 바꿔 다시 하는 경우도 거부한다. 동일한 뜻인지 판단하되 전혀 다른 관찰이나 구체적인 새 오개념은 허용한다. 비협조적인 행동을 표현할 때 행동 묘사는 반드시 (괄호)로 표시한다. 비협조적인 학생이 교사 개입도 없이 갑자기 완벽히 협조하거나, 괄호 행동 없이 signal에만 행동을 설명하면 수정하도록 한다. 교사 개입 후에는 그 개입과 기존 성향에 맞는 점진적인 변화를 허용한다. 검토에서 탈락한 대사는 사용자에게 보여주지 않는다.
interactionReview 응답에서는 followsIntervention(개입에 구체적으로 반응했는가), nonRepetitive(같은 뜻의 질문·답을 반복하지 않는가), personaConsistent(입력한 특성과 학습 이력을 따르는가)를 각각 독립적으로 판정한다. 하나라도 false면 approved=false다. candidate.kind=classroom이면 direction의 요청을 빠짐없이 대조한다. 의미상 좋은 수업 발문이라는 이유로 요청에서 빠진 조건을 눈감아 주지 않는다. 가상 주교사는 direction의 세부 조건도 모두 지켜야 한다. 예를 들어 문장 틀을 요청했으면 실제 사용할 문장 틀이 대사 안에 있어야 하고, 한 번에 하나만 질문하라고 했으면 두 질문을 하면 안 된다. 이미 학생이 답한 사실을 다시 묻는 것도 반복이다. 학생은 반드시 정답이나 순응적인 대답을 할 필요는 없고, 직접 개입을 듣고 보인 혼동·저항도 followsIntervention=true일 수 있다. 다만 선행지식 하인 학생이 수업에서 배우지도 않은 전문 원리를 갑자기 유창하게 설명하면 personaConsistent=false다.`;
