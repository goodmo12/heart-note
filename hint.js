import config from "./data/config.js?v=2026-12-09e";

// 3단계 안내 문구: isFake가 정확히 true일 때만 「밖으로 나가지 않아요」. 그 밖의 값(false·"false"·1·undefined)은 외부 전송을 알린다.
export const pickHint = (isFake) => (isFake === true ? config.strings.storyHintFake : config.strings.storyHintReal);

// 모든 화면 바닥의 개인정보 줄: 가짜 제공자(?fake, 로컬)에서는 「보내져요」라고 말하지 않는다.
export const pickFooter = (isFake) => (isFake === true ? config.strings.footerFake : config.strings.footerReal);
