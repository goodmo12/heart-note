// 사용자 글 정리(검증·프롬프트·가짜 제공자가 모두 이 함수들을 쓴다).
// clean: NFC 정규화 → 줄바꿈·탭은 공백 → 제어문자·서식문자(ZWJ U+200D 제외)·한글 채움문자 제거 → 공백 하나로 → 앞뒤 공백 제거.
// 보이지 않는 글자는 소스에 그대로 쓰지 않고 \u 이스케이프로만 적는다.
export function clean(s) {
  return String(s ?? "")
    .normalize("NFC")
    .replace(/[\n\r\t\v\f]/g, " ")
    .replace(/\p{Cc}/gu, "")
    .replace(/(?!\u200D)\p{Cf}/gu, "")
    .replace(/[\u3164\u115F\u1160\uFFA0]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// 글감 정리: clean + 프롬프트 구분 기호(<<< >>>)가 다시 만들어지지 않게 안정될 때까지 제거.
// 검증(validate)과 프롬프트(buildPrompt)·가짜 제공자가 같은 글을 보도록 이 함수 하나를 쓴다.
export function material(s) {
  let t = clean(s);
  for (let prev = null; prev !== t; ) {
    prev = t;
    t = t.replace(/<<<|>>>/g, "");
  }
  return clean(t);
}

// 직접 입력 관계 글: material + 콜론(: ：)·대괄호([ ] ［ ］) 제거. 관계 이름에는 필요 없고,
// 프롬프트의 「말투:」 같은 항목이나 [담백] 표시를 흉내 내는 데 쓰일 수 있다.
// 지운 뒤 구분 기호가 다시 생길 수 있어 material을 한 번 더 건다.
export function relationText(s) {
  return material(material(s).replace(/[:：\[\]［］]/g, ""));
}

// 글자(문자·숫자)가 하나라도 있는가. 점·기호·보이지 않는 글자뿐인 글을 거른다.
export const hasLetter = (s) => /[\p{L}\p{N}]/u.test(s);
