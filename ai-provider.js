import cfg from "./data/firebase-config.js?v=2026-12-13a";
import { getModel, getTemplateModel, normalizeModelId, watchBlocked, isPageBlocked } from "./firebase.js?v=2026-12-13a";
import { templateVars } from "./prompt.js?v=2026-12-13a";

// 실제 제공자. 모듈을 불러올 때는 네트워크를 쓰지 않는다(Firebase는 generate 때 동적으로 불러온다).
export const isFake = false;
export const pageBlocked = isPageBlocked; // app.js: 이 페이지에서 막힌 채면 「다시 만들기」를 보이지 않는다

// 판 표시: 시험 페이지(lab)가 화면에 보여 줘서, 브라우저가 옛 모듈을 캐시해 쓰는지 알아볼 수 있게 한다. 이 파일을 고치면 올린다.
export const PROVIDER_REV = "2026-12-13a";

// 이 브라우저에서 쓸 수 있나: SDK가 AbortSignal.any를 조건 없이 쓴다.
export function isSupported() {
  return typeof AbortSignal !== "undefined" && typeof AbortSignal.any === "function";
}

const kindError = (kind, message) => Object.assign(new Error(message), { kind });
const isLocal = () => typeof location !== "undefined" && (location.hostname === "localhost" || location.hostname === "127.0.0.1");

// 제공자 계약: generate(prompt, input, { signal }) → 원문 JSON 문자열. 실패는 kind가 있는 Error 또는 SDK 오류(classifyError가 분류).
// SDK의 timeout은 요청 자체만 덮으므로, 불러오기·App Check까지 포함한 전체 마감(timeoutMs + deadlineExtraMs)을 따로 둔다.
// 마감이 되면 우리 쪽 컨트롤러로 SDK 요청도 취소한다(앱이 이미 포기한 요청이 계속 돌아 비용이 나가지 않게).
// 방식: 설정의 templateId가 있으면 서버 프롬프트 템플릿(입력 길이를 서버가 막는다), 비어 있으면 클라이언트 프롬프트.
// 시험 페이지(lab)만 template 옵션(true/false)으로 방식을 고른다. 앱은 넘기지 않는다.
export async function generate(prompt, input, { signal, onUsage, onModel, model: modelId, template } = {}) {
  const templateId = template === false ? "" : cfg.templateId;
  if (template === true && !cfg.templateId) throw kindError("config", "templateId가 비어 있습니다");
  const own = new AbortController();
  const sdkSignal = signal && isSupported() ? AbortSignal.any([signal, own.signal]) : signal ?? own.signal;
  // 서버 프롬프트 템플릿 방식: 클라이언트는 템플릿 ID와 변수만 보낸다(프롬프트·모델·스키마는 서버). 이 모델 객체에는 model 필드가 없다.
  const runTemplate = async () => {
    const model = await getTemplateModel();
    if (sdkSignal.aborted) throw new DOMException("Aborted", "AbortError");
    const result = await model.generateContent({ templateId, templateVariables: templateVars(input) }, { signal: sdkSignal, timeout: cfg.timeoutMs });
    return finish(result.response);
  };
  const finish = (response) => {
    if (isLocal()) console.info("[heart-note] usageMetadata", response.usageMetadata); // 첫 호출의 토큰 수 측정용(로컬만)
    onUsage?.(response.usageMetadata); // 품질 시험 페이지(lab)가 토큰 수를 모으는 통로
    if (response.candidates?.[0]?.finishReason === "MAX_TOKENS") throw kindError("too-long", "출력이 잘렸습니다(MAX_TOKENS)");
    // 내용 탓이 아닌 막힘(베낀 글 RECITATION, 언어 LANGUAGE)은 다시 만들면 될 수 있는 일반 실패로(「이런 내용으로는…」이 아니다).
    if (["RECITATION", "LANGUAGE"].includes(response.candidates?.[0]?.finishReason)) throw kindError("bad-output", `만들기가 막혔습니다(${response.candidates[0].finishReason})`);
    // 안전 필터로 막힘: SDK의 text()가 던지지 않아도 빈 글이 「깨진 응답」으로 새지 않게 여기서 막힘으로 분류한다.
    if (response.promptFeedback?.blockReason || ["SAFETY", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII"].includes(response.candidates?.[0]?.finishReason)) throw kindError("blocked", "안전 필터로 막혔습니다");
    return response.text(); // 차단이면 여기서 SDK가 던진다(response-error)
  };
  const run = async () => {
    if (templateId) return runTemplate();
    const model = await getModel(modelId); // modelId가 없으면 설정의 기본 모델(앱은 넘기지 않는다)
    // SDK가 실제로 쓰는 모델을 알리고, 요청한 모델과 다르면(옛 캐시 모듈 등) 돈이 나가기 전에 멈춘다.
    const actual = model.model;
    onModel?.(actual);
    if (typeof actual === "string" && normalizeModelId(actual) !== (modelId ?? cfg.model)) {
      throw kindError("model-mismatch", `요청한 모델(${modelId ?? cfg.model})과 실제 모델(${actual})이 다릅니다`);
    }
    // 불러오는 동안 이미 취소·마감됐으면 요청을 보내지 않는다(돈이 나가지 않게).
    if (sdkSignal.aborted) throw new DOMException("Aborted", "AbortError");
    const result = await model.generateContent(prompt.user, { signal: sdkSignal, timeout: cfg.timeoutMs });
    return finish(result.response);
  };
  let timer;
  const watch = watchBlocked();
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      own.abort();
      reject(kindError("timeout", "전체 마감 시간 초과"));
    }, cfg.timeoutMs + cfg.deadlineExtraMs);
  });
  try {
    return await Promise.race([run(), deadline, watch.promise]); // watch: reCAPTCHA가 막히면 마감까지 기다리지 않고 바로 browser-blocked
  } finally {
    clearTimeout(timer);
    watch.stop();
  }
}
