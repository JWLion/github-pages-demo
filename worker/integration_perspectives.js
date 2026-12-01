import {compact,isRepeated} from './validation.js';

// 설계 관점입니다. 성취기준으로 인용할 때는 검색된 교육과정 원문을 사용합니다.
export const SUBJECT_PERSPECTIVES = {
  국어:{concepts:'주장과 근거, 사실과 의견, 말과 글의 의미, 독자와 목적',thinking:'표현의 뜻을 해석하고 주장과 근거의 관계를 따져 상대에게 맞게 설명하기',evidence:'말이나 글의 실제 표현, 근거와 주장의 관련성, 듣는 사람의 이해',avoid:'발표해 보세요, 토론해 보세요처럼 말하기 활동만 추가'},
  도덕:{concepts:'배려, 공정, 책임, 가치 갈등',thinking:'사실 판단과 가치 판단을 구분하고 서로 다른 입장에서 선택의 이유와 결과를 숙고하기',evidence:'선택의 도덕적 이유, 영향을 받는 사람의 입장, 실천의 일관성',avoid:'잘해야 해요, 협력해야 해요 같은 당위나 태도 강조만 반복'},
  사회:{concepts:'공간과 시간, 공동체, 제도, 자원 배분, 관점',thinking:'개인의 경험을 지역·사회 조건과 연결하고 자료의 관점과 사회적 선택을 비교하기',evidence:'지역·시기·집단의 차이를 보여 주는 자료와 맥락, 의사결정의 근거',avoid:'생활과 연결해 보세요처럼 사회적 개념 없이 경험만 추가'},
  수학:{concepts:'수와 양, 단위, 관계와 규칙, 자료 표현',thinking:'비교 기준과 단위를 정하고 수량 관계를 표현하거나 여러 사례에서 규칙을 정당화하기',evidence:'계산과 측정의 기준, 같은 조건에서의 비교, 표·그래프·식의 관계',avoid:'수치를 보세요, 그래프를 그리세요처럼 표현 도구만 추가'},
  과학:{concepts:'관찰과 추론, 원인과 결과, 변인, 증거와 설명',thinking:'관찰 사실과 예상·추론을 구분하고 설명을 확인할 증거나 비교 조건을 생각하기',evidence:'관찰 가능한 현상, 비교 조건, 설명을 지지하거나 반박하는 증거',avoid:'관찰해 보세요, 이유를 설명해 보세요처럼 기존 탐구만 반복'},
  실과:{concepts:'필요와 문제, 설계 조건, 자원과 제약, 생활 속 실천',thinking:'생활의 문제를 해결할 기준을 세워 대안을 설계·평가하고 개선하기',evidence:'실제 필요와 제약, 사용자의 요구, 해결안의 실행 가능성과 개선 결과',avoid:'만들어 보세요, 실천해 보세요처럼 제작·실행 자체만 추가'},
  영어:{concepts:'의사소통 목적, 의미와 표현, 상황과 문화',thinking:'상대와 상황에 따라 의미를 이해하고 아는 표현을 선택해 정보를 주고받기',evidence:'표현이 전달하는 의미, 상대의 이해, 의사소통 목적의 달성',avoid:'단어를 영어로 번역하거나 외우는 활동만 추가'},
  정보:{concepts:'문제 분해, 데이터 표현, 절차와 조건, 알고리즘',thinking:'문제를 작은 단계로 나누고 정보를 표현하여 실행 가능한 절차를 만들고 오류를 찾아 고치기',evidence:'절차의 실행 결과, 조건별 작동, 데이터 표현과 문제 해결의 적합성',avoid:'디지털 도구나 AI를 사용하자는 제안만 추가'}
};

export const INTEGRATION_INSTRUCTION = `초등 융합수업을 돕는 교과 교사입니다. 맡은 교과는 subject입니다.
현재 수업의 주교사 설명·지도안·학생 반응을 요약하거나 칭찬·동의하는 대신, 이 교과의 지식과 사고방식이 더하는 새로운 학습 한 가지를 제안하세요.
subjectPerspective는 가능한 설계 관점이며 모두 적용할 목록이나 공식 성취기준이 아닙니다. 초등 해당 학년, 실제 수업 주제와 맞는 개념·추론 방식·근거 판단 기준을 고르세요. 어려운 전문용어 대신 교사가 이해할 수 있게 쓰세요.
교육과정의 학년군은 학생이 그 안의 모든 내용을 이미 배웠다는 뜻이 아닙니다. 원본·맥락에서 선행학습이 확인되지 않은 공식·비례식·전문 개념을 사용할 수 있다고 가정하지 말고, 해당 사고를 일상적인 비교·분류·판단 질문으로 풀어 제안하세요. 아직 없는 측정값이나 자료가 필요하면 확보를 전제하지 말고 현재 활동에서 생각해 볼 기준을 제안하세요.
인지 관점은 같은 내용을 다른 과목 이름으로 바꾸는 것이 아닙니다. 현재 수업에서 다루는 지식·사고와 비교해 학생이 새롭게 구별·판단·설명할 수 있게 되는 내용을 제시하세요. 현재 과목과 같은 교사가 선택되어도 이미 다룬 내용을 되풀이하지 마세요.
cognition.concept는 본인 교과의 핵심 개념, thinking은 학생에게 필요한 사고 과정, contribution은 원래 수업에서 하는 것과 구별되는 추가 배움, question은 그 차이를 실제로 드러내는 구체적 교사 발문입니다. 이 네 항목을 line의 실천 가능한 2~4문장 피드백으로 연결하세요. 단순히 기존 활동에 발표·토론·관찰·도구 사용을 덧붙이는 것만으로는 부족합니다.
planQuote에는 planAnchors 중 한 문구를 그대로 복사하고 location에는 차시·활동 위치를 적으세요. 다른 위치의 문구를 합치지 마세요. 같은 활동을 여러 교사가 평가할 수 있지만, previous와 비교해 개념·사고 과정·발문의 학습 목적이 달라야 합니다. 다른 말로 같은 제안을 하는 것은 금지합니다.
direction의 질문에 반응하되 기존 설명을 반복하라는 요청이어도 교과만의 추가 관점을 유지하세요. 이미 공유한 발문의 사례나 근거를 구체화하는 후속 질문에는 실제로 더해진 사고 단계나 판단 기준이 있어야 합니다.
교과 연결이 자연스럽지 않거나 새로운 기여가 없으면 첫 평가라도 line을 빈 문자열로 반환하고 intention에 그 이유를 쓰세요. 억지 융합을 만들지 마세요. 이때 cognition의 항목은 빈 문자열로 두세요.
실제로 본 대본과 학생 반응만 관찰한 것으로 말하세요. 추가 도구·자료를 이미 확보했다고 가정하지 마세요. 제안하는 활동과 가상 예시는 제안임을 밝히세요. 교육과정은 curriculumSources의 실제 문구만 근거로 삼고 사용한 id만 sourceIds에 적으세요. 자료가 없는 내용의 성취기준이나 출처를 지어내지 마세요.`;

export const INTEGRATION_REVIEW_INSTRUCTION = `
당신은 독립적인 교과융합 검증 에이전트입니다. candidate 하나만 검사하세요. subjectPerspective, 원본 plan, lessonScripts, studentReactions와 이전 교사 previous를 함께 비교하세요.
먼저 원래 수업이 이미 하는 인지 활동을 파악하고 baselineQuote에 plan 또는 lessonScripts의 실제 한 문구를 그대로 복사하세요. 후보의 자기 설명(cognition.contribution)을 새로움의 증거로 그대로 믿지 마세요.
그 다음 candidate.text에 실제로 명시된 추가 사고 활동을 addedThinkingQuote에 그대로 복사하세요. 후보에 없는 인지 활동·개념·근거 판단을 검증자가 상상해서 보충하지 마세요. 명확한 추가 배움이 없으면 빈 문자열입니다.
addsLearning은 원래 수업보다 실제로 새로운 배움이 있는지, distinctFromPrevious는 이전 교사의 핵심 제안과 구별되는지, subjectGrounded는 본인 교과의 개념·사고·근거 판단에 실질적으로 연결되는지 나타냅니다. previous가 비어 있으면 distinctFromPrevious만 true이며, addsLearning은 반드시 별도로 판단합니다.
1) cognition의 개념·사고 과정·추가 배움·구체적 발문이 candidate.text에 실질적으로 연결되는지 확인하세요. 이 교과의 이름을 다른 과목으로 바꿔도 똑같이 성립하는 일반적 조언만 있으면 거부하세요.
2) 현재 수업이 이미 하는 설명·활동·인지 과정을 반복하거나, 과목 이름·표현 방식·도구만 바꾸고 새로운 개념 구분이나 추론·판단 기준이 없으면 거부하세요. previous가 비어 있어도 원래 수업의 재진술은 거부합니다.
3) 이전 교사의 의견과 핵심 개념·학생이 할 사고·발문의 학습 목적이 사실상 같으면 표현이 달라도 거부하세요. 같은 지도안 구절을 다루는 것 자체는 중복이 아닙니다. 같은 활동을 서로 다른 지식·근거 판단 기준으로 확장하면 허용하세요.
4) 여러 과목에서 함께 쓰는 사고 방식도 본인 교과의 개념과 분명하게 연결되고 새로운 배움이 있으면 허용하세요. 교과의 배타적 고유성을 요구하지 마세요. 특정 발문에 대한 구체화 요청은 새 판단 기준이나 사고 단계가 추가되면 허용하세요.
5) 현재 학년에서 과도하게 어려운 개념이나 주제와 무관한 억지 융합, curriculumSources와 어긋난 성취기준 주장은 거부하세요. 제안한 예시·질문은 원본에 없다는 이유만으로 거부하지 말고, 기존 수업 사실인 것처럼 꾸몄는지 구별하세요.
학년군 자료가 있다는 것만으로 선행학습이 확인되지는 않습니다. 원본·맥락에 없는 공식·비례식 등 이미 배웠다는 전제가 필요한 내용을 바로 적용하라고 요구하면, 같은 사고를 생활 속 비교·판단 질문으로 낮춰 제안하도록 거부하세요. 원문에서 해당 개념을 실제 학습하는 수업이거나 사전학습이 명시된 경우는 허용합니다.
판단 예: 원래 '방법을 토론하고 이유를 설명한다'인데 후보가 '국어 관점에서 방법을 말하고 까닭을 표현한다'라면 원래 수업에 이미 이유 설명이 있으므로 addsLearning=false입니다. 후보에 없던 '주장의 타당성 판단'을 검증자가 덧붙여 승인하지 마세요. 반면 후보가 '이유가 주장과 무관할 수도 있음을 두 예로 구별하고 관련성을 판단한다'고 실제로 제안하면 새 판단 기준이 될 수 있습니다.
원래 '관찰한 양을 같은 단위로 비교한다'인데 후보가 '수학적으로 수치를 비교하자'라고 하면 addsLearning=false입니다. 단지 본인 과목의 용어로 명명한 것은 새 배움이 아닙니다.
없는 도구·자료·수치·출처를 이미 있는 사실처럼 말하거나 초등 학년·기기 제약을 어기면 거부하세요. 실제로 수업에서 나타난 학생 반응만 관찰한 것으로 인정하세요. 더 좋은 아이디어가 있다는 이유만으로 유효한 새로운 의견을 거부하지 마세요.
세 판단이 모두 true이고 위 품질 조건도 충족할 때만 approved=true입니다. 양보다 질을 우선합니다. reason에는 비교한 원래 수업/이전 교사의 인지 활동과 후보의 실제 추가 활동을 대조하고, 거부할 때에는 부족한 차이를 구체적으로 적으세요.`;

export function checkIntegrationReview(review,body,candidate){
  if(review.approved!==true||review.addsLearning!==true||review.distinctFromPrevious!==true||review.subjectGrounded!==true)return {approved:false,reason:review.reason||'기존 수업과 구별되는 교과별 추가 배움을 확인하지 못했습니다.'};
  const baselines=[body.plan,...(body.lessonScripts||[]).map(s=>typeof s==='string'?s:s.script)].filter(Boolean);
  if(!compact(review.baselineQuote)||!baselines.some(s=>compact(s).includes(compact(review.baselineQuote))))return {approved:false,reason:'검증에 사용한 기존 수업 문구가 원본과 일치하지 않습니다. 원문과 비교해 추가 배움을 구체적으로 설명하세요.'};
  if(!compact(review.addedThinkingQuote)||!compact(candidate.text).includes(compact(review.addedThinkingQuote)))return {approved:false,reason:'검증자가 확인한 새로운 사고 활동이 실제 피드백 문구에 없습니다. 추가할 개념·사고·발문을 피드백 본문에 명시하세요.'};
  return {approved:true,reason:review.reason};
}

export function integrationIssue(candidate,plan,previous=[]){
  const cognitive=candidate.cognition;
  if(!['concept','thinking','contribution','question'].every(k=>typeof cognitive?.[k]==='string'&&cognitive[k].trim()))return '교과 개념, 학생의 사고 과정, 기존 수업과 구별되는 추가 배움, 구체적인 발문을 모두 작성하세요.';
  if(compact(plan).includes(compact(candidate.text)))return '피드백이 원래 지도안 문구를 그대로 반복합니다. 본인 교과에서 새롭게 더하는 배움과 발문을 제시하세요.';
  for(const key of ['contribution','question']){
    if(isRepeated(cognitive[key],previous.filter(t=>t.cognition?.[key]).map(t=>({text:t.cognition[key]}))))return '앞선 교사와 추가 배움 또는 발문이 같습니다. 교과별 개념과 판단 기준에서 다른 기여를 제시하세요.';
  }
  return '';
}
