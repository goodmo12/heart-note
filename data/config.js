// 화면 문구·선택지·검증 한도. 로직은 이 값만 읽는다.
// JSON 대신 JS 모듈: 데이터를 불러오려고 네트워크를 쓰지 않고, 구형 휴대폰에서도 import 되도록.
// 「전송 0 원칙」(사용자 글이 화면 밖으로 나가지 않음)은 가짜 제공자를 쓰는 동안에만 성립한다.
// 실제 AI 제공자(isFake=false)를 쓰면 글이 외부로 나가므로 안내 문구(storyHintReal)와 함께 바뀐다.
export default {
  limits: { storyMin: 5, storyMax: 200, nameMax: 20, draftMax: 600, rawMax: 4000 },

  // relations = 이 상황에서 고를 수 있는 관계 id. promptNote = 프롬프트 user 블록에 실리는 상황 설명.
  situations: [
    {
      id: "birthday",
      label: "생일",
      desc: "생일을 축하해요",
      relations: ["friend", "partner", "coworker", "senior", "elder"],
      promptNote: "받는 사람의 생일을 축하하는 글.",
      placeholders: [
        "작년 생일에 같이 케이크 사 들고 야식 먹었던 일",
        "내가 힘들 때 말없이 커피를 사 들고 와 줬던 일",
      ],
    },
    {
      id: "wedding",
      label: "결혼",
      desc: "결혼을 축하해요",
      relations: ["friend", "coworker", "senior"],
      promptNote: "받는 사람의 결혼을 축하하는 글.",
      placeholders: [
        "대학 때 밤새 과제하다 같이 라면 끓여 먹었던 일",
        "첫 직장에서 같이 야근하며 서로 버텨 주던 일",
      ],
    },
    {
      id: "rolling",
      label: "롤링페이퍼",
      desc: "퇴사·송별",
      relations: ["friend", "coworker", "senior", "elder"],
      promptNote: "떠나는 사람에게 쓰는 글. 퇴사·졸업·전근 중 무엇인지 모르므로 단정하지 말고, 사용자가 적은 경우에만 언급한다.",
      placeholders: [
        "프로젝트 마감 전날 같이 남아서 끝까지 마무리했던 일",
        "점심마다 같이 산책하며 이야기 나누던 일",
        "처음 입사했을 때 모르는 걸 친절히 알려 주셨던 일",
      ],
    },
  ],

  // tone = 실제 문장 끝맺음. 프롬프트와 가짜 문장 모두 이 값 하나를 따른다.
  relations: [
    { id: "friend", label: "친구", tone: "반말", callExample: "예: 민수" },
    { id: "partner", label: "연인·배우자", tone: "반말", callExample: "예: 자기" },
    { id: "coworker", label: "직장 동료·후배", tone: "해요체", callExample: "예: 민수 씨" },
    { id: "senior", label: "윗사람", desc: "상사·선배·선생님", tone: "합니다체", callExample: "예: 김 부장님" },
    { id: "elder", label: "부모님·집안 어른", tone: "공손한 해요체", callExample: "예: 어머니" },
  ],

  // 「직접 입력」 관계: 모든 상황에서 고를 수 있다. 말투는 반드시 사용자가 고른다(글에서 짐작하지 않는다).
  custom: {
    id: "custom",
    label: "직접 입력",
    desc: "목록에 없는 사이",
    min: 2,
    max: 20,
    callExample: "예: 민수 선배",
    textLabel: "어떤 사이인가요?",
    textPlaceholder: "예: 동아리 선배, 처남, 담임 선생님",
    toneLabel: "말투를 골라 주세요",
    tones: [
      { id: "반말", examples: { birthday: "생일 축하해", wedding: "결혼 축하해", rolling: "그동안 고마웠어" } },
      { id: "해요체", examples: { birthday: "생일 축하해요", wedding: "결혼 축하해요", rolling: "그동안 고마웠어요" } },
      { id: "합니다체", examples: { birthday: "생일 축하드립니다", wedding: "결혼을 축하드립니다", rolling: "그동안 감사했습니다" } },
      { id: "공손한 해요체", examples: { birthday: "생신 축하드려요", wedding: "결혼 축하드려요", rolling: "그동안 감사드려요" } },
    ],
    next: "다음",
    errEmpty: "어떤 사이인지 적어 주세요.",
    errShort: "{min}자 이상 적어 주세요. (지금 {n}자)",
    errLong: "{max}자 이하로 줄여 주세요. (지금 {n}자)",
    errTone: "말투를 하나 골라 주세요.",
  },

  strings: {
    appTitle: "마음 전하기 문구 도우미",
    stepLabel: "{n}/{total}단계",
    back: "이전",
    lead: "함께한 일 하나만 적으면, 보낼 문구 초안 두 개를 써 드려요.", // 첫 화면 맨 위 한 줄(이 도구가 무엇을 해 주는지)
    step1Title: "어떤 마음을 전할까요?",
    step2Title: "누구에게 보내나요?",
    step3Title: "함께한 일을 하나만 적어 주세요",
    storyLabel: "함께한 일 하나",
    // 제공자의 isFake에 따라 pickHint()가 하나를 고른다.
    storyHintFake: "구체적일수록 문구가 살아나요. 적은 내용은 이 화면 밖으로 나가지 않아요.",
    storyHintReal: "적은 내용은 문구를 만들려고 Google AI로 보내져요(학습엔 안 쓰여요). 전화번호·주소는 적지 마세요.",
    storyPlaceholderPrefix: "예: ",
    counter: "{n} / {max}자",
    nameLabel: "받는 사람을 부르는 말 (선택)",
    nameHint: "적은 그대로 불러요. 반말이면 '아/야'가 붙을 수 있어요.",
    makeBtn: "문구 만들기",
    busy: "만드는 중…",
    errStoryEmpty: "함께한 일을 적어 주세요.",
    errStoryShort: "조금만 더 적어 주세요. 최소 {min}자가 필요해요. (지금 {n}자)",
    errStoryLong: "너무 길어요. {max}자 이하로 줄여 주세요. (지금 {n}자)",
    errStoryUnits: "기호나 이모지가 너무 많아요. 조금 줄여 주세요.",
    errNameLong: "부르는 말은 {max}자 이하로 적어 주세요. (지금 {n}자)",
    resultTitle: "문구 초안이 나왔어요",
    resultErrorTitle: "문구를 만들지 못했어요",
    banner: "시험판: 아직 AI 연결 전이라 정해 둔 예시 문장입니다.",
    reason: "적어 주신 '함께한 일'을 넣어 썼어요", // 결과 화면 두 초안 위의 까닭 한 줄
    plainLabel: "담백하게",
    warmLabel: "따뜻하게",
    copy: "복사",
    copied: "복사했습니다",
    copyManual: "선택했어요. 길게 눌러 복사해 주세요.", // 터치 기기
    copyManualPc: "선택했어요. Ctrl+C(맥은 ⌘C)로 복사해 주세요.", // 마우스·키보드 기기
    phoneAsk: "전화번호가 들어 있어요. 빼고 보낼까요?",
    phoneStrip: "빼고 보내기",
    phoneKeep: "그대로 보내기",
    restart: "처음부터",
    editStory: "함께한 일 고치기",
    retry: "다시 만들기",
    disclosure: "AI가 만든 초안이에요. 내 말로 다듬어 보내 주세요.", // 결과 화면 초안 카드 바로 아래의 작은 회색 글(상자·배너 아님)
    // 아래 바닥 줄은 제공자에 따라 pickFooter()가 고른다. 실제 제공자 문구만 「보내져요」라고 말한다.
    footerReal: "만 18세 이상 이용 · 적은 내용은 문구를 만들 때만 Google AI로 보내져요 · ",
    footerFake: "만 18세 이상 이용 · ", // 가짜 제공자에서는 「보내져요」라고 말하지 않는다
    privacyLinkText: "개인정보 처리방침",
    privacyUrl: "https://secondbranch.kr/privacy-web.html", // 이 파일에서 https 주소는 이 하나뿐(static 테스트가 확인)
  },

  // 오류 종류별 화면 문구(사용자 탓으로 읽히지 않게). blocked만 함께한 일을 고쳐 보라고 한다. aborted는 아무것도 보이지 않는다.
  errorMessages: {
    timeout: "응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.",
    offline: "인터넷 연결을 확인한 뒤 다시 시도해 주세요.",
    // 지출 상한(월 단위)·선불 잔액·분당 한도가 모두 이 글로 온다. 언제 풀리는지 알 수 없어 「내일」·「잠시」를 약속하지 않는다.
    quota: "지금은 쉬고 있어요. 나중에 다시 와 주세요.",
    denied: "지금은 문구를 만들 수 없어요. 나중에 다시 와 주세요.", // 새로고침으로 풀리지 않는 거절이라 새로고침을 시키지 않는다
    // 이 브라우저·네트워크에서 확인 절차(reCAPTCHA·App Check)나 SDK 불러오기가 막힘: 기다려도 안 되니 바로 알린다.
    "browser-blocked": "이 브라우저(또는 네트워크)에서는 문구를 만들 수 없어요. 다른 브라우저나 휴대폰 데이터로 열어 주세요.",
    config: "지금은 문구를 만들 수 없어요. 나중에 다시 와 주세요.",
    // 안전 필터로 막힘(blocked)·템플릿의 거절 꼴(refused)·결과의 욕설 그물(filtered)은 같은 글. 같은 입력은 같은 결과라 다시 만들기 단추는 없다.
    blocked: "이런 내용으로는 만들 수 없어요. 전하고 싶은 마음을 다시 적어 주세요.",
    refused: "이런 내용으로는 만들 수 없어요. 전하고 싶은 마음을 다시 적어 주세요.",
    filtered: "이런 내용으로는 만들 수 없어요. 전하고 싶은 마음을 다시 적어 주세요.",
    "bad-output": "문구를 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
    server: "문구를 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
    unknown: "문구를 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
    "too-long":"문구가 너무 길어져 만들지 못했어요. 함께한 일을 조금 줄여 다시 시도해 주세요.",
    unsupported: "이 브라우저에서는 문구 만들기를 쓸 수 없어요. 최신 브라우저로 열어 주세요.",
    aborted: "",
  },
};
