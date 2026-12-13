import config from "./data/config.js?v=2026-12-13a";
import { material, relationText } from "./clean.js?v=2026-12-13a";

// 모델 응답(JSON 문자열) 검사 → {ok, plain, warm} 또는 {ok:false, reason}.
// 구조화 출력이 모양을 "보장"하지는 않으므로 받은 글도 검사한다.
const FENCED = /^\s*```(?:json)?[ \t]*\n?([\s\S]*?)\n?[ \t]*```\s*$/i;

// 코드 울타리는 항상 거절. 아래 토큰은 사용자가 적은 글에도 있으면(예: 「OO역에서 처음 만난 일」) 허용한다.
// OO는 영문자에 붙어 있으면(ZOOM, BOOK, GOOD) 자리표시가 아니다.
const TOKENS = [
  [/\*\*/, "마크다운 굵은 글씨가 들어 있습니다"],
  [/\[담백\]|\[따뜻\]/, "표시 문구가 들어 있습니다"],
  [/(?<![A-Za-z])OO(?![A-Za-z])|○○|〇〇/, "자리표시가 들어 있습니다"],
  [/<<<|>>>/, "구분 기호가 들어 있습니다"],
];

// 욕설 낱말(짧게, 확실한 것만 — 잘못 거절을 피한다). 한계: 비꼼·위협, 띄어 쓴 「씨 발」(성씨+발표와 구분 불가)·숫자를 끼운 변형은 못 잡는다.
// 낱말 속에 들어간 조각은 욕이 아니다(동시발표·즉시발송·임시발령·출시발표의 「시발」, 질병신고의 「병신」, 보존나무의 「존나」): 헷갈리기 쉬운 낱말은 앞이 한글이 아닐 때만 센다.
// 뒤보기 정규식은 쓰지 않는다(옛 iOS에서 모듈이 안 열린다): 앞 글자는 (^|[^가-힣])로 따로 잡는다.
const STRONG = /씨발|개새끼|개새기|개자식|좆|썅|미친놈|미친년/g;
const EDGE = /(?:^|[^가-힣])(시발(?!점)|병신(?!년)|존나|지랄(?!맞)|ㅅㅂ|ㅆㅂ|ㅂㅅ)/g;
// 글에서 찾은 욕 낱말들.
const profanityWords = (t) => [...t.matchAll(STRONG)].map((m) => m[0]).concat([...t.matchAll(EDGE)].map((m) => m[1]));
// input = { story, name, customRelation } (선택). 프롬프트에 실제로 들어간 입력 글(정리본)에 이미 있는 토큰만 면제한다.
export function parseDrafts(raw, input = {}) {
  const given = [material(input?.story), material(input?.name), relationText(input?.customRelation)].join("\n");
  let text = String(raw ?? "");
  // 울타리 정규식은 긴 공백 줄에서 느려질 수 있어, 정상 응답보다 훨씬 긴 입력은 먼저 거절한다.
  if (text.length > config.limits.rawMax) return { ok: false, reason: "응답이 너무 깁니다" };
  const m = text.match(FENCED);
  if (m) text = m[1]; // 바깥을 감싼 ```json 울타리 하나만 벗긴다
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return { ok: false, reason: "JSON이 아닙니다" };
  }
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) return { ok: false, reason: "객체가 아닙니다" };
  // 새 템플릿(templates/heart-note-v2.prompt)이 해로운 요청에 돌려주는 거절 꼴. 초안이 같이 와도 거절로 읽는다.
  if (obj.refused === true) return { ok: false, refused: true, reason: "거절 응답입니다" };
  const out = {};
  for (const key of ["plain", "warm"]) {
    const v = obj[key];
    if (typeof v !== "string") return { ok: false, reason: `${key} 값이 문자열이 아닙니다` };
    const t = v.trim();
    if (!t) return { ok: false, reason: `${key} 값이 비었습니다` };
    if ([...t].length > config.limits.draftMax) return { ok: false, reason: `${key} 값이 너무 깁니다` };
    if (t.includes("```")) return { ok: false, reason: `${key}: 코드 울타리가 들어 있습니다` };
    for (const [re, why] of TOKENS) if (re.test(t) && !re.test(given)) return { ok: false, reason: `${key}: ${why}` };
    // 마지막 그물: 확실한 욕설이 결과에 있으면 보여 주지 않는다. 면제는 낱말마다: 결과에서 찾은 낱말이 입력에도 있을 때만(다른 욕이 섞이면 막는다).
    if (profanityWords(t).some((w) => !given.includes(w))) return { ok: false, filtered: true, reason: `${key}: 욕설이 들어 있습니다` };
    out[key] = t;
  }
  if (out.plain === out.warm) return { ok: false, reason: "두 초안이 같습니다" };
  return { ok: true, plain: out.plain, warm: out.warm };
}
