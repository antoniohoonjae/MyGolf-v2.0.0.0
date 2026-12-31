// MyGolf Tracker V2 - Course Master & My Profile IndexedDB Helpers
import { createUid, nowIso } from './codes.js';

export const COURSE_DB_NAME = 'MyGolfTrackerCoursesDB_v2';
export const COURSE_DB_VERSION = 2;

export const STORES = {
  CLUBS: 'clubs',
  COURSES: 'courses',
  HOLES: 'course_holes',
  TEE_SPECS: 'hole_tee_specs',
  MY_PROFILE: 'my_profile'
};

export function openCourseDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(COURSE_DB_NAME, COURSE_DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORES.CLUBS)) {
        const clubStore = db.createObjectStore(STORES.CLUBS, { keyPath: 'club_uid' });
        clubStore.createIndex('by_name', 'name', { unique: false });
        clubStore.createIndex('by_updated_at', 'updated_at', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.COURSES)) {
        const courseStore = db.createObjectStore(STORES.COURSES, { keyPath: 'course_uid' });
        courseStore.createIndex('by_club_uid', 'club_uid', { unique: false });
        courseStore.createIndex('by_name', 'name', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.HOLES)) {
        const holeStore = db.createObjectStore(STORES.HOLES, { keyPath: 'hole_uid' });
        holeStore.createIndex('by_course_uid', 'course_uid', { unique: false });
        holeStore.createIndex('by_course_hole', ['course_uid', 'hole_no'], { unique: true });
      }

      if (!db.objectStoreNames.contains(STORES.TEE_SPECS)) {
        const specStore = db.createObjectStore(STORES.TEE_SPECS, { keyPath: 'spec_uid' });
        specStore.createIndex('by_hole_uid', 'hole_uid', { unique: false });
        specStore.createIndex('by_course_uid', 'course_uid', { unique: false });
        specStore.createIndex('by_hole_tee', ['hole_uid', 'tee_code'], { unique: true });
      }

      if (!db.objectStoreNames.contains(STORES.MY_PROFILE)) {
        db.createObjectStore(STORES.MY_PROFILE, { keyPath: 'profile_id' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readByKey(db, storeName, key) {
  const tx = db.transaction(storeName, 'readonly');
  const val = await reqToPromise(tx.objectStore(storeName).get(key));
  await txDone(tx);
  return val || null;
}

export function createDefaultProfile() {
  return {
    profile_id: 'self',
    display_name: '',
    gender: '',
    default_tee: null,
    handicap_index: '',
    handicap_source: 'manual',
    linked_cloud_uid: null,
    rev: 0,
    updated_at: null
  };
}

export async function getMyProfile() {
  const db = await openCourseDB();
  const saved = await readByKey(db, STORES.MY_PROFILE, 'self');
  if (!saved) return createDefaultProfile();
  return {
    ...createDefaultProfile(),
    ...saved,
    profile_id: 'self'
  };
}

export async function saveMyProfile(input) {
  const db = await openCourseDB();
  const existing = await readByKey(db, STORES.MY_PROFILE, 'self');
  const rawTee = input?.default_tee;
  const parsedTee =
    rawTee === '' || rawTee === null || rawTee === undefined ? null : Number(rawTee);
  const rawHandi = input?.handicap_index;
  const parsedHandi =
    rawHandi === '' || rawHandi === null || rawHandi === undefined ? '' : Number(rawHandi);

  const record = {
    profile_id: 'self',
    display_name: String(input?.display_name || '').trim(),
    gender: String(input?.gender || '').trim(),
    default_tee: Number.isFinite(parsedTee) ? parsedTee : null,
    handicap_index: parsedHandi === '' || Number.isNaN(parsedHandi) ? '' : parsedHandi,
    handicap_source: ['manual', 'whs', 'avg18'].includes(input?.handicap_source)
      ? input.handicap_source
      : 'manual',
    linked_cloud_uid: input?.linked_cloud_uid || existing?.linked_cloud_uid || null,
    rev: (existing?.rev || 0) + 1,
    updated_at: nowIso()
  };

  const tx = db.transaction(STORES.MY_PROFILE, 'readwrite');
  tx.objectStore(STORES.MY_PROFILE).put(record);
  await txDone(tx);
  return record;
}

export async function getAllCoursesBundle() {
  const db = await openCourseDB();
  const tx = db.transaction(
    [STORES.CLUBS, STORES.COURSES, STORES.HOLES, STORES.TEE_SPECS],
    'readonly'
  );

  const [clubs, courses, holes, specs] = await Promise.all([
    reqToPromise(tx.objectStore(STORES.CLUBS).getAll()),
    reqToPromise(tx.objectStore(STORES.COURSES).getAll()),
    reqToPromise(tx.objectStore(STORES.HOLES).getAll()),
    reqToPromise(tx.objectStore(STORES.TEE_SPECS).getAll())
  ]);
  await txDone(tx);

  const clubMap = new Map(clubs.map((c) => [c.club_uid, c]));
  const specsByHole = new Map();
  for (const s of specs) {
    const arr = specsByHole.get(s.hole_uid) || [];
    arr.push(s);
    specsByHole.set(s.hole_uid, arr);
  }

  const holesByCourse = new Map();
  for (const h of holes) {
    const arr = holesByCourse.get(h.course_uid) || [];
    arr.push({
      ...h,
      tee_specs: (specsByHole.get(h.hole_uid) || []).sort((a, b) => a.tee_code - b.tee_code)
    });
    holesByCourse.set(h.course_uid, arr);
  }

  const courseItems = courses.map((course) => ({
    club: clubMap.get(course.club_uid) || null,
    course,
    holes: (holesByCourse.get(course.course_uid) || []).sort((a, b) => a.hole_no - b.hole_no)
  }));

  courseItems.sort((a, b) => {
    const an = `${a.club?.name || ''} ${a.course?.name || ''}`.trim();
    const bn = `${b.club?.name || ''} ${b.course?.name || ''}`.trim();
    return an.localeCompare(bn, 'ko');
  });

  return { clubs, courses, holes, specs, courseItems };
}

export async function saveCourseBundle(payload) {
  const db = await openCourseDB();
  const now = nowIso();

  const actor = (
    payload.course?.updated_by ||
    payload.course?.created_by ||
    payload.club?.created_by ||
    'unknown'
  ).trim();

  const clubUid = payload.club?.club_uid || createUid('club');
  const existingClub = await readByKey(db, STORES.CLUBS, clubUid);
  const clubRecord = {
    club_uid: clubUid,
    name: (payload.club?.name || '').trim(),
    country: (payload.club?.country || 'FR').trim(),
    region: (payload.club?.region || '').trim(),
    address: (payload.club?.address || '').trim(),
    created_by: existingClub?.created_by || payload.club?.created_by || actor,
    source_type: payload.club?.source_type || existingClub?.source_type || 'local',
    version: (existingClub?.version || 0) + 1,
    updated_at: now
  };

  const courseUid = payload.course?.course_uid || createUid('course');
  const existingCourse = await readByKey(db, STORES.COURSES, courseUid);

  const contributors = Array.isArray(existingCourse?.contributors)
    ? [...existingCourse.contributors]
    : [];
  contributors.push({
    by: actor,
    action: existingCourse ? 'update' : 'create',
    updated_at: now
  });

  const courseRecord = {
    course_uid: courseUid,
    club_uid: clubUid,
    name: (payload.course?.name || 'Main Course').trim(),
    hole_count: Number(payload.course?.hole_count) === 9 ? 9 : 18,
    par_total:
      payload.course?.par_total === '' || payload.course?.par_total == null
        ? null
        : Number(payload.course.par_total),
    tee_ratings_18: Array.isArray(payload.course?.tee_ratings_18)
      ? payload.course.tee_ratings_18
      : [],
    segments: Array.isArray(payload.course?.segments) ? payload.course.segments : [],
    created_by: existingCourse?.created_by || payload.course?.created_by || actor,
    updated_by: actor,
    source_type: payload.course?.source_type || existingCourse?.source_type || 'local',
    parent_course_uid: payload.course?.parent_course_uid || existingCourse?.parent_course_uid || null,
    contributors,
    version: (existingCourse?.version || 0) + 1,
    updated_at: now
  };

  const tx = db.transaction(
    [STORES.CLUBS, STORES.COURSES, STORES.HOLES, STORES.TEE_SPECS],
    'readwrite'
  );

  tx.objectStore(STORES.CLUBS).put(clubRecord);
  tx.objectStore(STORES.COURSES).put(courseRecord);

  const holeStore = tx.objectStore(STORES.HOLES);
  const specStore = tx.objectStore(STORES.TEE_SPECS);

  const oldHoles = await reqToPromise(holeStore.index('by_course_uid').getAll(courseUid));
  for (const h of oldHoles) holeStore.delete(h.hole_uid);

  const oldSpecs = await reqToPromise(specStore.index('by_course_uid').getAll(courseUid));
  for (const s of oldSpecs) specStore.delete(s.spec_uid);

  for (const h of payload.holes || []) {
    const holeUid = `${courseUid}_h${h.hole_no}`;
    holeStore.put({
      hole_uid: holeUid,
      course_uid: courseUid,
      hole_no: Number(h.hole_no),
      segment_uid: h.segment_uid || null,
      par: Number(h.par) || 4
    });

    for (const sp of h.tee_specs || []) {
      const teeCode = Number(sp.tee_code);
      specStore.put({
        spec_uid: `${holeUid}_t${teeCode}`,
        hole_uid: holeUid,
        course_uid: courseUid,
        tee_code: teeCode,
        distance_m:
          sp.distance_m === '' || sp.distance_m == null ? null : Number(sp.distance_m),
        coups_recus:
          sp.coups_recus === '' || sp.coups_recus == null ? null : Number(sp.coups_recus)
      });
    }
  }

  await txDone(tx);
  return { club: clubRecord, course: courseRecord };
}

export async function deleteCourse(courseUid) {
  const db = await openCourseDB();
  const tx = db.transaction([STORES.COURSES, STORES.HOLES, STORES.TEE_SPECS], 'readwrite');
  tx.objectStore(STORES.COURSES).delete(courseUid);

  const holeStore = tx.objectStore(STORES.HOLES);
  const specStore = tx.objectStore(STORES.TEE_SPECS);

  const oldHoles = await reqToPromise(holeStore.index('by_course_uid').getAll(courseUid));
  for (const h of oldHoles) holeStore.delete(h.hole_uid);

  const oldSpecs = await reqToPromise(specStore.index('by_course_uid').getAll(courseUid));
  for (const s of oldSpecs) specStore.delete(s.spec_uid);

  await txDone(tx);
}

export async function exportCourseShareJSON(courseUid) {
  const bundle = await getAllCoursesBundle();
  const item = bundle.courseItems.find((x) => x.course.course_uid === courseUid);
  if (!item) throw new Error('Course not found');

  return {
    schema: 'mygolf.course_share.v2',
    exported_at: nowIso(),
    club: item.club,
    course: item.course,
    holes: item.holes
  };
}

export async function importCourseShareJSON(shareJson, importedBy = 'imported_user') {
  if (!shareJson || shareJson.schema !== 'mygolf.course_share.v2') {
    throw new Error('Invalid v2 course share JSON');
  }

  const origCourseUid = shareJson.course?.course_uid || null;
  const newCourseUid = createUid('course_shared');
  const newClubUid = createUid('club_shared');

  return saveCourseBundle({
    club: {
      ...shareJson.club,
      club_uid: newClubUid,
      source_type: 'shared'
    },
    course: {
      ...shareJson.course,
      course_uid: newCourseUid,
      club_uid: newClubUid,
      source_type: 'shared',
      parent_course_uid: origCourseUid,
      updated_by: importedBy
    },
    holes: shareJson.holes || []
  });
}