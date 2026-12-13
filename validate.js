import config from "./data/config.js?v=2026-12-13a";
import { material, hasLetter, relationText } from "./clean.js?v=2026-12-13a";

const fmt = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));

// 글자 수는 사용자가 보는 글자 기준(가족 이모지 하나 = 1자). Intl.Segmenter가 없는 브라우저는 코드포인트로 센다.
const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("ko", { granularity: "grapheme" }) : null;
const len = (s) => (seg ? [...seg.segment(s)].length : [...s].length);

// 서버 템플릿의 이야기 입력 한도(400)는 화면 한도(200)의 2배다. 이모지처럼 한 글자가 여럿으로 세어지는 글이 화면 한도를 지켜도
// 서버가 거절하지 않게, 코드 단위 길이도 이 한도 안이어야 보낸다(서버가 세는 단위는 문서에 없어 가장 큰 단위로 잡았다 — 확인 필요).
const unitsMax = (limit) => limit * 2;

// 전화번호 꼴(휴대폰·지역번호·+82). 날짜(2024-12-13)·시각·금액은 0으로 시작하지 않거나 자릿수가 달라 걸리지 않는다.
// 뒤보기 정규식을 쓰지 않는다(옛 iOS에서 모듈이 통째로 안 열린다). 앞 글자는 (^|\D)로 따로 잡는다.
const PHONE = /(^|\D)((?:\+82[-. ]?\d{1,2}|0\d{1,2})(?:[-. ]{0,3})\d{3,4}(?:[-. ]{0,3})\d{4})(?!\d)/g;
export const hasPhone = (s) => { PHONE.lastIndex = 0; return PHONE.test(String(s ?? "")); };
// 번호만 지우고 나머지는 그대로(남는 겹 공백만 정리).
export const stripPhone = (s) => String(s ?? "").replace(PHONE, (m, pre) => pre).replace(/ {2,}/g, " ").trim();

// 상황마다 고를 수 있는 관계 목록.
export function relationsFor(situationId) {
  const sit = config.situations.find((s) => s.id === situationId);
  if (!sit) return [];
  return config.relations.filter((r) => sit.relations.includes(r.id));
}

// 정리한 글(구분 기호 제거 후, 프롬프트가 실제로 보는 글) 기준으로 길이를 잰다. 자르지 않고 오류만 돌려준다.
export function validateInput({ story, name }) {
  const { limits, strings } = config;
  const errors = {};
  const s = material(story);
  const n = material(name);
  if (!s || !hasLetter(s)) errors.story = strings.errStoryEmpty;
  else if (len(s) < limits.storyMin) errors.story = fmt(strings.errStoryShort, { min: limits.storyMin, n: len(s) });
  else if (len(s) > limits.storyMax) errors.story = fmt(strings.errStoryLong, { max: limits.storyMax, n: len(s) });
  else if (s.length > unitsMax(limits.storyMax)) errors.story = strings.errStoryUnits;
  if (len(n) > limits.nameMax) errors.name = fmt(strings.errNameLong, { max: limits.nameMax, n: len(n) });
  return { ok: Object.keys(errors).length === 0, errors, story: s, name: n };
}

export const isTone = (t) => config.custom.tones.some((x) => x.id === t);

// 「직접 입력」 관계 검증: 글(구분 기호 제거 후 2-20자, 글자 포함)과 말투 선택(필수, 4종 중 하나).
export function validateCustom({ text, tone }) {
  const c = config.custom;
  const errors = {};
  const t = relationText(text);
  if (!t || !hasLetter(t)) errors.text = c.errEmpty;
  else if (len(t) < c.min) errors.text = fmt(c.errShort, { min: c.min, n: len(t) });
  else if (len(t) > c.max) errors.text = fmt(c.errLong, { max: c.max, n: len(t) });
  if (!isTone(tone)) errors.tone = c.errTone;
  return { ok: Object.keys(errors).length === 0, errors, text: t };
}

export { fmt, len };
