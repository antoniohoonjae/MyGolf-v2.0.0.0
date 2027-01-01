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
        gender_scope: t.gender_scope,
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
