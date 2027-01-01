// MyGolf Tracker v2 - db.js (IndexedDB v2 스키마 뼈대)

const DB_NAME = 'MyGolfTrackerV2';
const DB_VERSION = 1;

let dbInstance = null;

export function openDB() {
  if (dbInstance) return Promise.resolve(dbInstance);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      // 1. 골프장 (공유 대비 created_by / source_type 메타데이터 포함)
      if (!db.objectStoreNames.contains('courses')) {
        const store = db.createObjectStore('courses', { keyPath: 'id' });
        store.createIndex('name', 'name', { unique: false });
      }

      // 2. 코스 레이아웃 (Aller / Retour / Full 구분)
      if (!db.objectStoreNames.contains('course_layouts')) {
        const store = db.createObjectStore('course_layouts', { keyPath: 'id' });
        store.createIndex('course_id', 'course_id', { unique: false });
      }

      // 3. 티박스 (성별 구분 + CR/SR/총거리 + 홀별 거리)
      if (!db.objectStoreNames.contains('course_tees')) {
        const store = db.createObjectStore('course_tees', { keyPath: 'id' });
        store.createIndex('layout_id', 'layout_id', { unique: false });
      }

      // 4. 홀 정보 (Par / HCP)
      if (!db.objectStoreNames.contains('course_holes')) {
        const store = db.createObjectStore('course_holes', { keyPath: 'id' });
        store.createIndex('layout_id', 'layout_id', { unique: false });
      }

      // 5. 내 정보 (동반자/플레이어와 분리)
      if (!db.objectStoreNames.contains('user_profile')) {
        db.createObjectStore('user_profile', { keyPath: 'id' });
      }

      // 6. 동반자 / 플레이어 마스터 (Multi Play 확장 대비)
      if (!db.objectStoreNames.contains('players')) {
        db.createObjectStore('players', { keyPath: 'id' });
      }

      // 7. 라운드 & 샷 기록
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

// --- 골프장/코스 조회·저장 헬퍼 (뼈대) ---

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
  const target = courses.find((c) => c.name.trim().toLowerCase() === courseName.trim().toLowerCase());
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
  const courseId = 'course_' + courseName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const layoutId = courseId + '__' + layoutName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_') + '__' + holeCount;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['courses', 'course_layouts', 'course_tees', 'course_holes'], 'readwrite');
    tx.objectStore('courses').put({
      id: courseId,
      name: courseName.trim(),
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
      teeStore.put({
        id: `${layoutId}__${t.tee_code}`,
        layout_id: layoutId,
        tee_code: t.tee_code,
        gender_scope: t.gender_scope, // 'M' | 'F' | 'U'
        cr: t.cr,
        sr: t.sr,
        total_meters: t.total_meters,
        hole_distances: t.hole_distances,
        updated_at: now,
      });
    });

    const holeStore = tx.objectStore('course_holes');
    holes.forEach((h) => {
      holeStore.put({
        id: `${layoutId}__h${h.hole_number}`,
        layout_id: layoutId,
        hole_number: h.hole_number,
        par: h.par,
        hcp: h.hcp,
      });
    });

    tx.oncomplete = () => resolve({ courseId, layoutId });
    tx.onerror = () => reject(tx.error);
  });
}
