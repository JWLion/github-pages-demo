# 초등 수업연구실 · 실제 AI 체험판

기존 연구 DB 버전은 그대로 두고 만든 배포용 체험판입니다. GitHub Pages는 웹 화면을 제공하고, Cloudflare Worker가 OpenAI API 키를 숨긴 채 AI 요청을 처리합니다. **GitHub Pages에 폴더만 올리면 실제 AI 기능은 작동하지 않습니다.** Worker도 한 번 배포해야 합니다.

## 실제로 동작하는 기능

### 초등 전용 자료와 우수 사례 기반 제안 (2026-11-28)

- 대상은 **초등학교 1~6학년**입니다. 학년 입력, 학생 페르소나, AI 안내와 체험용 예시 계획서를 초등 수업에 맞췄습니다. 명시된 다른 학교급 계획서는 초등 계획서를 요청하는 안내를 표시합니다. 원문에 없는 내용을 초안에 보충하지 않습니다.
- 교육과정은 `_초등.pdf` 7개와 정보교육학회 자료 중 초등 부분만 검색합니다. 이전 전체 교육과정과 유아·중고등 내용은 검색 자료에서 제외합니다.
- `Rag/우수 수업지도안`의 PDF 97개와 Word 3개에서 수업 목표·활동·평가·성찰 발췌를 추출했습니다. **6단계 AI 제안과 제안 토론**에서 학년·교과·피드백에 맞는 발췌를 찾아 참고합니다. 모든 사례가 매번 사용되지는 않으며, 적합한 내용이 없으면 참고 사례를 붙이지 않습니다.
- **참고한 초등 우수 수업사례**를 펼치면 자료명, PDF 쪽수 또는 Word 본문 문단 위치, 확인된 원문 인용, 현재 수업에 적용할 AI 제안을 볼 수 있습니다. 다른 교사의 수업 여건이나 성과를 현재 교사의 사실로 옮기지 않습니다. 토론의 변경안은 교사가 확인한 뒤 제안에 반영되고, 최종안에는 승인된 제안의 출처만 함께 표시·다운로드됩니다.
- 용량이 큰 사례 원본과 `Rag/Old`는 그대로 로컬에 보관하고 Git 게시 대상에서는 제외했습니다. 배포에는 `worker/case_data.js`의 발췌·검색 색인과 `scripts/case_manifest.json`의 파일 목록을 포함합니다. 원본 파일 다운로드 링크 대신 발췌와 위치를 표시합니다. 교사의 업로드 문서·대화를 새로 저장하는 기능은 추가하지 않았습니다.

자료를 다시 바꿀 때는 교육과정은 `python scripts/build_curriculum.py`, 우수 사례는 `python scripts/build_cases.py`로 검색 자료를 갱신하세요(`pypdf`, `pypdfium2` 필요). `.rag-cache`는 제공된 참고 자료의 추출 캐시이며 Git에 올라가지 않습니다. 일반 배포에는 Python이 필요하지 않습니다. `scripts/live-cases.mjs`는 가상 초등 수업으로 실제 제안·토론·최종안의 사례 인용을 확인하는 선택적 검사입니다(API 비용 발생). **현재 주소·접속 코드·API 키 설정은 그대로** 두고 변경 파일을 커밋·푸시한 뒤 GitHub Pages와 Cloudflare의 배포 완료를 확인하세요.

### 학생 특성 면담과 먼저 듣는 가상 수업 (2026-11-28)

- `Rag/persona_creation.csv`를 기준으로, 초등 수업에 해당하지 않는 전공 항목을 제외한 22개 항목을 사용합니다. 사전지식·오개념·성취수준, 성격, 동기·정서, 질문·학습 어려움, 말투, 배경, 지식 변화·기억을 학생별 **학생 특성 자세히 설정**에서 적을 수 있습니다. 나이는 CSV 기준대로 학년으로 대신합니다. 입력은 교사의 서술을 받는 형태이며 심리검사나 점수 산출 도구가 아닙니다.
- **이 학생의 부족한 정보 질문받기**를 누르면 해당 학생에 대한 질문을 2~3개씩 받습니다. 말하기·텍스트·녹음 파일 답변을 해당 학생의 세부 항목에만 반영하며 원문 인용을 검사합니다. 이미 입력한 특성은 보존합니다. **학급 전체 대화로 돌아가기**로 일반 맥락 면담을 재개합니다. 미입력 특성을 임의 생성하지 않으며 가상 이름을 정하지 않으면 “가상 학생 N”을 사용합니다.
- 시뮬레이션 시작 시 선택한 지도안 구간과 주교사의 교수법으로 약 3분 대본을 만들고 OpenAI 음성으로 읽습니다. 실제 음성의 전사 대본을 함께 표시합니다. **정지 / 수업 이어 듣기**로 제어하며, 자동 재생이 제한되면 버튼을 눌러 시작합니다. 음성 준비 실패 시 대화를 시작하지 않고 다시 시도할 수 있습니다. 실제 재생 시간은 대본과 말하기 속도에 따라 달라집니다.
- 음성을 끝까지 들은 후에만 교과 교사와 학생이 반응합니다. 모든 에이전트가 실제 읽은 대본을 공유하며, 교과 교사는 교과별 교육과정 근거를 참고합니다. 학생별 이해 상태·정서·직전 대화 요약을 다음 발화에 전달합니다. 재시작할 때 초기화합니다. 마스터 채팅은 음성 수업 중에도 입력할 수 있고 완료 후 반응에 반영됩니다. 속도바는 후속 대화의 표시 간격을 조절합니다.
- 음성 생성은 기존 `OPENAI_API_KEY`로 `gpt-audio-1.5`를 사용합니다([공식 음성 API 안내](https://developers.openai.com/api/docs/guides/audio-chat-completions)). 필요하면 Worker의 `OPENAI_SPEECH_MODEL`로 호환 모델을 지정할 수 있습니다. 별도 키는 필요 없습니다. 음성과 상태는 메모리에서만 처리하고 `store:false`로 요청합니다. 앱의 미저장이 OpenAI 측 보관 정책까지 없애지는 않습니다.
- 현재 Rag 최상위의 초등용 교육과정 PDF 7개와 정보교육학회 PDF를 다시 색인했습니다. Old 폴더와 중·고등 및 유아 내용은 교육과정 검색 대상에서 제외합니다. 우수 수업지도안은 아래 설명처럼 별도 사례 검색 자료로 사용합니다.

CSV를 바꾸면 `node scripts/build_persona.mjs`로 `persona_catalog.js`를 다시 생성하세요. 일반 배포에서는 재생성할 필요 없습니다. 새 파일과 변경된 `worker/curriculum_data.js`를 함께 커밋·푸시해야 합니다. 기존 GitHub/Cloudflare 주소와 접속 코드는 유지됩니다. Worker 배포 완료 후, 열려 있는 로컬 미리보기 창은 종료하고 `start-preview.cmd`를 다시 실행하세요.

검사: `node --test worker/*.test.mjs`, `node scripts/ui-smoke.cjs`(Playwright/Chrome 필요). `scripts/live-persona-lesson.mjs`는 가상 예제로 실제 면담·대본·음성·후속 대화를 검사하는 선택적 실행이며 API 비용이 발생합니다. API 키는 환경변수 또는 저장소 밖의 파일 경로로 전달합니다.

### 대화로 맥락 채우기와 교과 교사 (2026-11-27)

- Step 2의 **[음성모드]**에서 **대화 시작**을 누르면 부족한 맥락을 묻습니다. 대화를 열기만 해서는 값을 채우지 않습니다. 왼쪽 **말로 답하기**, 오른쪽 **보내고 자동 채우기**, 또는 **녹음 파일 업로드**를 사용할 수 있습니다. MP3/M4A/MP4/WAV/WEBM/OGG/FLAC, 최대 8MB입니다. 마이크는 3분에 자동 종료됩니다.
- 기본정보·환경·교수법·학생 특성은 **교사가 직접 말하거나 입력한 내용만** 근거로 채웁니다. 맥락 자동 입력 요청에는 계획서를 전달하지 않으며, 계획서·AI의 이전 답변·추측을 근거로 새 값을 넣지 않습니다. 새 발화의 인용과 입력값을 함께 검사하며, 환경 선택지는 명확한 설명이 있을 때만 분류합니다. 기존 수동 입력은 변경된 항목 외에는 보존합니다. 전사 원문과 자동 입력 근거를 확인하고 직접 수정한 다음, 하단의 **검토했습니다**를 선택하면 **주의 지점 탐색하기**로 진행합니다.
- 03의 주교사는 사용자입니다. 국어·도덕·사회·수학·과학·실과·영어·정보 교사를 여러 명 선택할 수 있습니다. 선택한 교사는 각자의 교과 관점에서 융합 활동을 제안하고, 학생은 그 발화를 함께 참고해 반응합니다.
- `Rag`의 8개 PDF를 문서·PDF 쪽수별로 추출한 `worker/curriculum_data.js`와 검색 색인을 Worker에 포함했습니다. 실과/정보 합본은 교과 구간을 분리하고, 정보교육학회 스캔 문서는 `Rag/ocr`의 전사 자료도 사용합니다. 모델을 새로 훈련하는 방식이 아닌 **자료 검색 후 관련 구절을 프롬프트에 제공하는 RAG**입니다. 교과와 학년을 고려한 키워드 검색이므로 관련 자료를 모두 찾아낸다는 보장은 없습니다.
- 교과 교사의 말풍선 아래 **참고한 교육과정**에서 근거 구절과 원본 PDF를 확인할 수 있습니다. 쪽수는 PDF 파일의 물리적 쪽수입니다. OCR 자료에는 전사 오류가 있을 수 있으며 화면에서 구분해 표시합니다.
- 별도 DB·벡터 저장소·추가 Secret은 필요하지 않습니다. 기존 GitHub Pages 주소, Worker 이름, `OPENAI_API_KEY`, `DEMO_ACCESS_CODE`를 계속 사용합니다. 새 코드와 생성된 검색 자료, `Rag`의 초등 교육과정 파일을 함께 커밋하고 푸시하면 기존 배포 연결이 반영합니다. 용량이 큰 우수 사례 원본과 Old 폴더는 게시 대상에서 제외합니다.

자료를 교체했을 때만 `python scripts/build_curriculum.py`로 색인을 다시 생성하세요(`pypdf` 필요). 스캔 PDF 재전사는 `scripts/ocr_curriculum.py`를 사용하며 OpenAI 비용이 발생합니다(`pypdf`, `pypdfium2`, `Pillow` 필요). API 키는 환경변수나 저장소 밖의 파일로 전달하고 커밋하지 마세요. 일반 배포에는 Python 실행이 필요 없습니다.

검사: `node --test worker/*.test.mjs`. `scripts/ui-smoke.cjs`는 Playwright/Chrome으로 AI 응답을 모의해 브라우저 흐름을 확인합니다. `scripts/live-smoke.mjs`는 가상 예시로 실제 API를 호출하는 선택적 검사이며 API 비용이 발생합니다.

### 기본 흐름

1. AIEDAP 계획서 PDF 또는 DOCX를 그대로 올려 실제 내용을 읽고, 원문에서 확인된 문구만 초안 표에 정리합니다. TXT·MD도 지원합니다.
   스캔 PDF의 글자 읽기는 오류가 있을 수 있으므로 왼쪽의 **원본 PDF**와 **추출 텍스트**를 확인하세요.
2. 교사와 최대 8명의 가상 학생 페르소나를 설정합니다.
3. AI가 주의 지점을 제시하고, 교사가 직접 탐색 지점을 추가할 수 있습니다.
4. 주교사의 약 3분 음성 수업과 대본을 먼저 확인한 뒤, 교과 교사와 학생별 에이전트가 실제 OpenAI API로 반응합니다. 재생·정지, 대화 속도, 마스터 채팅을 사용할 수 있습니다.
   비용이 계속 발생하지 않도록 다른 탭으로 이동하면 재생이 자동으로 멈춥니다.
5. 마이크 음성을 OpenAI가 전사하고, 원문에 근거한 피드백 항목을 만들며, 교사가 직접 수정합니다.
6. AI 제안을 개별 선택·수정·보류하고, 선택한 제안을 AI와 토론한 뒤 교사 확인으로 반영합니다.
7. 교사 피드백과 승인한 제안만 반영한 최종 계획서, 차시별 사례, 학생 페르소나별 예상 의견을 확인하고 내려받습니다.

예시 계획서 버튼도 남겨 두었습니다. 이 버튼을 사용해도 **2단계부터는 실제 AI API**가 동작합니다.

## 저장 범위

- 앱은 교사의 문서·녹음 파일·대화·연구 로그를 DB나 파일로 저장하지 않습니다. 작업 상태와 접속 코드는 현재 열린 브라우저 탭의 메모리에만 있으며 새로고침하면 사라집니다.
- Worker는 문서와 음성을 요청 처리 중 메모리에서만 사용합니다. 녹음 파일은 전사 응답 뒤 브라우저 메모리에서도 버립니다. 서버 코드에 파일 쓰기나 데이터베이스가 없습니다.
- OpenAI API에는 분석에 필요한 문서·대화·음성이 전송됩니다. Responses 요청에는 `store: false`를 설정했지만, 이것이 OpenAI 측의 모든 보관을 없애지는 않습니다. 기본 남용 방지 로그에 일부 내용이 최대 30일 남을 수 있습니다. **민감한 학생 실명·개인정보가 들어간 문서는 올리지 마세요.** [OpenAI 데이터 관리 안내](https://developers.openai.com/api/docs/guides/your-data)
- 실제 API 사용량에 따른 비용이 발생합니다. 공유 전에 OpenAI 프로젝트의 사용 한도를 설정하는 편이 좋습니다.

## 게시 방법 · 명령어 없이 진행

GitHub 계정과 Cloudflare 계정이 필요합니다. **먼저 GitHub 저장소를 만들고, 이어서 같은 저장소를 Cloudflare에 연결**합니다.

1. [wrangler.toml](./wrangler.toml)의 `ALLOWED_ORIGINS`에서 `YOUR-GITHUB-NAME`을 실제 GitHub 사용자 이름으로 바꿉니다. 예를 들어 `https://hongj.github.io,http://127.0.0.1:3002`처럼 **저장소 이름과 경로를 제외한 주소**를 입력합니다. `name = "lesson-lab-demo-api"`는 그대로 둡니다.
2. GitHub에서 새 저장소를 만듭니다. 예: `lesson-lab-demo`. 이 `github-pages-demo` **폴더 안의 파일 전체**를 저장소 최상위에 올립니다. 저장소를 열었을 때 `index.html`과 `wrangler.toml`이 바로 보여야 합니다. 상위 프로젝트의 `api chatgpt API key.txt`나 `data` 폴더는 올리지 않습니다.
3. GitHub 저장소의 **Settings → Pages → Build and deployment**에서 **Deploy from a branch**, **main / (root)**, **Save**를 선택합니다. 이때 페이지가 열려도 아직 AI 기능은 연결 전입니다.
4. Cloudflare 대시보드의 **Workers & Pages → Create application → GitHub**에서 방금 만든 저장소를 선택합니다. Worker 이름은 `lesson-lab-demo-api`, 루트 디렉터리는 저장소 최상위로 두고 **Save and Deploy**를 누릅니다. 완료 뒤 `https://...workers.dev` 주소를 확인합니다.
5. Cloudflare에서 방금 만든 Worker의 **Settings → Variables and Secrets → Add**로 이동합니다. 유형을 **Secret**으로 선택해 `OPENAI_API_KEY`에 OpenAI API 키를 넣습니다. 같은 방식으로 `DEMO_ACCESS_CODE`에 **임의의 16자 이상 팀 접속 코드**를 넣습니다. 이 값은 GitHub에 입력하지 않습니다.
6. GitHub에서 [config.js](./config.js)를 편집해 `API_BASE_URL`을 4단계의 Worker 주소로 바꾸고 커밋합니다. 잠시 뒤 GitHub Pages가 다시 게시됩니다.
7. 게시된 페이지에 접속해 팀 접속 코드를 넣고 PDF를 올려 확인합니다. 팀원에게는 페이지 주소와 접속 코드를 각각 전달합니다.

Cloudflare의 [GitHub 저장소 연결 안내](https://developers.cloudflare.com/workers/ci-cd/builds/)와 [비밀값 설정 안내](https://developers.cloudflare.com/workers/configuration/secrets/), [GitHub Pages 게시 설정 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)를 참고하세요. OpenAI는 API 키를 브라우저 코드나 저장소에 공개하지 말라고 안내합니다: [API 인증 안내](https://developers.openai.com/api/reference/overview#authentication).

Node.js와 npm을 직접 설치해 사용하는 경우에는 같은 폴더에서 `npx wrangler login`, `npx wrangler deploy`, `npx wrangler secret put OPENAI_API_KEY`, `npx wrangler secret put DEMO_ACCESS_CODE` 순서로 Worker를 배포할 수도 있습니다.

## 로컬 확인

`index.html`을 더블클릭하지 말고, Windows에서 [start-preview.cmd](./start-preview.cmd)를 실행하세요. 또는 이 폴더에서 `node preview.mjs`를 실행합니다. 검은 창을 열어 둔 채 Chrome 주소창에 `http://127.0.0.1:3002/`을 입력합니다.

화면은 바로 열리지만 **실제 PDF 분석과 AI 대화는 Worker를 배포하고 `config.js`에 Worker 주소를 넣은 뒤** 동작합니다. Worker의 `ALLOWED_ORIGINS`에는 `http://127.0.0.1:3002`가 들어 있어야 합니다. 실행을 마치려면 검은 창에서 `Ctrl+C`를 누릅니다.

Worker 코드의 자동 검사는 `node --test worker/worker.test.mjs`로 실행할 수 있습니다. 이 검사는 실제 OpenAI 키나 요금을 사용하지 않습니다.
