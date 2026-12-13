import config from "./data/config.js?v=2026-12-13a";

// 제공자가 던지는 오류의 종류. 제공자 계약: generate(prompt, input, { signal })는 원문 문자열을 돌려주거나,
// `kind` 속성이 있는 Error를 던진다. (server·unknown은 classifyError가 붙이는 종류, too-long은 출력이 길이 한도에서 잘린 경우.)
export const KINDS = [
  "timeout", "offline", "quota", "denied", "blocked", "unsupported", "config", "bad-output", "aborted", "server", "unknown", "too-long", "model-mismatch", "refused", "filtered", "browser-blocked",
];

const isTimeoutText = (m) => /time.?out|timed out|has expired/i.test(String(m ?? ""));

// 던져진 것(Firebase AIError 모양의 객체 포함)을 종류로 바꾼다. SDK는 가져오지 않는다.
// online: 브라우저 연결 상태(테스트에서 주입). 기본은 navigator.onLine.
export function classifyError(err, online = typeof navigator !== "undefined" ? navigator.onLine : true) {
  if (err && KINDS.includes(err.kind)) return err.kind;
  if (err && err.name === "TimeoutError") return "timeout";
  if (err && err.name === "AbortError") return isTimeoutText(err.message) ? "timeout" : "aborted";
  const status = Number(err?.customErrorData?.status); // "429" 같은 문자열도 숫자로
  if (err?.code === "fetch-error") {
    if (status === 429 || status === 402) return "quota";
    if (status === 401 || status === 403) return "denied";
    if (status >= 500) return "server";
    if (status === 400) return "config"; // 잘못된 요청(모델 이름·설정이 안 맞음 등): 다시 보내도 같은 결과
  }
  if (err?.code === "api-not-enabled" || status === 404) return "config";
  if (err?.code === "response-error") return /RECITATION|LANGUAGE/.test(String(err.message ?? "")) ? "bad-output" : "blocked"; // 내용 탓이 아닌 막힘은 일반 실패
  // SDK는 App Check 교환 실패(미등록 디버그 토큰 403, reCAPTCHA 실패, 호출 제한)도 code "error"로 감싼다.
  // 규칙: 메시지에 appcheck가 있으면 browser-blocked, 아니면 연결이 끊긴 때만 offline, 그 밖에는 unknown.
  if (err?.code === "error") {
    if (/appcheck/i.test(String(err.message ?? ""))) return "browser-blocked"; // 이 브라우저에서 확인 절차를 못 넘김(다른 브라우저·망에서는 될 수 있다)
    return online === false ? "offline" : "unknown";
  }
  if (err instanceof TypeError && online === false) return "offline";
  return "unknown";
}

// 자동 재시도는 출력 검사 실패와 서버 오류에만(돈·남용이 걸린 429·402·403·차단·취소에는 안 한다).
export const retryable = (kind) => kind === "bad-output" || kind === "server";

// 결과 화면의 「다시 만들기」 버튼을 보일지: 같은 입력으로 다시 돌려 볼 만한 종류만(설계 표의 「재시도 없음」 행은 뺀다).
export const canRerun = (kind) => ["timeout", "offline", "server", "bad-output", "unknown", "too-long", "browser-blocked"].includes(kind);

export function errorMessage(kind) {
  if (!kind) return ""; // 오류 없음 = 보여 줄 문구 없음(빈 종류가 unknown 문구로 새지 않게)
  return config.errorMessages[kind] ?? config.errorMessages.unknown;
}
