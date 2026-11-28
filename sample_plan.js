// 체험용 예시. 업로드한 원문을 대신하거나 자동 입력하는 자료가 아닙니다.
const title='차가운 컵 바깥의 물방울은 어디에서 왔을까요?';
const objective='차가운 컵의 물방울을 관찰하고 관찰한 사실과 자신의 생각을 구분하여 설명한다.';
const flow=[
  {label:'1차시',duration:'40분',steps:[
    {stage:'도입',content:'차가운 물이 담긴 투명한 컵을 보고 물방울이 생기는 곳을 예상한다.',tool:''},
    {stage:'전개',content:'모둠별로 차가운 물을 담은 컵과 실온의 물을 담은 컵을 관찰한다. 컵 안과 바깥의 변화를 그림과 글로 기록한다.',tool:'태블릿 카메라'},
    {stage:'마무리',content:'관찰한 사실 한 가지와 궁금한 점 한 가지를 나눈다.',tool:''}
  ]},
  {label:'2차시',duration:'40분',steps:[
    {stage:'도입',content:'이전 시간의 관찰 기록과 질문을 다시 살펴본다.',tool:''},
    {stage:'전개',content:'모둠별 기록을 비교하고 물방울이 어디에서 왔을지 토의한다. 교사의 설명을 듣고 자신의 생각을 다시 확인한다.',tool:'공유 게시판'},
    {stage:'마무리',content:'관찰한 사실을 근거로 물방울이 생긴 까닭을 설명하고, 아직 헷갈리는 점을 적는다.',tool:''}
  ]}
];
export const SAMPLE_LAYOUT={
  title,identity:{region:'',school:'',author:'',lessonTitle:title,schoolLevel:'초등학교',subject:'과학',unit:'물의 상태 변화',topic:'차가운 컵 바깥의 물방울 관찰',difficulty:'',lessonType:'관찰 탐구',method:'관찰, 모둠 토의, 설명',tools:'태블릿 카메라, 공유 게시판',sessions:'1~2차시',duration:'각 40분'},
  objectives:[{label:'학습 목표',text:objective}],
  evaluation:[{criterion:'관찰을 근거로 물방울에 대한 생각을 설명한다.',high:'두 컵의 관찰 결과를 비교하여 설명한다.',middle:'한 가지 관찰 결과를 근거로 설명한다.',low:'관찰한 변화를 말한다.'}],flow,notes:[]
};
export const SAMPLE_PLAN=`수업명: ${title}
학교급: 초등학교
교과: 과학
단원: 물의 상태 변화
주제: 차가운 컵 바깥의 물방울 관찰
수업 유형: 관찰 탐구
수업 방법: 관찰, 모둠 토의, 설명
활용할 AI 디지털 도구: 태블릿 카메라, 공유 게시판
학습 목표: ${objective}
평가 계획: ${SAMPLE_LAYOUT.evaluation[0].criterion}
상: ${SAMPLE_LAYOUT.evaluation[0].high}
중: ${SAMPLE_LAYOUT.evaluation[0].middle}
하: ${SAMPLE_LAYOUT.evaluation[0].low}
차시: 1~2차시
수업 시간: 각 40분
${flow.map(s=>`${s.label} · ${s.duration}\n${s.steps.map(t=>`${t.stage}: ${t.content}`).join('\n')}`).join('\n')}`;
