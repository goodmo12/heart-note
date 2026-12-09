import config from "./data/config.js?v=2026-12-09e";
import promptData from "./data/prompt.js?v=2026-12-09e";
import { material, hasLetter } from "./clean.js?v=2026-12-09e";
import { relationsFor, validateCustom } from "./validate.js?v=2026-12-09e";

// 입력을 정리하고 검증한다(buildPrompt와 templateVars가 같이 쓴다). 사용자 글은 한 줄로 정리되고 구분 기호(<<< >>>)가 빠진다.
// relation === "custom"이면 customRelation(글)과 customTone(말투 4종 중 하나)을 쓴다.
function normalize({ situation, relation, story, name, customRelation, customTone }) {
  const sit = config.situations.find((s) => s.id === situation);
  if (!sit) throw new Error(`알 수 없는 상황: ${situation}`);
  let relLabel, tone;
  if (relation === config.custom.id) {
    const c = validateCustom({ text: customRelation, tone: customTone });
    if (!c.ok) throw new Error("직접 입력한 관계가 올바르지 않습니다");
    relLabel = c.text;
    tone = customTone;
  } else {
    const rel = config.relations.find((r) => r.id === relation);
    if (!rel) throw new Error(`알 수 없는 관계: ${relation}`);
    if (!relationsFor(situation).some((r) => r.id === relation)) throw new Error("이 상황에서 고를 수 없는 관계");
    relLabel = rel.label;
    tone = rel.tone;
  }
  const s = material(story);
  if (!hasLetter(s)) throw new Error("함께한 일에 글자가 없습니다");
  return { sit, relLabel, tone, name: material(name), story: s };
}

// 사용자 글(story·name·직접 입력 관계)은 user 쪽에만 들어간다. system은 고정 문구.
export function buildPrompt(input) {
  const n = normalize(input);
  const fill = {
    situation: n.sit.label,
    note: n.sit.promptNote,
    relation: n.relLabel,
    tone: n.tone,
    name: n.name || promptData.noName, // 정리 뒤 비면 '(적지 않음)'
    story: n.story,
  };
  // 한 번에 치환: 사용자 글 안의 {tone} 같은 글자가 다시 치환되지 않게.
  const user = promptData.userTemplate.replace(/\{(\w+)\}/g, (m, k) => (k in fill ? fill[k] : m));
  return { system: promptData.system, user };
}

// 서버 프롬프트 템플릿에 보내는 변수. 정리·검증은 buildPrompt와 같다. 부르는 말이 없으면 name 키를 아예 뺀다(템플릿의 선택 입력).
// 키 이름은 templates/heart-note.prompt(templates/gen.mjs가 만든다)의 입력 스키마와 같아야 한다.
export function templateVars(input) {
  const n = normalize(input);
  const vars = { situation: n.sit.label, situationNote: n.sit.promptNote, relation: n.relLabel, tone: n.tone, story: n.story };
  if (n.name) vars.name = n.name;
  return vars;
}
