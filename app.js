import config from "./data/config.js?v=2026-12-09e";
import { buildPrompt } from "./prompt.js?v=2026-12-09e";
import { parseDrafts } from "./parse.js?v=2026-12-09e";
import { validateInput, validateCustom, relationsFor, fmt, len } from "./validate.js?v=2026-12-09e";
import { material } from "./clean.js?v=2026-12-09e";
import { classifyError, retryable, canRerun, errorMessage } from "./errors.js?v=2026-12-09e";
import { pickHint, pickFooter } from "./hint.js?v=2026-12-09e";
import * as realProvider from "./ai-provider.js?v=2026-12-09e";

// 제공자 선택. 계약 = generate(prompt, input, { signal }), isFake(가짜일 때만 true), isSupported().
// 실패는 `kind` 속성이 있는 Error로 던진다(errors.js의 KINDS).
// 기본은 실제 제공자. localhost·127.0.0.1에서 주소에 ?fake가 있을 때만 가짜(돈 들이지 않고 화면 시험).
// 시험용 이음매(tests/flow.test.mjs): globalThis.__heartNoteProvider로 제공자를 바꿔 끼운다.
const onLocalHost = typeof location !== "undefined" && (location.hostname === "localhost" || location.hostname === "127.0.0.1");
async function chooseProvider() {
  if (globalThis.__heartNoteProvider) return globalThis.__heartNoteProvider;
  if (onLocalHost && new URLSearchParams(location.search).has("fake")) {
    try {
      return await import("./fake-provider.js?v=2026-12-09e"); // 배포본에는 이 파일이 없다(localhost 전용)
    } catch {
      return { isFake: false, isSupported: () => false, generate: async () => { throw new Error("unsupported"); } };
    }
  }
  return realProvider;
}
const P = await chooseProvider();

// 측정(GoatCounter, secondbranch.kr에서만 전송): 동적 import라 차단돼도 앱은 그대로 동작한다. 이벤트는 이름만 보내고 사용자 글은 절대 보내지 않는다.
let counter = null;
import("./visit-count.js?v=2026-12-09e").then((m) => { counter = m; m.trackPageview(); }).catch(() => {});
const countEvent = (key) => { try { if (counter) counter.trackEvent(counter.EVENTS[key]); } catch { /* 측정 실패는 무시 */ } };

const S = config.strings;
const C = config.custom;
const TOTAL = 3;
const root = document.getElementById("app");
// req: 요청 번호. 화면을 옮기면 올라가서 늦게 도착한 응답이 버려진다.
const state = {
  step: 1, situation: null, relation: null, customRelation: "", customTone: "",
  story: "", name: "", drafts: null, error: "", req: 0, abort: null,
};

// 모든 사용자 글은 textContent로만 넣는다.
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (const kid of kids) if (kid != null) el.append(kid);
  return el;
}

function go(step) {
  abortInFlight();
  state.req++;
  // 같은 단계로 다시 오는 경우(다시 만들기)는 기록을 쌓지 않는다.
  (state.step === step ? history.replaceState : history.pushState).call(history, { step }, "");
  state.step = step;
  render();
  window.scrollTo(0, 0);
}

// 휴대폰 뒤로가기: 입력한 글(state)은 그대로 두고 화면만 옮긴다. 저장소는 쓰지 않는다.
// 알려진 한계(수용): 새로고침 뒤에는 기록이 비어 있어, 뒤로가기가 1단계를 여러 번 보여 준 뒤에야 페이지를 떠날 수 있다.
window.addEventListener("popstate", (e) => {
  abortInFlight();
  state.req++;
  state.step = e.state?.step ?? 1;
  render();
  window.scrollTo(0, 0);
});

function banner() {
  return P.isFake ? h("div", { class: "banner" }, S.banner) : null;
}

function header(showBack) {
  const bar = h("div", { class: "topbar" });
  if (showBack) bar.append(h("button", { class: "back", type: "button", onclick: () => go(state.step - 1) }, S.back));
  else bar.append(h("span", { class: "back-spacer" }));
  if (state.step <= TOTAL) {
    bar.append(h("span", { class: "step", "aria-live": "polite" }, fmt(S.stepLabel, { n: state.step, total: TOTAL })));
  }
  return bar;
}

function choiceCard(label, desc, onPick) {
  const b = h("button", { class: "card", type: "button", onclick: onPick }, h("span", { class: "card-label" }, label));
  if (desc) b.append(h("span", { class: "card-desc" }, desc));
  return b;
}

function stepSituation() {
  const list = h("div", { class: "cards" });
  for (const s of config.situations) {
    list.append(choiceCard(s.label, s.desc, () => {
      state.situation = s.id;
      state.drafts = null; state.error = ""; // 옛 초안이 새 상황 아래 보이지 않게
      // 이전에 고른 관계가 이 상황에서 못 쓰는 것이면 비운다.
      // 직접 입력은 모든 상황에서 쓸 수 있으니 입력을 그대로 둔다.
      if (state.relation !== C.id && !relationsFor(s.id).some((r) => r.id === state.relation)) state.relation = null;
      go(2);
    }));
  }
  return [banner(), h("h1", {}, S.step1Title), list];
}

function stepRelation() {
  const list = h("div", { class: "cards" });
  for (const r of relationsFor(state.situation)) {
    list.append(choiceCard(r.label, r.desc, () => {
      state.relation = r.id; state.customRelation = ""; state.customTone = ""; // 보통 카드를 고르면 직접 입력은 지운다
      state.drafts = null; state.error = ""; go(3);
    }));
  }
  const isCustom = state.relation === C.id;
  const customCard = choiceCard(C.label, C.desc, () => {
    state.relation = C.id; state.drafts = null; state.error = ""; render(); // 같은 화면에서 입력칸을 펼친다
  });
  customCard.classList.toggle("selected", isCustom);
  customCard.setAttribute("aria-expanded", String(isCustom));
  list.append(customCard);
  return [h("h1", {}, S.step2Title), list, ...(isCustom ? [customForm()] : [])];
}

function customForm() {
  const text = h("input", { id: "custom-text", type: "text", autocomplete: "off", placeholder: C.textPlaceholder });
  text.value = state.customRelation;
  const textErr = h("div", { class: "err", role: "alert" });
  const toneErr = h("div", { class: "err", role: "alert" });
  text.addEventListener("input", () => {
    state.customRelation = text.value; textErr.textContent = "";
    state.drafts = null; state.error = ""; // 옛 초안이 남지 않게
  });
  const tones = h("div", { class: "tones", role: "group", "aria-label": C.toneLabel });
  const toneBtns = [];
  for (const t of C.tones) {
    const on = state.customTone === t.id;
    const b = h("button", { class: "tone-btn" + (on ? " selected" : ""), type: "button", "aria-pressed": String(on) }, `${t.id} — ${t.examples[state.situation]}`);
    // 말투는 눌러서 고르기만 한다. 글에서 짐작하지 않는다. 화면을 다시 그리지 않고 그 자리에서 표시만 바꾼다.
    b.addEventListener("click", () => {
      state.customTone = t.id;
      state.drafts = null; state.error = "";
      toneErr.textContent = "";
      toneBtns.forEach(([btn, id]) => {
        btn.classList.toggle("selected", id === t.id);
        btn.setAttribute("aria-pressed", String(id === t.id));
      });
    });
    toneBtns.push([b, t.id]);
    tones.append(b);
  }
  const next = h("button", { class: "primary", type: "button" }, C.next);
  next.addEventListener("click", () => {
    const v = validateCustom({ text: state.customRelation, tone: state.customTone });
    textErr.textContent = v.errors.text || "";
    toneErr.textContent = v.errors.tone || "";
    if (v.ok) go(3);
    else if (v.errors.text) text.focus();
  });
  return h("div", { class: "custom" },
    h("label", { for: "custom-text" }, C.textLabel), text, textErr,
    h("label", {}, C.toneLabel), tones, toneErr,
    next,
  );
}

function stepStory() {
  const sit = config.situations.find((s) => s.id === state.situation);
  const callExample = state.relation === C.id ? C.callExample : config.relations.find((r) => r.id === state.relation).callExample;
  const ph = sit.placeholders;
  const story = h("textarea", {
    id: "story", rows: "5", "aria-describedby": "story-err story-count",
    placeholder: S.storyPlaceholderPrefix + ph.join("\n" + S.storyPlaceholderPrefix),
  });
  story.value = state.story;
  const name = h("input", { id: "name", type: "text", autocomplete: "off", placeholder: callExample });
  name.value = state.name;
  const count = h("div", { id: "story-count", class: "counter" });
  const storyErr = h("div", { id: "story-err", class: "err", role: "alert" });
  const nameErr = h("div", { id: "name-err", class: "err", role: "alert" });
  const submit = h("button", { class: "primary", type: "submit" }, S.makeBtn);
  let tried = false;
  let busy = false;

  const refresh = () => {
    state.story = story.value;
    state.name = name.value;
    const v = validateInput(state);
    count.textContent = fmt(S.counter, { n: len(v.story), max: config.limits.storyMax });
    // 처음 누르기 전에는 글자 수 초과만 바로 알려 준다.
    storyErr.textContent = tried || len(v.story) > config.limits.storyMax ? v.errors.story || "" : "";
    nameErr.textContent = v.errors.name || "";
    return v;
  };
  // 글을 고치면 옛 초안·오류를 지운다(다른 글로 만든 결과가 남지 않게).
  const edited = () => { state.drafts = null; state.error = ""; refresh(); };
  story.addEventListener("input", edited);
  name.addEventListener("input", edited);

  const form = h("form", { novalidate: "" },
    h("label", { for: "story" }, S.storyLabel),
    story, count, storyErr,
    h("p", { class: "hint" }, pickHint(P.isFake)),
    h("label", { for: "name" }, S.nameLabel),
    name, nameErr,
    h("p", { class: "hint" }, S.nameHint),
    submit,
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return; // 만드는 중에는 두 번째 제출 무시
    tried = true;
    const v = refresh();
    if (!v.ok) { (v.errors.story ? story : name).focus(); return; }
    busy = true;
    submit.disabled = true;
    submit.textContent = S.busy;
    const ok = await makeDrafts();
    if (!ok) { busy = false; submit.disabled = false; submit.textContent = S.makeBtn; }
  });
  queueMicrotask(refresh);
  return [h("h1", {}, S.step3Title), form];
}

// 결과 화면으로 넘어가면 true, 그 사이 화면을 옮겨 응답을 버렸으면 false.
// 한 번 요청해서 검사까지 마친다. 출력 검사 실패는 kind "bad-output" 오류로 바꿔 던진다.
async function requestOnce(input, signal) {
  const parsed = parseDrafts(await P.generate(buildPrompt(input), input, { signal }), input);
  if (!parsed.ok) throw Object.assign(new Error(parsed.reason), { kind: "bad-output" });
  return parsed;
}

// state.error에는 오류 종류(kind)가 들어간다. 재시도 가능한 종류는 자동으로 1번 더 돌린다.
async function makeDrafts() {
  const input = { situation: state.situation, relation: state.relation, customRelation: state.customRelation, customTone: state.customTone, story: material(state.story), name: material(state.name) };
  abortInFlight();
  const ctl = new AbortController();
  state.abort = ctl;
  const id = ++state.req;
  state.drafts = null;
  state.error = "";
  let drafts = null;
  let kind = "";
  if (!P.isSupported()) {
    kind = "unsupported";
  } else {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        drafts = await requestOnce(input, ctl.signal);
        kind = "";
        break;
      } catch (e) {
        kind = classifyError(e);
        if (onLocalHost && kind !== "aborted") console.warn("[heart-note] 요청 실패:", kind, e); // 첫 실호출 진단용(로컬만)
        // 우리가 취소하지 않았는데 취소 오류가 오면 시간 초과로 본다(빈 결과 화면 방지).
        if (kind === "aborted" && !ctl.signal.aborted) kind = "timeout";
        if (!retryable(kind) || ctl.signal.aborted) break;
      }
    }
  }
  if (id !== state.req) return false; // 화면을 옮겼거나 새 요청이 시작됨: 늦은 응답은 버린다
  state.abort = null;
  state.drafts = drafts;
  state.error = kind;
  go(4);
  if (drafts) countEvent("made");
  return true;
}

// 진행 중인 요청을 취소한다(화면 이동·뒤로가기 때).
function abortInFlight() {
  state.abort?.abort();
  state.abort = null;
}

async function copyText(text, textEl, btn) {
  let msg = S.copied;
  try {
    await navigator.clipboard.writeText(text);
    countEvent("copy"); // 복사된 때만(선택만 한 경우는 세지 않는다)
  } catch {
    // 클립보드를 못 쓰면 글을 선택 상태로 만들어 직접 복사하게 한다.
    const r = document.createRange();
    r.selectNodeContents(textEl);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    msg = S.copyManual;
  }
  const note = btn.parentElement.querySelector(".copy-note");
  note.textContent = msg;
  setTimeout(() => { note.textContent = ""; }, 2500);
}

function draftCard(label, text) {
  const body = h("p", { class: "draft-text" });
  body.textContent = text;
  const btn = h("button", { class: "copy", type: "button" }, S.copy);
  btn.addEventListener("click", () => copyText(text, body, btn));
  return h("section", { class: "draft" },
    h("h2", {}, label), body,
    h("div", { class: "copy-row" }, btn, h("span", { class: "copy-note", role: "status" })),
  );
}

function stepResult() {
  const out = [h("h1", {}, state.drafts ? S.resultTitle : S.resultErrorTitle), banner()];
  if (state.drafts) {
    out.push(draftCard(S.plainLabel, state.drafts.plain), draftCard(S.warmLabel, state.drafts.warm));
    out.push(h("p", { class: "caption" }, S.disclosure)); // 초안 바로 아래 작은 회색 글(실제·가짜 제공자 모두, 배너와 별개)
  } else {
    const msg = errorMessage(state.error);
    if (msg) out.push(h("div", { class: "err", role: "alert" }, msg));
    if (canRerun(state.error)) {
      const again = h("button", { class: "primary", type: "button" }, S.retry);
      again.addEventListener("click", async () => {
        again.disabled = true;
        again.textContent = S.busy;
        if (!(await makeDrafts())) { again.disabled = false; again.textContent = S.retry; }
      });
      out.push(again);
    }
  }
  out.push(h("div", { class: "actions" },
    h("button", { class: "secondary", type: "button", onclick: () => go(3) }, S.editStory),
    h("button", { class: "secondary", type: "button", onclick: () => {
      Object.assign(state, { situation: null, relation: null, customRelation: "", customTone: "", story: "", name: "", drafts: null, error: "" });
      go(1);
    } }, S.restart),
  ));
  return out;
}

// 모든 단계 바닥의 개인정보 줄과 안내 페이지 링크.
function privacyFooter() {
  return h("p", { class: "privacy", id: "privacy" },
    pickFooter(P.isFake),
    h("a", { href: S.privacyUrl, rel: "noopener" }, S.privacyLinkText));
}

function render() {
  // 뒤로가기·새로고침 등으로 앞 단계 값이 비어 있으면 그 단계로 돌려보낸다.
  if (state.step >= 2 && !state.situation) state.step = 1;
  else if (state.step >= 3 && !state.relation) state.step = 2;
  else if (state.step >= 3 && state.relation === C.id && !validateCustom({ text: state.customRelation, tone: state.customTone }).ok) state.step = 2;
  else if (state.step === 4 && !state.drafts && !errorMessage(state.error)) state.step = 3; // 보여 줄 것이 없으면 빈 결과 화면 대신 3단계
  const steps = { 1: stepSituation, 2: stepRelation, 3: stepStory, 4: stepResult };
  root.replaceChildren(header(state.step > 1), ...steps[state.step]().filter(Boolean), privacyFooter());
}

history.replaceState({ step: 1 }, "");
render();
