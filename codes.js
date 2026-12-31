// MyGolf Tracker V2 - Shared Codes & Constants
export const TEE_CODES = {
  1: { code: 1, key: 'noir',   labelKo: '블랙',     labelFr: 'Noir',   color: '#1f2937' },
  2: { code: 2, key: 'blanc',  labelKo: '화이트',   labelFr: 'Blanc',  color: '#f3f4f6' },
  3: { code: 3, key: 'jaune',  labelKo: '옐로우',   labelFr: 'Jaune',  color: '#eab308' },
  4: { code: 4, key: 'bleu',   labelKo: '블루',     labelFr: 'Bleu',   color: '#2563eb' },
  5: { code: 5, key: 'rouge',  labelKo: '레드',     labelFr: 'Rouge',  color: '#dc2626' },
  6: { code: 6, key: 'violet', labelKo: '바이올렛', labelFr: 'Violet', color: '#7c3aed' },
  7: { code: 7, key: 'orange', labelKo: '오렌지',   labelFr: 'Orange', color: '#ea580c' }
};

export const TEE_ORDER = [1, 2, 3, 4, 5, 6, 7];

export const SOURCE_TYPES = {
  LOCAL: 'local',
  SHARED: 'shared',
  OFFICIAL: 'official'
};

export function getTeeLabel(teeCode, lang = 'ko') {
  const item = TEE_CODES[Number(teeCode)];
  if (!item) return `TEE ${teeCode}`;
  return lang === 'fr' ? item.labelFr : item.labelKo;
}

export function createUid(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function nowIso() {
  return new Date().toISOString();
}
