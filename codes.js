// MyGolf Tracker v2 - codes.js (숫자 티박스 코드 1~7 확정)

export const APP_VERSION = 'v2.0.0-skeleton';

// 티박스 숫자 코드 맵 (Noir=1 ~ Orange=7)
export const TEE_CODE_NUMBERS = {
  Noir: 1,
  Blanc: 2,
  Jaune: 3,
  Bleu: 4,
  Rouge: 5,
  Violet: 6,
  Orange: 7,
};

export const TEE_NUMBER_TO_KEY = {
  1: 'Noir',
  2: 'Blanc',
  3: 'Jaune',
  4: 'Bleu',
  5: 'Rouge',
  6: 'Violet',
  7: 'Orange',
};

// 프랑스 ffgolf 표준 7색 티박스 (key = 숫자 코드 1~7)
export const TEE_CODES = {
  1: { code: 1, key: 'Noir',   label: 'Noir',   ko: '블랙',     color: '#111111', border: '#111111', text: '#FFFFFF' },
  2: { code: 2, key: 'Blanc',  label: 'Blanc',  ko: '화이트',   color: '#FFFFFF', border: '#333333', text: '#111111' },
  3: { code: 3, key: 'Jaune',  label: 'Jaune',  ko: '옐로우',   color: '#FFD43B', border: '#C99A00', text: '#111111' },
  4: { code: 4, key: 'Bleu',   label: 'Bleu',   ko: '블루',     color: '#3B82F6', border: '#1D4ED8', text: '#FFFFFF' },
  5: { code: 5, key: 'Rouge',  label: 'Rouge',  ko: '레드',     color: '#EF4444', border: '#B91C1C', text: '#FFFFFF' },
  6: { code: 6, key: 'Violet', label: 'Violet', ko: '바이올렛', color: '#8B5CF6', border: '#6D28D9', text: '#FFFFFF' },
  7: { code: 7, key: 'Orange', label: 'Orange', ko: '오렌지',   color: '#F97316', border: '#C2410C', text: '#FFFFFF' },
};

export const TEE_ORDER = [1, 2, 3, 4, 5, 6, 7];

// 티박스 성별 구분
export const TEE_GENDER_CODES = {
  M: '남자용',
  F: '여자용',
  U: '남여공용',
};

// 코스 세그먼트 구분 (18H 정규코스를 전반/후반 9H로 분리 저장 대비)
export const COURSE_SEGMENT_CODES = {
  FULL: '18H 전체',
  ALLER: 'Aller (전반 9H)',
  RETOUR: 'Retour (후반 9H)',
};

// 게임 방식 / 샷 기록 모드
export const GAME_MODES = {
  stroke: '일반 스트로크',
  rotation6: '좌충우돌 (6홀 로테이션)',
};

export const SHOT_LOG_MODES = {
  detailed: '상세 입력',
  simple: '간단 입력',
};

// 기본 클럽 카탈로그 (보유/가방 설정용)
export const DEFAULT_BAG_CLUBS = [
  { code: 'DR',  name: '드라이버',     model: 'Ping G430',    carry: 210, owned: true,  inBag: true },
  { code: '3W',  name: '3번 우드',      model: 'Ping G430 3W', carry: 190, owned: true,  inBag: true },
  { code: '3U',  name: '3번 유틸리티',  model: '3U',           carry: 175, owned: true,  inBag: true },
  { code: '5U',  name: '5번 유틸리티',  model: '5U',           carry: 160, owned: true,  inBag: false },
  { code: '6U',  name: '6번 유틸리티',  model: 'Ping G440',    carry: 115, owned: true,  inBag: true },
  { code: '5I',  name: '5번 아이언',    model: '5I',           carry: 150, owned: true,  inBag: false },
  { code: '6I',  name: '6번 아이언',    model: '6I',           carry: 140, owned: true,  inBag: false },
  { code: '7I',  name: '7번 아이언',    model: '7I',           carry: 130, owned: true,  inBag: true },
  { code: '8I',  name: '8번 아이언',    model: '8I',           carry: 120, owned: true,  inBag: true },
  { code: '9I',  name: '9번 아이언',    model: '9I',           carry: 110, owned: true,  inBag: true },
  { code: 'PW',  name: '피칭 웨지',     model: 'PW',           carry: 100, owned: true,  inBag: true },
  { code: '52W', name: '52도 웨지',     model: 'Vokey 2025',   carry: 90,  owned: true,  inBag: true },
  { code: '56W', name: '56도 웨지',     model: 'Vokey 2024',   carry: 80,  owned: true,  inBag: true },
  { code: '60W', name: '60도 웨지',     model: 'Vokey 2025',   carry: 70,  owned: true,  inBag: false },
  { code: 'PT',  name: '퍼터',          model: 'L.A.B DF3',    carry: 0,   owned: true,  inBag: true },
];

export function normalizeTeeCode(teeCode) {
  if (typeof teeCode === 'number') {
    return TEE_CODES[teeCode] ? teeCode : 3;
  }
  const str = String(teeCode ?? '').trim();
  if (/^[1-7]$/.test(str)) return Number(str);
  const lower = str.toLowerCase();
  const byName = {
    noir: 1, black: 1, 블랙: 1,
    blanc: 2, white: 2, 화이트: 2,
    jaune: 3, yellow: 3, 옐로우: 3,
    bleu: 4, blue: 4, 블루: 4,
    rouge: 5, red: 5, 레드: 5,
    violet: 6, purple: 6, 바이올렛: 6,
    orange: 7, 오렌지: 7,
  };
  return byName[lower] || 3;
}

export function normalizeGenderScope(genderScope) {
  const g = String(genderScope ?? 'U').trim().toUpperCase();
  return ['M', 'F', 'U'].includes(g) ? g : 'U';
}

export function makeTeeVariantKey(teeCode, genderScope = 'U') {
  return `${normalizeTeeCode(teeCode)}__${normalizeGenderScope(genderScope)}`;
}

export function getTeeInfo(teeCode) {
  const code = normalizeTeeCode(teeCode);
  return TEE_CODES[code] || TEE_CODES[3];
}
