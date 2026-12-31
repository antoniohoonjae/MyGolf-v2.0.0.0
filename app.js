// MyGolf Tracker V2 - Shell, Course Manager & Settings (My Profile) Controller
import { TEE_ORDER, getTeeLabel, createUid } from './codes.js';
import {
  getAllCoursesBundle,
  saveCourseBundle,
  deleteCourse,
  exportCourseShareJSON,
  importCourseShareJSON,
  getMyProfile,
  saveMyProfile
} from './db.js';

const REGION_HINTS = [
  { keywords: ['cely', 'fontainebleau', 'saint-germain', 'joyenval', 'saint-nom', 'ozoir', 'bussy', 'ableiges', 'maisons-laffitte', 'paris', 'versailles', 'saint-quentin', 'gif'], region: 'Île-de-France' },
  { keywords: ['chantilly', 'morfontaine', 'apremont', 'compiegne'], region: 'Hauts-de-France' },
  { keywords: ['deauville', 'etretat', 'omaha', 'barriere'], region: 'Normandie' },
  { keywords: ['evian', 'divonne', 'aix-les-bains', 'chamonix', 'alpe'], region: 'Auvergne-Rhône-Alpes' },
  { keywords: ['biarritz', 'hossegor', 'bordeaux', 'medoc', 'cognac'], region: 'Nouvelle-Aquitaine' },
  { keywords: ['cannes', 'mougins', 'terre blanche', 'valescure', 'nice'], region: "Provence-Alpes-Côte d'Azur" }
];

const MOCK_STATES = {
  empty: {
    syncReady: false,
    syncLabel: '구글 로그인',
    overallValue: '- / -',
    overallSub: '기록 없음 (0회)',
    recentValue: '- / -',
    recentSub: '완료 라운드 없음',
    activeRound: null
  },
  withData: {
    syncReady: true,
    syncLabel: '동기화 가능',
    overallValue: '96(24) / 22.4',
    overallSub: '전체 라운드 (12회)',
    recentValue: '94(22) / 21.8',
    recentSub: '완료 라운드 (26.12.24)',
    activeRound: null
  },
  inProgress: {
    syncReady: true,
    syncLabel: '동기화 가능',
    overallValue: '96(24) / 22.4',
    overallSub: '전체 라운드 (13회)',
    recentValue: '94(22) / 21.8',
    recentSub: '완료 라운드 (26.12.24)',
    activeRound: {
      round_id: 'r_sample_01',
      status: 1,
      course_name: 'Cely',
      current_hole: 7,
      updated_at: '2026-12-27T17:10:00Z'
    }
  }
};

const TAB_LABELS = {
  home: '홈 (home)',
  round: '스코어카드 / 라운드 (round)',
  records: '라운드 기록 (records)',
  stats: '통계 · 핸디캡 (stats)',
  courses: '골프장 관리 (courses)',
  bag: '동반자 · 내 가방 (bag)',
  settings: '설정 (settings)',
  sync: '드라이브 동기화 (sync)'
};

const state = {
  activeTab: 'home',
  settingsSubTab: 'profile', // 'profile' | 'backup'
  previewKey: 'empty',
  courseView: 'list', // 'list' | 'form'
  searchQuery: '',
  courses: [],
  profile: {
    profile_id: 'self',
    display_name: '',
    gender: '',
    default_tee: null,
    handicap_index: '',
    handicap_source: 'manual',
    linked_cloud_uid: null,
    rev: 0,
    updated_at: null
  },
  editingCourseUid: null,
  form: null,
  regionAutoFilled: false,
  toastTimer: null
};

function getActorName() {
  return state.profile?.display_name?.trim() || '나(미설정)';
}

function createEmptyForm(holeCount = 18) {
  const seg1 = createUid('seg');
  const seg2 = createUid('seg');
  const segments =
    holeCount === 18
      ? [
          { segment_uid: seg1, name: 'Aller', order: 1, par_total: '', tee_ratings_map: {} },
          { segment_uid: seg2, name: 'Retour', order: 2, par_total: '', tee_ratings_map: {} }
        ]
      : [{ segment_uid: seg1, name: 'Aller', order: 1, par_total: '', tee_ratings_map: {} }];

  const holes = [];
  for (let i = 1; i <= holeCount; i++) {
    holes.push({
      hole_no: i,
      segment_uid: holeCount === 18 ? (i <= 9 ? seg1 : seg2) : seg1,
      par: 4,
      tee_specs: {}
    });
  }

  const initialTees = state.profile.default_tee ? [Number(state.profile.default_tee)] : [];

  return {
    club_uid: null,
    club_name: '',
    country: 'FR',
    region: '',
    address: '',
    created_by: getActorName(),
    course_uid: null,
    course_name: '',
    hole_count: holeCount,
    par_total: '',
    selected_tees: initialTees,
    tee_ratings_18: {},
    segments,
    holes
  };
}

function bundleToForm(item) {
  const { club, course, holes } = item;
  const selectedTees = new Set();

  const teeRatings18 = {};
  for (const tr of course.tee_ratings_18 || []) {
    selectedTees.add(Number(tr.tee_code));
    teeRatings18[Number(tr.tee_code)] = {
      cr: tr.cr ?? '',
      sr: tr.sr ?? '',
      distance_m: tr.distance_m ?? ''
    };
  }

  const segments = (course.segments || []).map((s, idx) => {
    const mapObj = {};
    for (const tr of s.tee_ratings || []) {
      selectedTees.add(Number(tr.tee_code));
      mapObj[Number(tr.tee_code)] = {
        cr: tr.cr ?? '',
        sr: tr.sr ?? '',
        distance_m: tr.distance_m ?? ''
      };
    }
    return {
      segment_uid: s.segment_uid || createUid('seg'),
      name: s.name || (idx === 0 ? 'Aller' : 'Retour'),
      order: s.order ?? idx + 1,
      par_total: s.par_total ?? '',
      tee_ratings_map: mapObj
    };
  });

  const holeMap = new Map();
  for (const h of holes || []) {
    const specMap = {};
    for (const sp of h.tee_specs || []) {
      selectedTees.add(Number(sp.tee_code));
      specMap[Number(sp.tee_code)] = {
        distance_m: sp.distance_m ?? '',
        coups_recus: sp.coups_recus ?? ''
      };
    }
    holeMap.set(Number(h.hole_no), {
      hole_no: Number(h.hole_no),
      segment_uid: h.segment_uid || segments[0]?.segment_uid || null,
      par: Number(h.par) || 4,
      tee_specs: specMap
    });
  }

  const formHoles = [];
  for (let i = 1; i <= course.hole_count; i++) {
    formHoles.push(
      holeMap.get(i) || {
        hole_no: i,
        segment_uid: segments[i <= 9 ? 0 : 1]?.segment_uid || segments[0]?.segment_uid || null,
        par: 4,
        tee_specs: {}
      }
    );
  }

  return {
    club_uid: club?.club_uid || null,
    club_name: club?.name || '',
    country: club?.country || 'FR',
    region: club?.region || '',
    address: club?.address || '',
    created_by: course.created_by || club?.created_by || getActorName(),
    course_uid: course.course_uid,
    course_name: course.name || '',
    hole_count: course.hole_count || 18,
    par_total: course.par_total ?? '',
    selected_tees: Array.from(selectedTees).sort((a, b) => a - b),
    tee_ratings_18: teeRatings18,
    segments,
    holes: formHoles
  };
}

export async function initApp() {
  state.profile = await getMyProfile();
  await refreshCourses();
  bindShellEvents();
  syncBottomNavActive(state.activeTab);
  renderActiveTab();
}

async function refreshCourses() {
  const data = await getAllCoursesBundle();
  state.courses = data.courseItems;
}

function showToast(msg) {
  const toast = document.getElementById('app-toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => toast.classList.remove('show'), 2000);
}

function syncBottomNavActive(tabKey) {
  const navMap = {
    home: 'home',
    round: 'round',
    records: 'round',
    courses: 'courses',
    bag: 'courses',
    stats: 'stats',
    settings: 'sync',
    sync: 'sync'
  };
  const targetNav = navMap[tabKey] || 'home';
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const isActive = btn.dataset.tab === targetNav;
    btn.classList.toggle('active', isActive);
    if (isActive) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
}

function switchTab(tabKey) {
  state.activeTab = tabKey;
  if (tabKey === 'courses') state.courseView = 'list';
  if (tabKey === 'settings') state.settingsSubTab = 'profile';
  syncBottomNavActive(tabKey);
  renderActiveTab();
  if (tabKey !== 'home' && tabKey !== 'courses' && tabKey !== 'settings') {
    showToast(`이동: ${TAB_LABELS[tabKey] || tabKey}`);
  }
}

function renderActiveTab() {
  const mainEl = document.getElementById('app-content');
  if (!mainEl) return;

  if (state.activeTab === 'home') {
    mainEl.innerHTML = renderHomeHtml(MOCK_STATES[state.previewKey]);
    bindHomeEvents(mainEl);
  } else if (state.activeTab === 'courses') {
    if (state.courseView === 'form') {
      mainEl.innerHTML = renderCourseFormHtml(state.form);
      bindCourseFormEvents(mainEl);
    } else {
      mainEl.innerHTML = renderCourseListHtml(filteredCourses());
      bindCourseListEvents(mainEl);
    }
  } else if (state.activeTab === 'settings') {
    mainEl.innerHTML = renderSettingsHtml();
    bindSettingsEvents(mainEl);
  } else {
    mainEl.innerHTML = `
      <section class="card">
        <div class="section-head">
          <h2 class="section-title">${escapeHtml(TAB_LABELS[state.activeTab] || state.activeTab)}</h2>
          <button type="button" class="btn-secondary" id="btn-back-home">홈으로</button>
        </div>
        <p class="course-meta">V2 스키마/화면 연결 대기 영역입니다.</p>
      </section>
    `;
    mainEl.querySelector('#btn-back-home')?.addEventListener('click', () => switchTab('home'));
  }
}

function renderHomeHtml(mock) {
  const isActiveRound = Boolean(mock.activeRound && mock.activeRound.status === 1);
  return `
    <section class="summary-bar" aria-label="내 요약 정보">
      <div class="summary-item">
        <span class="summary-label">전체 라운드</span>
        <span class="summary-value">${escapeHtml(mock.overallValue)}</span>
        <span class="summary-sub">${escapeHtml(mock.overallSub)}</span>
      </div>
      <div class="summary-divider" role="presentation"></div>
      <div class="summary-item">
        <span class="summary-label">최근 라운드</span>
        <span class="summary-value">${escapeHtml(mock.recentValue)}</span>
        <span class="summary-sub">${escapeHtml(mock.recentSub)}</span>
      </div>
    </section>

    <section class="tile-grid" aria-label="주요 메뉴">
      <button type="button" class="tile-btn primary" data-tab="round">
        <div class="tile-top">
          <div class="tile-icon">${isActiveRound ? '⏯' : '▶'}</div>
          ${isActiveRound ? '<span class="tile-badge">진행중</span>' : ''}
        </div>
        <div class="tile-text">
          <span class="tile-title">${isActiveRound ? '라운드 이어하기' : '라운드 시작'}</span>
          <span class="tile-desc">${
            isActiveRound
              ? `${escapeHtml(mock.activeRound.course_name)} · ${mock.activeRound.current_hole}번 홀`
              : '새 라운드 설정'
          }</span>
        </div>
      </button>

      <button type="button" class="tile-btn" data-tab="records">
        <div class="tile-top"><div class="tile-icon">📋</div></div>
        <div class="tile-text">
          <span class="tile-title">라운드 기록</span>
          <span class="tile-desc">스코어카드 · 이력</span>
        </div>
      </button>

      <button type="button" class="tile-btn" data-tab="stats">
        <div class="tile-top"><div class="tile-icon">📊</div></div>
        <div class="tile-text">
          <span class="tile-title">통계 · 핸디캡</span>
          <span class="tile-desc">추세 · 샷분석 (동반자 포함)</span>
        </div>
      </button>

      <button type="button" class="tile-btn" data-tab="courses">
        <div class="tile-top"><div class="tile-icon">⛳</div></div>
        <div class="tile-text">
          <span class="tile-title">골프장 관리</span>
          <span class="tile-desc">조회 · 등록 · 수정 (${state.courses.length})</span>
        </div>
      </button>

      <button type="button" class="tile-btn" data-tab="bag">
        <div class="tile-top"><div class="tile-icon">🎒</div></div>
        <div class="tile-text">
          <span class="tile-title">동반자 · 내 가방</span>
          <span class="tile-desc">플레이어 · 클럽</span>
        </div>
      </button>

      <button type="button" class="tile-btn" data-tab="settings">
        <div class="tile-top"><div class="tile-icon">⚙️</div></div>
        <div class="tile-text">
          <span class="tile-title">설정</span>
          <span class="tile-desc">내 정보 · 백업 · 동기화</span>
        </div>
      </button>
    </section>

    <aside class="preview-controls" aria-label="미리보기 상태 테스트">
      <div class="preview-controls-title">
        <span>미리보기 상태 테스트</span>
        <span>(실제 앱 제외)</span>
      </div>
      <div class="preview-btn-row">
        <button type="button" class="preview-btn ${state.previewKey === 'empty' ? 'active' : ''}" data-state="empty">초기 상태</button>
        <button type="button" class="preview-btn ${state.previewKey === 'withData' ? 'active' : ''}" data-state="withData">기록 · 동기화 가능</button>
        <button type="button" class="preview-btn ${state.previewKey === 'inProgress' ? 'active' : ''}" data-state="inProgress">라운드 진행중</button>
      </div>
    </aside>
  `;
}

function bindHomeEvents(mainEl) {
  mainEl.querySelectorAll('.tile-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  mainEl.querySelectorAll('.preview-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.previewKey = btn.dataset.state;
      const mock = MOCK_STATES[state.previewKey];
      document.getElementById('sync-text').textContent = mock.syncLabel;
      document.getElementById('sync-dot').classList.toggle('login', !mock.syncReady);
      renderActiveTab();
    });
  });
}

/* ==================== SETTINGS & MY PROFILE ==================== */

function renderSettingsHtml() {
  const isProfile = state.settingsSubTab === 'profile';
  const p = state.profile;
  const teeOptions = TEE_ORDER.map((code) => {
    const selected = Number(p.default_tee) === code ? 'selected' : '';
    return `<option value="${code}" ${selected}>${getTeeLabel(code, 'fr')} (${getTeeLabel(code, 'ko')})</option>`;
  }).join('');

  const updatedLabel = p.updated_at
    ? new Date(p.updated_at).toLocaleString('ko-KR')
    : '아직 저장된 이력 없음';

  const bodyHtml = isProfile
    ? `
      <form id="my-profile-form" class="settings-stack">
        <div class="card">
          <h3>기본 프로필 (SSOT)</h3>
          <div class="settings-fields">
            <label class="form-field">
              <span class="field-label">표시 이름</span>
              <input
                id="p-display-name"
                type="text"
                value="${escapeAttr(p.display_name)}"
                placeholder="예: 이훈제"
                required
              />
            </label>

            <div class="grid-2">
              <label class="form-field">
                <span class="field-label">성별</span>
                <select id="p-gender">
                  <option value="" ${!p.gender ? 'selected' : ''}>선택 안함</option>
                  <option value="M" ${p.gender === 'M' ? 'selected' : ''}>남성 (M)</option>
                  <option value="F" ${p.gender === 'F' ? 'selected' : ''}>여성 (F)</option>
                </select>
              </label>

              <label class="form-field">
                <span class="field-label">기본 티박스</span>
                <select id="p-default-tee">
                  <option value="" ${p.default_tee == null ? 'selected' : ''}>선택 안함</option>
                  ${teeOptions}
                </select>
              </label>
            </div>
          </div>
        </div>

        <div class="card">
          <h3>핸디캡 기본 설정</h3>
          <div class="grid-2">
            <label class="form-field">
              <span class="field-label">핸디캡 인덱스</span>
              <input
                id="p-handicap-index"
                type="number"
                step="0.1"
                value="${escapeAttr(p.handicap_index)}"
                placeholder="예: 22.4"
              />
            </label>

            <label class="form-field">
              <span class="field-label">산출 기준</span>
              <select id="p-handicap-source">
                <option value="manual" ${p.handicap_source === 'manual' ? 'selected' : ''}>수동 입력</option>
                <option value="whs" ${p.handicap_source === 'whs' ? 'selected' : ''}>WHS 인덱스</option>
                <option value="avg18" ${p.handicap_source === 'avg18' ? 'selected' : ''}>18홀 평균 타수</option>
              </select>
            </label>
          </div>
          <p class="field-hint">라운드 시작 시 스냅샷으로 복사되므로, 이 값을 바꿔도 과거 라운드 기록은 유지됩니다.</p>
        </div>

        <div class="card">
          <h3>멀티플레이 · 동기화 식별자</h3>
          <div class="settings-fields">
            <div class="readonly-field">
              <span class="field-label">프로필 ID (로컬 고정키)</span>
              <span class="readonly-value">${escapeHtml(p.profile_id || 'self')}</span>
            </div>
            <div class="readonly-field">
              <span class="field-label">클라우드 계정 UID</span>
              <span class="readonly-value">${escapeHtml(p.linked_cloud_uid || '미연결 (추후 로그인 시 자동 매핑)')}</span>
            </div>
            <p class="course-meta">버전(rev): ${p.rev || 0} · 최근 저장: ${escapeHtml(updatedLabel)}</p>
          </div>
        </div>

        <div class="form-bottom-actions">
          <button type="submit" class="btn-primary btn-block">내 정보 저장</button>
        </div>
      </form>
    `
    : `
      <div class="card">
        <h3>백업 · 동기화</h3>
        <p class="course-meta">구글 드라이브 동기화 및 전체 JSON 백업/복원 영역입니다. (V2 연결 예정)</p>
      </div>
    `;

  return `
    <section class="settings-view">
      <div class="form-topbar">
        <h2 class="section-title">설정</h2>
        <button type="button" class="btn-secondary" id="btn-settings-home">홈으로</button>
      </div>

      <div class="settings-subtabs" role="tablist" aria-label="설정 하위 메뉴">
        <button
          type="button"
          class="subtab-btn ${isProfile ? 'active' : ''}"
          data-subtab="profile"
          role="tab"
          aria-selected="${isProfile ? 'true' : 'false'}"
        >내 정보</button>
        <button
          type="button"
          class="subtab-btn ${!isProfile ? 'active' : ''}"
          data-subtab="backup"
          role="tab"
          aria-selected="${!isProfile ? 'true' : 'false'}"
        >백업 · 동기화</button>
      </div>

      ${bodyHtml}
    </section>
  `;
}

function bindSettingsEvents(mainEl) {
  mainEl.querySelector('#btn-settings-home')?.addEventListener('click', () => switchTab('home'));

  mainEl.querySelectorAll('.subtab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settingsSubTab = btn.dataset.subtab;
      renderActiveTab();
    });
  });

  mainEl.querySelector('#my-profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const displayName = mainEl.querySelector('#p-display-name')?.value.trim() || '';
    if (!displayName) {
      showToast('표시 이름을 입력하세요.');
      return;
    }

    const updated = await saveMyProfile({
      display_name: displayName,
      gender: mainEl.querySelector('#p-gender')?.value || '',
      default_tee: mainEl.querySelector('#p-default-tee')?.value ?? '',
      handicap_index: mainEl.querySelector('#p-handicap-index')?.value ?? '',
      handicap_source: mainEl.querySelector('#p-handicap-source')?.value || 'manual',
      linked_cloud_uid: state.profile.linked_cloud_uid
    });

    state.profile = updated;
    renderActiveTab();
    showToast('내 정보를 저장했습니다.');
  });
}

/* ==================== COURSES ==================== */

function filteredCourses() {
  const q = state.searchQuery.trim().toLowerCase();
  if (!q) return state.courses;
  return state.courses.filter(({ club, course }) => {
    const hay = [
      club?.name,
      club?.region,
      club?.country,
      course?.name,
      course?.created_by,
      ...(course?.segments || []).map((s) => s.name)
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

function renderCourseListHtml(items) {
  const actorName = getActorName();
  const cards = items
    .map(({ club, course }) => {
      const segNames = (course.segments || []).map((s) => escapeHtml(s.name)).join(' / ');
      const teeSummary = (course.tee_ratings_18 || [])
        .map((t) => `${getTeeLabel(t.tee_code, 'fr')} ${t.distance_m ?? '-'}m`)
        .join(' · ');

      return `
        <article class="course-card" data-course-uid="${escapeAttr(course.course_uid)}">
          <div class="course-card-head">
            <div>
              <h3 class="course-title">${escapeHtml(club?.name || '구장명 없음')}</h3>
              <p class="course-sub">${escapeHtml(course.name)} · ${course.hole_count}홀 · Par ${course.par_total ?? '-'}</p>
            </div>
            <span class="badge">${escapeHtml(course.source_type || 'local')}</span>
          </div>
          ${segNames ? `<p class="course-meta">세그먼트: ${segNames}</p>` : ''}
          ${teeSummary ? `<p class="course-meta">총거리: ${escapeHtml(teeSummary)}</p>` : ''}
          <p class="course-meta">입력자: ${escapeHtml(course.created_by || actorName)} · 수정: ${escapeHtml(course.updated_by || '-')}</p>
          <div class="course-card-actions">
            <button type="button" class="btn-secondary" data-action="edit">수정</button>
            <button type="button" class="btn-secondary" data-action="export">공유 JSON</button>
            <button type="button" class="btn-danger" data-action="delete">삭제</button>
          </div>
        </article>
      `;
    })
    .join('');

  return `
    <section class="courses-list-view">
      <div class="courses-toolbar">
        <div class="toolbar-top">
          <strong>저장된 구장 (${items.length})</strong>
          <div class="toolbar-right">
            <label class="btn-secondary file-label">
              가져오기
              <input id="course-import-input" type="file" accept="application/json" hidden />
            </label>
            <button id="btn-open-add-course" type="button" class="btn-primary">+ 구장 추가</button>
          </div>
        </div>
        <div class="toolbar-search">
          <input
            id="course-search-input"
            type="search"
            placeholder="구장, 코스, 지역, 입력자 검색..."
            value="${escapeAttr(state.searchQuery)}"
          />
        </div>
      </div>
      <div class="courses-stack">
        ${cards || '<p class="empty-state">저장된 구장이 없습니다. 우측 상단의 "+ 구장 추가"를 눌러 등록하세요.</p>'}
      </div>
    </section>
  `;
}

function bindCourseListEvents(mainEl) {
  const searchEl = mainEl.querySelector('#course-search-input');
  searchEl?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    const caret = searchEl.selectionStart;
    renderActiveTab();
    const nextSearch = mainEl.querySelector('#course-search-input');
    if (nextSearch) {
      nextSearch.focus();
      nextSearch.setSelectionRange(caret, caret);
    }
  });

  mainEl.querySelector('#btn-open-add-course')?.addEventListener('click', () => {
    state.editingCourseUid = null;
    state.form = createEmptyForm(18);
    state.regionAutoFilled = false;
    state.courseView = 'form';
    renderActiveTab();
  });

  mainEl.querySelector('#course-import-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      await importCourseShareJSON(json, getActorName());
      await refreshCourses();
      renderActiveTab();
      showToast('공유 구장 JSON을 가져왔습니다.');
    } catch (err) {
      showToast(`가져오기 실패: ${err.message}`);
    }
  });

  mainEl.querySelectorAll('.course-card').forEach((card) => {
    const courseUid = card.dataset.courseUid;
    card.querySelector('[data-action="edit"]')?.addEventListener('click', () => {
      const found = state.courses.find((x) => x.course.course_uid === courseUid);
      if (!found) return;
      state.editingCourseUid = courseUid;
      state.form = bundleToForm(found);
      state.regionAutoFilled = Boolean(state.form.region);
      state.courseView = 'form';
      renderActiveTab();
    });

    card.querySelector('[data-action="export"]')?.addEventListener('click', async () => {
      const data = await exportCourseShareJSON(courseUid);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `course-share-${courseUid}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('공유 JSON을 내보냈습니다.');
    });

    card.querySelector('[data-action="delete"]')?.addEventListener('click', async () => {
      if (!confirm('이 구장 정보를 삭제할까요?')) return;
      await deleteCourse(courseUid);
      await refreshCourses();
      renderActiveTab();
      showToast('구장을 삭제했습니다.');
    });
  });
}

function getExistingCoursesForClub(clubName) {
  const key = clubName.trim().toLowerCase();
  if (!key) return [];
  return state.courses
    .filter((x) => (x.club?.name || '').trim().toLowerCase() === key)
    .map((x) => x.course?.name)
    .filter(Boolean);
}

function inferRegionFromText(clubName, courseName) {
  const q = `${clubName} ${courseName}`.toLowerCase();
  const matched = state.courses.find((x) => {
    const cName = (x.club?.name || '').toLowerCase();
    return cName && q.includes(cName) && x.club?.region;
  });
  if (matched?.club?.region) return matched.club.region;

  for (const hint of REGION_HINTS) {
    if (hint.keywords.some((k) => q.includes(k))) return hint.region;
  }
  return '';
}

function renderCourseFormHtml(form) {
  const clubHasValue = form.club_name.trim().length > 0;
  const existingCourseNames = getExistingCoursesForClub(form.club_name);

  const teeChecks = TEE_ORDER.map((code) => {
    const checked = form.selected_tees.includes(code) ? 'checked' : '';
    return `
      <label class="tee-chip">
        <input type="checkbox" name="tee_code" value="${code}" ${checked} />
        <span>${getTeeLabel(code, 'fr')}</span>
      </label>
    `;
  }).join('');

  const teeRatings18Rows = form.selected_tees.length
    ? form.selected_tees
        .map((code) => {
          const r = form.tee_ratings_18[code] || { cr: '', sr: '', distance_m: '' };
          return `
            <tr>
              <td><strong>${getTeeLabel(code, 'fr')}</strong></td>
              <td><input type="number" step="0.1" data-r18-tee="${code}" data-field="cr" value="${escapeAttr(r.cr)}" placeholder="72.0" /></td>
              <td><input type="number" step="1" data-r18-tee="${code}" data-field="sr" value="${escapeAttr(r.sr)}" placeholder="125" /></td>
              <td><input type="number" step="1" data-r18-tee="${code}" data-field="distance_m" value="${escapeAttr(r.distance_m)}" placeholder="총거리(m)" /></td>
            </tr>
          `;
        })
        .join('')
    : '<tr><td colspan="4" class="empty-cell">위에서 티박스를 선택하면 CR / SR / 총거리를 입력할 수 있습니다.</td></tr>';

  const segmentInputs =
    form.hole_count === 18
      ? form.segments.slice(0, 2).map((seg, idx) => {
          const segLabel = idx === 0 ? '전반홀 이름' : '후반홀 이름';
          const teeRows = form.selected_tees
            .map((code) => {
              const tr = (seg.tee_ratings_map || {})[code] || { cr: '', sr: '', distance_m: '' };
              return `
                <div class="seg-tee-row">
                  <span class="seg-tee-label">${getTeeLabel(code, 'fr')}</span>
                  <input type="number" step="0.1" data-seg-idx="${idx}" data-tee="${code}" data-field="cr" value="${escapeAttr(tr.cr)}" placeholder="CR" />
                  <input type="number" step="1" data-seg-idx="${idx}" data-tee="${code}" data-field="sr" value="${escapeAttr(tr.sr)}" placeholder="SR" />
                  <input type="number" step="1" data-seg-idx="${idx}" data-tee="${code}" data-field="distance_m" value="${escapeAttr(tr.distance_m)}" placeholder="m" />
                </div>
              `;
            })
            .join('');

          return `
            <div class="segment-box">
              <div class="segment-head">
                <label>${segLabel}
                  <input type="text" data-seg-idx="${idx}" data-seg-field="name" value="${escapeAttr(seg.name)}" placeholder="${idx === 0 ? 'Aller' : 'Retour'}" />
                </label>
              </div>
              ${teeRows ? `<div class="seg-tee-grid">${teeRows}</div>` : ''}
            </div>
          `;
        }).join('')
      : '';

  const segNameById = new Map(form.segments.map((s) => [s.segment_uid, s.name]));

  const holeRows = form.holes
    .map((h) => {
      const segName =
        segNameById.get(h.segment_uid) ||
        (form.hole_count === 18
          ? h.hole_no <= 9
            ? form.segments[0]?.name
            : form.segments[1]?.name
          : form.segments[0]?.name) ||
        '';
      const teeCells = form.selected_tees.length
        ? form.selected_tees
            .map((code) => {
              const sp = h.tee_specs[code] || { distance_m: '', coups_recus: '' };
              return `
                <td>
                  <div class="hole-tee-pair">
                    <input type="number" data-hole="${h.hole_no}" data-tee="${code}" data-field="coups_recus" value="${escapeAttr(sp.coups_recus)}" placeholder="HCP" />
                    <input type="number" data-hole="${h.hole_no}" data-tee="${code}" data-field="distance_m" value="${escapeAttr(sp.distance_m)}" placeholder="m" />
                  </div>
                </td>
              `;
            })
            .join('')
        : '<td><span class="muted-cell">티 미선택</span></td>';

      return `
        <tr>
          <td>
            <strong>${h.hole_no}H</strong>
            ${segName ? `<div class="hole-seg-sub">${escapeHtml(segName)}</div>` : ''}
          </td>
          <td>
            <select data-hole="${h.hole_no}" data-field="par">
              <option value="3" ${h.par === 3 ? 'selected' : ''}>3</option>
              <option value="4" ${h.par === 4 ? 'selected' : ''}>4</option>
              <option value="5" ${h.par === 5 ? 'selected' : ''}>5</option>
            </select>
          </td>
          ${teeCells}
        </tr>
      `;
    })
    .join('');

  const courseDatalist = existingCourseNames
    .map((n) => `<option value="${escapeAttr(n)}"></option>`)
    .join('');

  return `
    <section class="courses-form-view">
      <div class="form-topbar">
        <button id="btn-back-to-list" type="button" class="btn-secondary">← 목록</button>
        <h2 class="section-title">${state.editingCourseUid ? '구장 수정' : '새 구장 등록'}</h2>
        <button id="btn-save-course" type="button" class="btn-primary">저장</button>
      </div>

      <div class="card">
        <h3>기본 정보 & 입력자</h3>
        <div class="grid-2">
          <input id="f-club-name" type="text" value="${escapeAttr(form.club_name)}" placeholder="골프장 이름" aria-label="골프장 이름" required />
          <div>
            <input
              id="f-course-name"
              type="text"
              list="existing-course-names"
              value="${escapeAttr(form.course_name)}"
              placeholder="${clubHasValue ? '코스 선택 또는 이름 입력' : '골프장 이름 입력 후 가능'}"
              aria-label="코스 이름"
              ${clubHasValue ? '' : 'disabled'}
            />
            <datalist id="existing-course-names">${courseDatalist}</datalist>
          </div>
        </div>
        <div class="grid-3">
          <select id="f-hole-count" aria-label="홀수">
            <option value="18" ${form.hole_count === 18 ? 'selected' : ''}>18홀</option>
            <option value="9" ${form.hole_count === 9 ? 'selected' : ''}>9홀</option>
          </select>
          <input id="f-par-total" type="number" value="${escapeAttr(form.par_total)}" placeholder="코스 Par : 72" aria-label="코스 Par" />
          <input id="f-region" type="text" value="${escapeAttr(form.region)}" placeholder="지역 (자동)" aria-label="지역" />
        </div>

        <button id="btn-ai-scorecard" type="button" class="btn-ai-scorecard">
          ✨ Carte de Score를 Ai 활용 구장 정보 입력
        </button>
      </div>

      <div class="card">
        <h3>티박스 선택</h3>
        <div class="tee-chips">${teeChecks}</div>
      </div>

      <div class="card">
        <h3>${form.hole_count}홀 기준 티박스별 CR / SR / 총거리</h3>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>티</th><th>CR</th><th>SR</th><th>총거리(m)</th></tr></thead>
            <tbody>${teeRatings18Rows}</tbody>
          </table>
        </div>
      </div>

      ${
        form.hole_count === 18
          ? `
        <div class="card">
          <h3>세그먼트 (Aller / Retour 등) & 티별 요약</h3>
          <div class="segments-list">${segmentInputs}</div>
        </div>
      `
          : ''
      }

      <div class="card">
        <h3>홀별 Par · HCP / 거리</h3>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>홀</th><th>Par</th>
                ${form.selected_tees.map((c) => `<th>${getTeeLabel(c, 'fr')} (HCP / m)</th>`).join('')}
              </tr>
            </thead>
            <tbody>${holeRows}</tbody>
          </table>
        </div>
      </div>

      <div class="form-bottom-actions">
        <button id="btn-save-course-bottom" type="button" class="btn-primary btn-block">저장</button>
      </div>
    </section>
  `;
}

function bindCourseFormEvents(mainEl) {
  mainEl.querySelector('#btn-back-to-list')?.addEventListener('click', () => {
    state.courseView = 'list';
    state.editingCourseUid = null;
    renderActiveTab();
  });

  const clubInput = mainEl.querySelector('#f-club-name');
  const courseInput = mainEl.querySelector('#f-course-name');
  const regionInput = mainEl.querySelector('#f-region');

  clubInput?.addEventListener('input', (e) => {
    const val = e.target.value;
    state.form.club_name = val;
    const hasClub = val.trim().length > 0;
    if (courseInput) {
      courseInput.disabled = !hasClub;
      courseInput.placeholder = hasClub ? '코스 선택 또는 이름 입력' : '골프장 이름 입력 후 가능';
      if (!hasClub) {
        courseInput.value = '';
        state.form.course_name = '';
      }
    }
    const dl = mainEl.querySelector('#existing-course-names');
    if (dl) {
      dl.innerHTML = getExistingCoursesForClub(val)
        .map((n) => `<option value="${escapeAttr(n)}"></option>`)
        .join('');
    }
  });

  courseInput?.addEventListener('input', (e) => {
    state.form.course_name = e.target.value;
    if (!state.regionAutoFilled && regionInput && !regionInput.value.trim()) {
      const inferred = inferRegionFromText(state.form.club_name, state.form.course_name);
      if (inferred) {
        regionInput.value = inferred;
        state.form.region = inferred;
        state.regionAutoFilled = true;
        showToast(`지역 자동 입력: ${inferred}`);
      }
    }
  });

  regionInput?.addEventListener('input', (e) => {
    state.form.region = e.target.value;
    state.regionAutoFilled = true;
  });

  mainEl.querySelector('#btn-ai-scorecard')?.addEventListener('click', () => {
    showToast('Carte de Score AI 입력 기능은 추후 연결 예정입니다.');
  });

  mainEl.querySelectorAll('input[name="tee_code"]').forEach((cb) => {
    cb.addEventListener('change', () => {
      syncFormFromDom(mainEl);
      const codes = Array.from(mainEl.querySelectorAll('input[name="tee_code"]:checked')).map((el) =>
        Number(el.value)
      );
      state.form.selected_tees = codes;
      renderActiveTab();
    });
  });

  mainEl.querySelector('#f-hole-count')?.addEventListener('change', (e) => {
    syncFormFromDom(mainEl);
    const nextCount = Number(e.target.value) === 9 ? 9 : 18;
    const rebuilt = createEmptyForm(nextCount);
    rebuilt.club_uid = state.form.club_uid;
    rebuilt.club_name = state.form.club_name;
    rebuilt.region = state.form.region;
    rebuilt.created_by = getActorName();
    rebuilt.course_uid = state.form.course_uid;
    rebuilt.course_name = state.form.course_name;
    rebuilt.par_total = state.form.par_total;
    rebuilt.selected_tees = state.form.selected_tees;
    rebuilt.tee_ratings_18 = state.form.tee_ratings_18;
    state.form = rebuilt;
    renderActiveTab();
  });

  const handleSave = async () => {
    syncFormFromDom(mainEl);
    const f = state.form;
    if (!f.club_name.trim()) {
      showToast('골프장 이름을 입력하세요.');
      return;
    }

    const teeRatings18 = f.selected_tees.map((code) => {
      const r = f.tee_ratings_18[code] || {};
      return {
        tee_code: code,
        cr: r.cr === '' ? null : Number(r.cr),
        sr: r.sr === '' ? null : Number(r.sr),
        distance_m: r.distance_m === '' ? null : Number(r.distance_m)
      };
    });

    const segments = f.segments.map((seg, idx) => {
      const teeRatings = f.selected_tees
        .map((code) => {
          const tr = (seg.tee_ratings_map || {})[code] || {};
          return {
            tee_code: code,
            cr: tr.cr === '' ? null : Number(tr.cr),
            sr: tr.sr === '' ? null : Number(tr.sr),
            distance_m: tr.distance_m === '' ? null : Number(tr.distance_m)
          };
        })
        .filter((tr) => tr.cr !== null || tr.sr !== null || tr.distance_m !== null);

      return {
        segment_uid: seg.segment_uid,
        name: (seg.name || '').trim() || (idx === 0 ? 'Aller' : 'Retour'),
        order: idx + 1,
        par_total: seg.par_total === '' ? null : Number(seg.par_total),
        tee_ratings: teeRatings
      };
    });

    const holes = f.holes.map((h) => ({
      hole_no: h.hole_no,
      segment_uid: h.segment_uid,
      par: Number(h.par) || 4,
      tee_specs: f.selected_tees.map((code) => {
        const sp = h.tee_specs[code] || {};
        return {
          tee_code: code,
          distance_m: sp.distance_m === '' ? null : Number(sp.distance_m),
          coups_recus: sp.coups_recus === '' ? null : Number(sp.coups_recus)
        };
      })
    }));

    const actorName = getActorName();
    await saveCourseBundle({
      club: {
        club_uid: f.club_uid,
        name: f.club_name,
        country: f.country,
        region: f.region,
        address: f.address,
        created_by: actorName
      },
      course: {
        course_uid: f.course_uid,
        name: f.course_name || 'Main Course',
        hole_count: f.hole_count,
        par_total: f.par_total === '' ? null : Number(f.par_total),
        created_by: actorName,
        updated_by: actorName,
        tee_ratings_18: teeRatings18,
        segments
      },
      holes
    });

    await refreshCourses();
    state.courseView = 'list';
    state.editingCourseUid = null;
    renderActiveTab();
    showToast('구장 정보를 저장했습니다.');
  };

  mainEl.querySelector('#btn-save-course')?.addEventListener('click', handleSave);
  mainEl.querySelector('#btn-save-course-bottom')?.addEventListener('click', handleSave);
}

function syncFormFromDom(mainEl) {
  const f = state.form;
  f.club_name = mainEl.querySelector('#f-club-name')?.value ?? f.club_name;
  f.course_name = mainEl.querySelector('#f-course-name')?.value ?? f.course_name;
  f.region = mainEl.querySelector('#f-region')?.value ?? f.region;
  f.hole_count = Number(mainEl.querySelector('#f-hole-count')?.value ?? f.hole_count);
  const rawPar = mainEl.querySelector('#f-par-total')?.value;
  f.par_total = rawPar === undefined ? f.par_total : rawPar;

  mainEl.querySelectorAll('[data-r18-tee]').forEach((el) => {
    const code = Number(el.dataset.r18Tee);
    const field = el.dataset.field;
    f.tee_ratings_18[code] = f.tee_ratings_18[code] || { cr: '', sr: '', distance_m: '' };
    f.tee_ratings_18[code][field] = el.value;
  });

  mainEl.querySelectorAll('[data-seg-idx][data-seg-field]').forEach((el) => {
    const idx = Number(el.dataset.segIdx);
    const field = el.dataset.segField;
    if (f.segments[idx]) f.segments[idx][field] = el.value;
  });

  mainEl.querySelectorAll('[data-seg-idx][data-tee]').forEach((el) => {
    const idx = Number(el.dataset.segIdx);
    const code = Number(el.dataset.tee);
    const field = el.dataset.field;
    if (!f.segments[idx]) return;
    f.segments[idx].tee_ratings_map = f.segments[idx].tee_ratings_map || {};
    f.segments[idx].tee_ratings_map[code] = f.segments[idx].tee_ratings_map[code] || {
      cr: '',
      sr: '',
      distance_m: ''
    };
    f.segments[idx].tee_ratings_map[code][field] = el.value;
  });

  mainEl.querySelectorAll('[data-hole][data-field]').forEach((el) => {
    const holeNo = Number(el.dataset.hole);
    const field = el.dataset.field;
    const hole = f.holes.find((h) => h.hole_no === holeNo);
    if (!hole) return;
    if (el.dataset.tee) {
      const code = Number(el.dataset.tee);
      hole.tee_specs[code] = hole.tee_specs[code] || { distance_m: '', coups_recus: '' };
      hole.tee_specs[code][field] = el.value;
    } else {
      hole[field] = el.value;
    }
  });
}

function bindShellEvents() {
  document.getElementById('sync-status-btn')?.addEventListener('click', () => switchTab('sync'));
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function escapeAttr(str) {
  return escapeHtml(str).replaceAll("'", '&#39;');
}