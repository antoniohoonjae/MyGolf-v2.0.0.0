// MyGolf Tracker v2 - codes.js (공통 코드 사전 뼈대)

export const APP_VERSION = 'v2.0.0-skeleton';

// 프랑스 ffgolf 표준 7색 티박스
export const TEE_CODES = {
  Noir:   { code: 'Noir',   label: 'Noir',   ko: '블랙',   color: '#111111', border: '#111111', text: '#FFFFFF' },
  Blanc:  { code: 'Blanc',  label: 'Blanc',  ko: '화이트', color: '#FFFFFF', border: '#333333', text: '#111111' },
  Jaune:  { code: 'Jaune',  label: 'Jaune',  ko: '옐로우', color: '#FFD43B', border: '#C99A00', text: '#111111' },
  Bleu:   { code: 'Bleu',   label: 'Bleu',   ko: '블루',   color: '#3B82F6', border: '#1D4ED8', text: '#FFFFFF' },
  Rouge:  { code: 'Rouge',  label: 'Rouge',  ko: '레드',   color: '#EF4444', border: '#B91C1C', text: '#FFFFFF' },
  Violet: { code: 'Violet', label: 'Violet', ko: '바이올렛', color: '#8B5CF6', border: '#6D28D9', text: '#FFFFFF' },
  Orange: { code: 'Orange', label: 'Orange', ko: '오렌지', color: '#F97316', border: '#C2410C', text: '#FFFFFF' },
};

export const TEE_ORDER = ['Noir', 'Blanc', 'Jaune', 'Bleu', 'Rouge', 'Violet', 'Orange'];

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

export function getTeeInfo(teeCode) {
  return TEE_CODES[teeCode] || TEE_CODES.Jaune;
}
