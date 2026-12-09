import config from "./data/config.js?v=2026-12-09e";
import { material, hasLetter, relationText } from "./clean.js?v=2026-12-09e";

const fmt = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));

// 글자 수는 사용자가 보는 글자(코드포인트) 기준.
const len = (s) => [...s].length;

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
