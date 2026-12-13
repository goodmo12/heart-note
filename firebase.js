// Firebase AI Logic 준비. 소스 중 https 주소가 들어가는 유일한 파일(static 테스트가 이 3개 주소만 허용).
// SDK는 동적 import()로 필요할 때 불러온다(정적 import면 CDN이 막힐 때 앱 전체가 빈 화면이 된다).
import cfg from "./data/firebase-config.js?v=2026-12-13a";
import promptData from "./data/prompt.js?v=2026-12-13a";

// 판 표시: 시험 페이지(lab) 제목 옆에 보여 줘서 브라우저가 옛 모듈을 캐시해 쓰는지 알아볼 수 있게 한다. 이 파일을 고치면 올린다.
export const FIREBASE_REV = "2026-12-13a";

// 세 파일의 버전은 반드시 같아야 한다(서로 같은 버전의 app을 부른다). 값은 data/firebase-config.js의 sdkVersion과 일치해야 한다.
async function defaultLoader() {
  if (cfg.sdkVersion !== "13.4.0") throw Object.assign(new Error("SDK 버전 설정이 주소와 다릅니다"), { kind: "config" });
  const [app, appCheck, ai] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js"),
    import("https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js"),
  ]);
  return { app, appCheck, ai };
}

let loader = defaultLoader;
let base = null; // SDK 불러오기 + App Check + getAI (한 번만)
const models = new Map(); // 모델 ID → 모델 준비 약속(모델마다 하나)

// 시험용: 세 모듈을 가짜로 바꿔 끼운다(네트워크 없이). 캐시도 비운다.
// reCAPTCHA 스크립트가 막힌 사람(광고·추적 차단기, 일부 회사망): SDK는 이때 20초 가까이 한없이 기다린다.
// 스크립트 태그의 로드 실패(error 이벤트는 거품이 안 올라와 capture로 듣는다)를 바로 알아채 browser-blocked로 끝낸다.
// SDK는 실패한 스크립트를 다시 받지 않으므로, 한 번 막혔으면 이 페이지에서는 계속 막힌 것으로 본다(다시 만들기도 바로 같은 오류).
let recaptchaBlocked = false;
const blockedError = () => Object.assign(new Error("reCAPTCHA 스크립트가 막혔습니다"), { kind: "browser-blocked" });
// 이 페이지에서 막힌 채인가: 참이면 「다시 만들기」는 같은 오류만 바로 내므로 화면이 단추를 뺀다(망을 바꿨다면 페이지를 다시 열어야 한다).
export const isPageBlocked = () => recaptchaBlocked;
export function watchBlocked() {
  if (recaptchaBlocked) return { promise: Promise.reject(blockedError()), stop() {} };
  if (typeof document === "undefined" || !document.addEventListener) return { promise: new Promise(() => {}), stop() {} };
  let on;
  const promise = new Promise((_, reject) => {
    on = (e) => {
      const t = e?.target;
      if (t?.tagName === "SCRIPT" && /recaptcha/i.test(String(t.src ?? ""))) { recaptchaBlocked = true; reject(blockedError()); }
    };
  });
  promise.catch(() => {}); // 아무도 안 기다릴 때 처리 안 된 거절로 남지 않게
  document.addEventListener("error", on, true);
  return { promise, stop: () => document.removeEventListener("error", on, true) };
}

export function setLoader(fn) {
  recaptchaBlocked = false;
  loader = fn || defaultLoader;
  base = null;
  templateModel = null;
  models.clear();
}

const isLocalHost = () => typeof location !== "undefined" && (location.hostname === "localhost" || location.hostname === "127.0.0.1");

// 불러오기 실패: 오프라인이면 offline, 아니면 browser-blocked(이 브라우저·네트워크가 SDK 주소를 막은 경우가 흔해 기다려도 안 된다). 「unsupported」로 취급하지 않는다.
function importFailure(e) {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  return Object.assign(new Error(`SDK를 불러오지 못했습니다: ${e?.message ?? e}`), { kind: offline ? "offline" : "browser-blocked", cause: e });
}

// SDK가 실제로 쓰는 모델 이름(model 객체의 model 필드, 예: "models/gemini-2.5-flash-lite")에서 모델 ID만 뽑는다.
// SDK 13.4.0은 응답의 modelVersion을 버리므로, 어느 모델이 답했는지는 이 값으로만 확인할 수 있다.
export const normalizeModelId = (m) => String(m ?? "").replace(/^.*models\//, "");

const configError =(msg) => Object.assign(new Error(msg), { kind: "config" });

async function initBase() {
  let mods;
  try {
    mods = await loader();
  } catch (e) {
    throw e?.kind ? e : importFailure(e);
  }
  const { app, appCheck, ai } = mods;
  // 디버그 제공자는 로컬 주소에서만(true만 넣는다. 토큰 값은 SDK가 브라우저에 만들어 저장한다).
  if (isLocalHost()) globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  const fbApp = app.initializeApp(cfg.firebaseConfig);
  appCheck.initializeAppCheck(fbApp, {
    provider: new appCheck.ReCaptchaEnterpriseProvider(cfg.recaptchaSiteKey),
    isTokenAutoRefreshEnabled: false, // AI 호출은 1회용 토큰만 쓴다(자동 갱신 일반 토큰은 reCAPTCHA 평가만 낭비)
  });
  const aiInstance = ai.getAI(fbApp, { backend: new ai.GoogleAIBackend(), useLimitedUseAppCheckTokens: true });
  return { ai, aiInstance };
}

// 모델별 생성 설정: 시스템 프롬프트·스키마·토큰 한도는 모두 같고, 생각 설정만 설정표(cfg.models)를 따른다.
// thinkingLevel이 없는(null) 모델은 thinkingConfig를 아예 보내지 않는다(2.5는 thinkingLevel 미지원).
export function generationConfigFor(ai, modelId) {
  const entry = Object.hasOwn(cfg.models, modelId) ? cfg.models[modelId] : null; // 「constructor」 같은 이름이 설정표에 있는 것으로 읽히지 않게
  if (!entry) throw configError(`설정표에 없는 모델: ${modelId}`);
  const generationConfig = {
    responseMimeType: "application/json",
    responseSchema: ai.Schema.object({ properties: { plain: ai.Schema.string(), warm: ai.Schema.string() } }),
    maxOutputTokens: cfg.maxOutputTokens,
  };
  if (entry.thinkingLevel) {
    // 생각 단계 이름이 틀리면 설정이 조용히 빠지지 않게 여기서 크게 실패한다.
    const thinkingLevel = ai.ThinkingLevel?.[entry.thinkingLevel];
    if (thinkingLevel === undefined) throw configError(`알 수 없는 생각 단계: ${entry.thinkingLevel}`);
    generationConfig.thinkingConfig = { thinkingLevel };
  }
  return generationConfig;
}

// 서버 프롬프트 템플릿용 모델 객체(템플릿이 모델·프롬프트·스키마를 서버에 갖고 있으므로 클라이언트가 넘기는 것은 ID와 변수뿐).
// 이 객체에는 model 필드가 없어 실제 모델을 SDK 쪽에서 확인할 수 없다.
let templateModel = null;
export function getTemplateModel() {
  if (!base) {
    const p = initBase();
    base = p;
    p.catch(() => { if (base === p) base = null; });
  }
  if (!templateModel) {
    const p = base.then(({ ai, aiInstance }) => ai.getTemplateGenerativeModel(aiInstance));
    templateModel = p;
    p.catch(() => { if (templateModel === p) templateModel = null; });
  }
  return templateModel;
}

// 모델마다 한 번만 만든다(시스템 프롬프트가 고정이라 같이 캐시). 실패한 시도는 캐시하지 않아 다시 시도할 수 있다.
export function getModel(modelId = cfg.model) {
  if (!base) {
    const p = initBase();
    base = p;
    p.catch(() => { if (base === p) base = null; });
  }
  if (!models.has(modelId)) {
    const p = base.then(({ ai, aiInstance }) => ai.getGenerativeModel(aiInstance, {
      model: modelId,
      systemInstruction: promptData.system, // 문자열(웹 SDK 형식)
      generationConfig: generationConfigFor(ai, modelId),
    }));
    models.set(modelId, p);
    p.catch(() => { if (models.get(modelId) === p) models.delete(modelId); });
  }
  return models.get(modelId);
}
