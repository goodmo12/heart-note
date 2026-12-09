// 실제 AI 연결 설정. 아래 값은 모두 「공개 식별자」이고 비밀이 아니다(Firebase 웹 apiKey는 소스에 두어도 된다고 공식 안내,
// reCAPTCHA 사이트 키도 공개 값). 악용을 막는 제한(API 키의 허용 도메인·API 제한, App Check 강제)은 공개 배포 전에 콘솔에서 건다.
// 디버그 토큰은 절대 이 파일(또는 어떤 소스)에도 넣지 않는다. 로컬 시험용 토큰은 브라우저에만 저장된다.
export default {
  firebaseConfig: {
    apiKey: "AIzaSyAVNZLp24ectTkfxNxC_dVzxCUuiucujNw",
    authDomain: "heart-note-d07f9.firebaseapp.com",
    projectId: "heart-note-d07f9",
    storageBucket: "heart-note-d07f9.firebasestorage.app",
    messagingSenderId: "608428038813",
    appId: "1:608428038813:web:0852be034e2b42f81f9274",
  },
  recaptchaSiteKey: "6LdVMkIuAAAAADa4cAGeXbFApFji4j9FKR6uaPpU",
  // 서버 프롬프트 템플릿 ID(Firebase 콘솔에서 templates/heart-note.prompt로 만든 뒤 적는다. 소문자·숫자·하이픈, 63자 이하).
  // 비어 있으면 클라이언트 프롬프트 방식으로 부른다. 값이 있으면 앱은 템플릿 방식만 쓴다(입력 길이를 서버가 막는다).
  templateId: "heart-note-2026-12-09e", // 잠근 본 템플릿(templates/heart-note.prompt, 꼬리는 PROMPT_REV). 값이 있으면 앱은 템플릿 방식만 쓴다.
  // 배포 판 번호(모듈 주소 꼬리표 ?v=...의 값). 한 곳에서만 정하고, 올릴 때는 tools/bump-rev.mjs를 쓴다(모든 import·index.html을 함께 고친다).
  // 배포 때 일부 파일만 새로 받아 옛 파일과 섞이는 것을 막으려는 장치다.
  buildRev: "2026-12-09e",
  sdkVersion: "13.4.0", // firebase.js의 고정 주소 3개와 같아야 한다(static 테스트가 확인)
  model: "gemini-3.1-flash-lite", // 앱이 쓰는 기본 모델(앱은 model을 따로 넘기지 않는다)
  maxOutputTokens: 800,
  // 모델별 설정표. thinkingLevel이 없는 모델(2.5)은 thinkingConfig를 아예 보내지 않는다(2.5는 thinkingLevel 미지원, 기본 생각 끔으로 알려짐 — 사용량으로 측정).
  // price = 유료 Standard 단가(USD/100만 토큰, 출력은 생각 토큰 포함). 시스템 프롬프트·스키마·토큰 한도·시간 제한은 모델과 상관없이 같다.
  models: {
    "gemini-3.1-flash-lite": { thinkingLevel: "MINIMAL", price: { input: 0.25, output: 1.5 } },
    "gemini-2.5-flash-lite": { thinkingLevel: null, price: { input: 0.1, output: 0.4 } },
  },
  // 품질 시험 페이지(lab)만 모델을 고른다: lab.html?model=3.1 | 2.5 (허용 목록 밖의 값은 호출하지 않고 오류를 보인다).
  labModels: { "3.1": "gemini-3.1-flash-lite", "2.5": "gemini-2.5-flash-lite" },
  labDefaultModel: "3.1",
  timeoutMs: 15000, // SDK 요청 시간 초과
  deadlineExtraMs: 5000, // 전체 마감 = timeoutMs + 이 값(SDK 불러오기·App Check 포함)
};
