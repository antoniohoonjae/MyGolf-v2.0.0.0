// MyGolf Tracker v2 - db.js (IndexedDB v2 스키마 + 프로필/가방 저장 지원)

const DB_NAME = 'MyGolfTrackerV2';
const DB_VERSION = 1;

let dbInstance = null;

function normalizeGenderScope(genderScope) {
  const g = String(genderScope ?? 'U').trim().toUpperCase();
  return ['M', 'F', 'U'].includes(g) ? g : 'U';
}

function normalizeTeeCodeNum(teeCode) {
  if (typeof teeCode === 'number' && teeCode >= 1 && teeCode <= 7) return teeCode;
  const s = String(teeCode ?? '').trim();
  if (/^[1-7]$/.test(s)) return Number(s);
  const map = {
    noir: 1, blanc: 2, jaune: 3, bleu: 4, rouge: 5, violet: 6, orange: 7,
  };
  return map[s.toLowerCase()] || 3;
}

function normalizeNumberOrEmpty(val) {
  if (val === '' || val === null || val === undefined) return '';
  const n = Number(val);
  return Number.isFinite(n) ? n : '';
}

export function normalizeSearchText(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .toLowerCase()
    .trim();
}

export function openDB() {
  if (dbInstance) return Promise.resolve(dbInstance);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains('courses')) {
        const store = db.createObjectStore('courses', { keyPath: 'id' });
        store.createIndex('name', 'name', { unique: false });
      }
      if (!db.objectStoreNames.contains('course_layouts')) {
        const store = db.createObjectStore('course_layouts', { keyPath: 'id' });
        store.createIndex('course_id', 'course_id', { unique: false });
      }
      if (!db.objectStoreNames.contains('course_tees')) {
        const store = db.createObjectStore('course_tees', { keyPath: 'id' });
        store.createIndex('layout_id', 'layout_id', { unique: false });
      }
      if (!db.objectStoreNames.contains('course_holes')) {
        const store = db.createObjectStore('course_holes', { keyPath: 'id' });
        store.createIndex('layout_id', 'layout_id', { unique: false });
      }
      if (!db.objectStoreNames.contains('user_profile')) {
        db.createObjectStore('user_profile', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('players')) {
        db.createObjectStore('players', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('rounds')) {
        db.createObjectStore('rounds', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('shots')) {
        const store = db.createObjectStore('shots', { keyPath: 'id' });
        store.createIndex('round_id', 'round_id', { unique: false });
      }
    };
    req.onsuccess = (event) => {
      dbInstance = event.target.result;
      resolve(dbInstance);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getUserProfile() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('user_profile', 'readonly');
    const req = tx.objectStore('user_profile').get('me');
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function saveUserProfile(profile) {
  const db = await openDB();
  const now = new Date().toISOString();
  const rawTee = profile?.defaultTeeCode;
  const rawGender = String(profile?.gender ?? '').trim().toUpperCase();
  const record = {
    id: 'me',
    name: String(profile?.name ?? '').trim(),
    handicapGross: normalizeNumberOrEmpty(profile?.handicapGross),
    defaultTeeCode: (rawTee === '' || rawTee === null || rawTee === undefined)
      ? ''
      : normalizeTeeCodeNum(rawTee),
    gender: ['M', 'F'].includes(rawGender) ? rawGender : '',
    clubs: Array.isArray(profile?.clubs) ? profile.clubs.map((c, idx) => ({
      id: c.id || `club_${idx + 1}`,
      type: String(c.type ?? '').trim().toUpperCase(),
      number: String(c.number ?? '').trim(),
      code: String(c.code ?? '').trim(),
      name: String(c.name ?? '').trim(),
      model: String(c.model ?? '').trim(),
      carry: normalizeNumberOrEmpty(c.carry),
      owned: Boolean(c.owned ?? c.inBag ?? true),
      inBag: Boolean(c.owned ?? true) && Boolean(c.inBag),
    })) : [],
    updated_at: now,
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction('user_profile', 'readwrite');
    tx.objectStore('user_profile').put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllCourses() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('courses', 'readonly');
    const req = tx.objectStore('courses').getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getLayoutsByCourseName(courseName) {
  const courses = await getAllCourses();
  const targetNorm = normalizeSearchText(courseName);
  const target = courses.find((c) => normalizeSearchText(c.name) === targetNorm);
  if (!target) return [];
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('course_layouts', 'readonly');
    const idx = tx.objectStore('course_layouts').index('course_id');
    const req = idx.getAll(target.id);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getTeesByLayoutId(layoutId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('course_tees', 'readonly');
    const idx = tx.objectStore('course_tees').index('layout_id');
    const req = idx.getAll(layoutId);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getCoursesWithDetails() {
  const courses = await getAllCourses();
  const results = [];
  for (const c of courses) {
    const layouts = await getLayoutsByCourseName(c.name);
    const detailedLayouts = [];
    for (const l of layouts) {
      const tees = await getTeesByLayoutId(l.id);
      detailedLayouts.push({ ...l, tees });
    }
    results.push({ ...c, layouts: detailedLayouts });
  }
  return results;
}

export async function saveCourseBundle({ courseName, layoutName, holeCount, segmentRole, tees, holes }) {
  const db = await openDB();
  const now = new Date().toISOString();
  const normCourse = normalizeSearchText(courseName).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const normLayout = normalizeSearchText(layoutName).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const courseId = 'course_' + normCourse;
  const layoutId = courseId + '__' + normLayout + '__' + holeCount;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['courses', 'course_layouts', 'course_tees', 'course_holes'], 'readwrite');
    tx.objectStore('courses').put({
      id: courseId,
      name: courseName.trim(),
      name_normalized: normalizeSearchText(courseName),
      country: 'FR',
      source_type: 'user',
      created_by: 'local-user',
      updated_at: now,
    });
    tx.objectStore('course_layouts').put({
      id: layoutId,
      course_id: courseId,
      layout_name: layoutName.trim(),
      hole_count: holeCount,
      segment_role: segmentRole,
      updated_at: now,
    });

    const teeStore = tx.objectStore('course_tees');
    tees.forEach((t) => {
      const teeCode = normalizeTeeCodeNum(t.tee_code);
      const genderScope = normalizeGenderScope(t.gender_scope);
      teeStore.put({
        id: `${layoutId}__${teeCode}__${genderScope}`,
        layout_id: layoutId,
        tee_code: teeCode,
        gender_scope: genderScope,
        cr: normalizeNumberOrEmpty(t.cr),
        sr: normalizeNumberOrEmpty(t.sr),
        total_meters: normalizeNumberOrEmpty(t.total_meters),
        hole_distances: (t.hole_distances || []).map(normalizeNumberOrEmpty),
        updated_at: now,
      });
    });

    const holeStore = tx.objectStore('course_holes');
    holes.forEach((h) => {
      holeStore.put({
        id: `${layoutId}__h${h.hole_number}`,
        layout_id: layoutId,
        hole_number: Number(h.hole_number),
        par: normalizeNumberOrEmpty(h.par),
        hcp: normalizeNumberOrEmpty(h.hcp),
      });
    });

    tx.oncomplete = () => resolve({ courseId, layoutId });
    tx.onerror = () => reject(tx.error);
  });
}
