// MyGolf Tracker v2 - codes.js (숫자 티박스 코드 1~7 확정 + 클럽 종류 코드)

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

// 클럽 종류 코드
// - W, U, I: 번호 입력 (예: 2번 우드, 3번 우드, 1번 아이언)
// - WG: 로프트/도수 입력 (예: 56도, 60도)
// - DR, PW, SW, AW, GW, LW, PT: 번호 입력 비활성
export const CLUB_TYPES = [
  { code: 'DR', label: '드라이버 (DR)',      needsNumber: false, unit: '',   placeholder: '' },
  { code: 'W',  label: '우드 (W)',           needsNumber: true,  unit: '번', placeholder: '번호 (예: 3)' },
  { code: 'U',  label: '유틸 (U)',           needsNumber: true,  unit: '번', placeholder: '번호 (예: 3)' },
  { code: 'I',  label: '아이언 (I)',         needsNumber: true,  unit: '번', placeholder: '번호 (예: 5)' },
  { code: 'WG', label: '웨지 (WG)',          needsNumber: true,  unit: '도', placeholder: '도수 (예: 56)' },
  { code: 'PW', label: '피칭웨지 (PW)',      needsNumber: false, unit: '',   placeholder: '' },
  { code: 'SW', label: '샌드웨지 (SW)',      needsNumber: false, unit: '',   placeholder: '' },
  { code: 'AW', label: '어프로치 웨지 (AW)', needsNumber: false, unit: '',   placeholder: '' },
  { code: 'GW', label: '갭웨지 (GW)',        needsNumber: false, unit: '',   placeholder: '' },
  { code: 'LW', label: '로브웨지 (LW)',      needsNumber: false, unit: '',   placeholder: '' },
  { code: 'PT', label: '퍼터 (PT)',          needsNumber: false, unit: '',   placeholder: '' },
];

export const CLUB_TYPE_MAP = Object.fromEntries(CLUB_TYPES.map((t) => [t.code, t]));

export function formatClubDisplayName(type, number = '') {
  const t = String(type || '').trim().toUpperCase();
  const rawNum = String(number ?? '').trim().replace(/번|도|°$/g, '').trim();
  const info = CLUB_TYPE_MAP[t];
  if (!info) return t;
  if (info.needsNumber && rawNum) {
    return `${rawNum}${info.unit} ${info.label.split(' ')[0]}`;
  }
  return info.label;
}

export function formatClubDisplayCode(type, number = '') {
  const t = String(type || '').trim().toUpperCase();
  const rawNum = String(number ?? '').trim().replace(/번|도|°$/g, '').trim();
  const info = CLUB_TYPE_MAP[t];
  if (info?.needsNumber && rawNum) {
    return info.unit === '도' ? `${rawNum}°` : `${rawNum}${t}`;
  }
  return t;
}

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

// 기본 클럽 카탈로그 (초기값 비움 — 사용자가 직접 추가)
export const DEFAULT_BAG_CLUBS = [];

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
