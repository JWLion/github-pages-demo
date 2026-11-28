// Generated from Rag/persona_creation.csv by scripts/build_persona.mjs.
export const PERSONA_CRITERIA = [
  {
    "id": "priorKnowledge",
    "category": "인지",
    "label": "선행지식(지식 상태)",
    "guidance": "해당 차시 지식 구성요소 목록 × 3상태 범주(숙달, 혼동, 미지). 상태별로 정해진 지시문으로 텍스트화해 입력",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "misconceptions",
    "category": "인지",
    "label": "혼동과 오개념",
    "guidance": "혼동 상태인 지식 구성요소마다 오개념 목록에서 범주 선택 + 대표 오답 풀이 텍스트 첨부. \"학생은 자기 답이 맞다고 믿는다\"는 지시 포함",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "achievement",
    "category": "인지",
    "label": "성취수준(학업 능력)",
    "guidance": "이진 라벨(상/하)로 입력하되, 선행지식 상태 분포와 모순되지 않도록 제약",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "bigFive",
    "category": "성격",
    "label": "Big Five",
    "guidance": "요인별 고/저 이진 → BF-TC 행동 서술 문장으로 변환해 입력. 원값(High/Low)은 넣지 않음",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "personality",
    "category": "성격",
    "label": "서술형 성격 특성",
    "guidance": "템플릿 슬롯의 형용사 2~3개. Big Five 서술과 모순되지 않는 형용사만 허용",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "motivation",
    "category": "동기, 정서",
    "label": "동기",
    "guidance": "특성당 3문항 5점 리커트로 저장 → LLM이 자연어 개요로 변환해 입력. 원 점수는 프롬프트에 넣지 않음. 같은 특성의 문항 간 차이는 1점 이내",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "goalCommitment",
    "category": "동기, 정서",
    "label": "목표 몰입",
    "guidance": "동기와 같은 방식. 동기와 반대 방향 설정은 피하거나 의도적일 때만 사용",
    "ask": false,
    "usage": "사용자 발화에서 detect, 시스템 프롬프트로 입력"
  },
  {
    "id": "selfEfficacy",
    "category": "동기, 정서",
    "label": "자기효능감 (신규)",
    "guidance": "동기와 같은 방식. 낮은 수준은 개요에 행동 서술을 명시",
    "ask": false,
    "usage": "사용자 발화에서 detect, 시스템 프롬프트로 입력"
  },
  {
    "id": "stress",
    "category": "동기, 정서",
    "label": "스트레스, 불안",
    "guidance": "동기와 같은 방식(학업 스트레스 3문항)",
    "ask": false,
    "usage": "사용자 발화에서 detect, 시스템 프롬프트로 입력"
  },
  {
    "id": "interest",
    "category": "동기, 정서",
    "label": "흥미, 학습 태도",
    "guidance": "이진 라벨 문장(관심 있음/관심 없음)",
    "ask": false,
    "usage": "사용자 발화에서 detect, 시스템 프롬프트로 입력"
  },
  {
    "id": "emotion",
    "category": "동기, 정서",
    "label": "정서 상태",
    "guidance": "시작 시점 정서만 서술 1문장으로 입력(문제 상황과 연결). 이후 정서는 입력하지 않고 매 턴 출력으로 생성",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "questionBehavior",
    "category": "행동",
    "label": "질문 행동",
    "guidance": "이진 범주(질문형/비질문형) + 역할 행동 서술 1문장",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "learningDifficulties",
    "category": "행동",
    "label": "문제행동과 학습 어려움",
    "guidance": "학습 어려움 영역 범주(인지, 메타인지, 사회, 정서)에서 선택 + 구체 상황과 원인 서사 1~2문장",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "languageStyle",
    "category": "의사소통",
    "label": "말투와 언어 스타일",
    "guidance": "규칙형 지시문. 대상별 격식(친구 비격식, 교사 격식), 어휘 수준, 이모지 사용 여부",
    "ask": false,
    "usage": "사용자 발화에서 detect, 시스템 프롬프트로 입력"
  },
  {
    "id": "name",
    "category": "배경",
    "label": "이름",
    "guidance": "다양한 이름-성별 목록에서 무작위 배정. 성격, 성취, 문제행동과 독립적으로 배정",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "gender",
    "category": "배경",
    "label": "성별",
    "guidance": "다양한 이름-성별 목록에서 무작위 배정. 성격, 성취, 문제행동과 독립적으로 배정",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "grade",
    "category": "배경",
    "label": "학년, 학업 단계",
    "guidance": "학교급·학년 범주",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "age",
    "category": "배경",
    "label": "나이",
    "guidance": "입력하지 않음. 학년으로 대체",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "major",
    "category": "배경",
    "label": "전공",
    "guidance": "대상이 대학생일 때만 범주로 입력",
    "ask": true,
    "usage": "해당 내용에 대한 설명이 없을 때 질문하기"
  },
  {
    "id": "family",
    "category": "배경",
    "label": "가족 배경",
    "guidance": "선택 입력. 문제 원인과 연결될 때만 서술 1문장",
    "ask": false,
    "usage": "사용자 발화에서 detect, 시스템 프롬프트로 입력"
  },
  {
    "id": "hobbies",
    "category": "배경",
    "label": "선호, 취미",
    "guidance": "선택 입력, 서술 1문장",
    "ask": false,
    "usage": "사용자 발화에서 detect, 시스템 프롬프트로 입력"
  },
  {
    "id": "knowledgeChange",
    "category": "동적 규칙",
    "label": "지식 상태 변화",
    "guidance": "매 턴 대화 기록으로 지식 구성요소 상태를 구조화 갱신 + 전이 조건은 자연어 규칙으로 명시(예: 반례나 추론 질문을 받은 뒤에만 혼동 → 숙달)",
    "ask": false,
    "usage": "사용자 발화에서 detect, 시스템 프롬프트로 입력"
  },
  {
    "id": "memory",
    "category": "동적 규칙",
    "label": "기억",
    "guidance": "회기 안에서 직전 상태 요약을 매 턴 재주입. 망각 모델은 적용하지 않음",
    "ask": false,
    "usage": "사용자 발화에서 detect, 시스템 프롬프트로 입력"
  }
];
