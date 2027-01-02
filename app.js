// MyGolf Tracker v2 - app.js (TEE_ORDER 정렬 + 9홀 높이 제한 세로 스크롤 + 내 정보/가방 설정)
import {
  TEE_CODES,
  TEE_ORDER,
  TEE_GENDER_CODES,
  COURSE_SEGMENT_CODES,
  CLUB_TYPES,
  CLUB_TYPE_MAP,
  formatClubDisplayName,
  formatClubDisplayCode,
  normalizeTeeCode,
  normalizeGenderScope,
  makeTeeVariantKey,
} from './codes.js';
import {
  openDB,
  normalizeSearchText,
  getAllCourses,
  getLayoutsByCourseName,
  getTeesByLayoutId,
  getCoursesWithDetails,
  saveCourseBundle,
  getUserProfile,
  saveUserProfile,
} from './db.js';

const state = {
  activeTab: 'home',
  settingsSubTab: 'settings',
  courseSearch: '',
  courseAdd: createEmptyCourseAdd(''),
  profile: null,
  newClub: { type: '', number: '', model: '', carry: '' },
};

function createDefaultProfile() {
  return {
    name: '',
    handicapGross: '',
    defaultTeeCode: '',
    gender: '',
    clubs: [],
  };
}

function sortTeesByOrder(tees) {
  const set = new Set((tees || []).map(normalizeTeeCode));
  return TEE_ORDER.filter((code) => set.has(code));
}

function createEmptyCourseAdd(courseName = '') {
  return {
    courseName,
    layoutName: '',
    holeCount: 18,
    segmentRole: 'FULL',
    genderScope: 'M',
    selectedTees: [],
    lockedTees: [],
    savedLayouts: [],
    teeMeta: {},
    holes: Array.from({ length: 18 }, (_, i) => ({
      hole_number: i + 1,
      par: '',
      hcp: '',
      distances: {},
    })),
  };
}

function showToast(msg) {
  const el = document.getElementById('app-toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => { el.hidden = true; }, 2200);
}

function updateNetworkBadge() {
  const badge = document.getElementById('network-status');
  if (!badge) return;
  badge.textContent = navigator.onLine ? '온라인' : '오프라인';
}

function setActiveNav(tab) {
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inferClubTypeAndNumber(club) {
  if (club.type && CLUB_TYPE_MAP[String(club.type).toUpperCase()]) {
    const t = String(club.type).toUpperCase();
    return {
      type: t,
      number: CLUB_TYPE_MAP[t].needsNumber ? String(club.number ?? '') : '',
    };
  }
  const code = String(club.code || '').trim().toUpperCase();
  if (CLUB_TYPE_MAP[code]) return { type: code, number: '' };
  const m = code.match(/^(\d+(?:\.\d+)?)\s*(W|U|I|WG)$/);
  if (m) return { type: m[2], number: m[1] };
  const deg = code.match(/^(\d+(?:\.\d+)?)\s*°?$/);
  if (deg) return { type: 'WG', number: deg[1] };
  return { type: '', number: '' };
}

function renderHome() {
  const main = document.getElementById('app-content');
  main.innerHTML = `
    <section class="home-grid" aria-label="홈 메뉴">
      <button type="button" class="home-tile" data-nav="round_start"><span class="home-tile-icon">⛳</span><span class="home-tile-title">라운드 시작</span></button>
      <button type="button" class="home-tile" data-nav="scorecards"><span class="home-tile-icon">📋</span><span class="home-tile-title">스코어 카드</span></button>
      <button type="button" class="home-tile" data-nav="courses"><span class="home-tile-icon">🚩</span><span class="home-tile-title">골프장 정보</span></button>
      <button type="button" class="home-tile" data-nav="companions"><span class="home-tile-icon">👥</span><span class="home-tile-title">동반자</span></button>
      <button type="button" class="home-tile" data-nav="stats"><span class="home-tile-icon">📊</span><span class="home-tile-title">통계</span></button>
      <button type="button" class="home-tile" data-nav="settings"><span class="home-tile-icon">⚙️</span><span class="home-tile-title">설정</span><span class="home-tile-sub">설정, 백업, 동기화, 내 정보</span></button>
    </section>
  `;
  main.querySelectorAll('.home-tile').forEach((tile) => {
    tile.onclick = () => renderTab(tile.dataset.nav);
  });
}

function renderEmptyPage({ title, backTab = null, backLabel = '', actionBtn = null }) {
  const main = document.getElementById('app-content');
  main.innerHTML = `
    <section class="card empty-page-card">
      <div class="card-header-row" style="width:100%;">
        <h2 class="card-title">${title}</h2>
        ${backTab ? `<button type="button" class="btn-outline" id="btn-empty-back">${backLabel}</button>` : ''}
      </div>
      ${actionBtn ? `<button type="button" class="btn-outline" id="btn-empty-action">${actionBtn.label}</button>` : ''}
    </section>
  `;
  if (backTab) document.getElementById('btn-empty-back').onclick = () => renderTab(backTab);
  if (actionBtn) document.getElementById('btn-empty-action').onclick = actionBtn.onClick;
}

async function ensureProfileLoaded() {
  if (state.profile) return state.profile;
  const saved = await getUserProfile();
  if (saved) {
    state.profile = {
      ...createDefaultProfile(),
      ...saved,
      defaultTeeCode: (saved.defaultTeeCode === '' || saved.defaultTeeCode === null || saved.defaultTeeCode === undefined)
        ? ''
        : normalizeTeeCode(saved.defaultTeeCode),
      gender: ['M', 'F'].includes(String(saved.gender ?? '').toUpperCase())
        ? String(saved.gender).toUpperCase()
        : '',
      clubs: Array.isArray(saved.clubs)
        ? saved.clubs.map((c, idx) => {
            const inferred = inferClubTypeAndNumber(c);
            const displayCode = c.code || formatClubDisplayCode(inferred.type, inferred.number);
            return {
              id: c.id || `club_${idx + 1}`,
              type: inferred.type,
              number: inferred.number,
              code: displayCode,
              name: c.name || '',
              model: c.model || '',
              carry: c.carry ?? '',
              owned: c.owned !== undefined ? Boolean(c.owned) : true,
              inBag: c.owned === false ? false : Boolean(c.inBag),
            };
          })
        : [],
    };
  } else {
    state.profile = createDefaultProfile();
  }
  return state.profile;
}

function buildClubTypeOptionsHtml(selectedType) {
  return [
    `<option value="" ${selectedType === '' ? 'selected' : ''}>종류 선택</option>`,
    ...CLUB_TYPES.map((t) => `<option value="${t.code}" ${selectedType === t.code ? 'selected' : ''}>${t.label}</option>`),
  ].join('');
}

async function renderSettings() {
  const main = document.getElementById('app-content');
  const isSettings = state.settingsSubTab === 'settings';

  if (isSettings) {
    main.innerHTML = `
      <div class="seg-tabs">
        <button type="button" class="seg-tab-btn active" data-sub="settings">⚙️ 설정</button>
        <button type="button" class="seg-tab-btn" data-sub="profile">👤 내 정보</button>
      </div>
      <section class="card empty-page-card"><h2 class="card-title">⚙️ 설정</h2></section>
    `;
    main.querySelectorAll('.seg-tab-btn').forEach((btn) => {
      btn.onclick = () => { state.settingsSubTab = btn.dataset.sub; renderSettings(); };
    });
    return;
  }

  const p = await ensureProfileLoaded();
  const ownedCount = p.clubs.filter((c) => c.owned).length;
  const inBagCount = p.clubs.filter((c) => c.owned && c.inBag).length;

  const teeOptionsHtml = [
    `<option value="" ${p.defaultTeeCode === '' ? 'selected' : ''}>선택 안 함</option>`,
    ...TEE_ORDER.map((code) => {
      const t = TEE_CODES[code];
      const isSelected = p.defaultTeeCode !== '' && Number(p.defaultTeeCode) === code;
      return `<option value="${code}" ${isSelected ? 'selected' : ''}>${t.ko} (${t.label})</option>`;
    }),
  ].join('');

  const clubsHtml = p.clubs.length
    ? p.clubs.map((club, idx) => {
        const typeInfo = CLUB_TYPE_MAP[club.type];
        const canNumber = Boolean(typeInfo?.needsNumber);
        const labelText = formatClubDisplayName(club.type, club.number);
        return `
      <div class="bag-club-row" data-club-id="${escapeHtml(club.id)}" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
        <label class="bag-flag-label" title="보유 여부">
          <input type="checkbox" class="club-owned-chk" data-idx="${idx}" ${club.owned ? 'checked' : ''} />
          <span>보유</span>
        </label>
        <label class="bag-flag-label" title="이번 라운드 가방에 챙긴 클럽">
          <input type="checkbox" class="club-bag-chk" data-idx="${idx}" ${club.owned && club.inBag ? 'checked' : ''} ${!club.owned ? 'disabled' : ''} />
          <span>가방</span>
        </label>
        <select class="select club-type-select" data-idx="${idx}" style="width:136px;min-width:0;padding:4px 6px;">
          ${buildClubTypeOptionsHtml(club.type)}
        </select>
        <input type="number" inputmode="decimal" step="0.5" class="mini-input club-number-input" data-idx="${idx}" value="${escapeHtml(club.number)}" placeholder="${escapeHtml(typeInfo?.placeholder || '-')}" ${canNumber ? '' : 'disabled'} style="width:78px;" />
        <span class="hole-badge club-label-badge">${escapeHtml(labelText || '-')}</span>
        <input type="text" class="input club-model-input" data-idx="${idx}" value="${escapeHtml(club.model || club.name)}" placeholder="모델명" style="flex:1;min-width:100px;" />
        <input type="number" inputmode="numeric" class="mini-input club-carry-input" data-idx="${idx}" value="${club.carry === '' ? '' : Number(club.carry)}" placeholder="m" style="width:62px;" />
        <button type="button" class="btn-outline club-remove-btn" data-idx="${idx}" aria-label="클럽 삭제">×</button>
      </div>
    `;
      }).join('')
    : `<p class="card-desc" style="padding:8px 0;">등록된 클럽이 없습니다. 아래에서 클럽을 추가하세요.</p>`;

  const newClubTypeInfo = CLUB_TYPE_MAP[state.newClub.type];
  const canNewClubNumber = Boolean(newClubTypeInfo?.needsNumber);
  const newClubPreview = formatClubDisplayName(state.newClub.type, state.newClub.number);

  main.innerHTML = `
    <div class="seg-tabs">
      <button type="button" class="seg-tab-btn" data-sub="settings">⚙️ 설정</button>
      <button type="button" class="seg-tab-btn active" data-sub="profile">👤 내 정보</button>
    </div>

    <section class="card">
      <div class="card-header-row">
        <h2 class="card-title">👤 내 프로필 &amp; 기본 핸디캡</h2>
      </div>
      <div class="row-2">
        <div>
          <label class="field-label" for="profile-name">이름</label>
          <input id="profile-name" class="input" type="text" autocomplete="off" value="${escapeHtml(p.name)}" placeholder="이름 입력" />
        </div>
        <div>
          <label class="field-label" for="profile-handicap">핸디캡 (총타수 기준)</label>
          <input id="profile-handicap" class="input" type="number" inputmode="numeric" value="${p.handicapGross === '' ? '' : Number(p.handicapGross)}" placeholder="" />
        </div>
      </div>
      <div class="row-2">
        <div>
          <label class="field-label" for="profile-default-tee">기본 티박스</label>
          <select id="profile-default-tee" class="select">${teeOptionsHtml}</select>
        </div>
        <div>
          <label class="field-label" for="profile-gender">성별</label>
          <select id="profile-gender" class="select">
            <option value="" ${p.gender === '' ? 'selected' : ''}>선택 안 함</option>
            <option value="M" ${p.gender === 'M' ? 'selected' : ''}>남성 (M)</option>
            <option value="F" ${p.gender === 'F' ? 'selected' : ''}>여성 (F)</option>
          </select>
        </div>
      </div>
      <button type="button" class="btn-primary" id="btn-save-profile" style="margin-top:12px;">내 정보 저장</button>
    </section>

    <section class="card">
      <div class="card-header-row">
        <h2 class="card-title">🎒 내 가방 설정</h2>
        <span class="hole-badge" id="bag-counts-badge">보유 ${ownedCount}개 / 가방 ${inBagCount}개</span>
      </div>
      <p class="card-desc">보유한 클럽을 관리하고, 이번 라운드에 챙겨 나온(가방) 클럽을 체크하세요.</p>
      <div class="bag-club-list" id="bag-club-list">${clubsHtml}</div>
      <div class="bag-add-row" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:10px;">
        <select id="new-club-type" class="select" style="width:146px;min-width:0;padding:4px 6px;">
          ${buildClubTypeOptionsHtml(state.newClub.type)}
        </select>
        <input id="new-club-number" class="mini-input" type="number" inputmode="decimal" step="0.5" placeholder="${escapeHtml(newClubTypeInfo?.placeholder || '-')}" value="${escapeHtml(state.newClub.number)}" ${canNewClubNumber ? '' : 'disabled'} style="width:92px;" />
        <span class="hole-badge" id="new-club-preview">${escapeHtml(newClubPreview || '-')}</span>
        <input id="new-club-model" class="input" type="text" placeholder="모델명" value="${escapeHtml(state.newClub.model)}" style="flex:1;min-width:110px;" />
        <input id="new-club-carry" class="mini-input" type="number" inputmode="numeric" placeholder="거리(m)" value="${escapeHtml(state.newClub.carry)}" style="width:72px;" />
        <button type="button" class="btn-outline" id="btn-add-club">+ 추가</button>
      </div>
      <button type="button" class="btn-primary" id="btn-save-bag" style="margin-top:12px;">가방 설정 저장</button>
    </section>
  `;

  main.querySelectorAll('.seg-tab-btn').forEach((btn) => {
    btn.onclick = () => { state.settingsSubTab = btn.dataset.sub; renderSettings(); };
  });

  const syncProfileInputs = () => {
    p.name = document.getElementById('profile-name').value;
    p.handicapGross = document.getElementById('profile-handicap').value;
    const teeVal = document.getElementById('profile-default-tee').value;
    p.defaultTeeCode = teeVal === '' ? '' : normalizeTeeCode(teeVal);
    const genderVal = document.getElementById('profile-gender').value;
    p.gender = (genderVal === 'M' || genderVal === 'F') ? genderVal : '';
  };

  const updateBagBadge = () => {
    const owned = p.clubs.filter((c) => c.owned).length;
    const bag = p.clubs.filter((c) => c.owned && c.inBag).length;
    const badge = document.getElementById('bag-counts-badge');
    if (badge) badge.textContent = `보유 ${owned}개 / 가방 ${bag}개`;
  };

  main.querySelectorAll('.club-owned-chk').forEach((chk) => {
    chk.onchange = (e) => {
      const idx = Number(e.target.dataset.idx);
      p.clubs[idx].owned = e.target.checked;
      if (!e.target.checked) p.clubs[idx].inBag = false;
      renderSettings();
    };
  });

  main.querySelectorAll('.club-bag-chk').forEach((chk) => {
    chk.onchange = (e) => {
      const idx = Number(e.target.dataset.idx);
      p.clubs[idx].inBag = p.clubs[idx].owned && e.target.checked;
      updateBagBadge();
    };
  });

  main.querySelectorAll('.club-type-select').forEach((sel) => {
    sel.onchange = (e) => {
      const idx = Number(e.target.dataset.idx);
      const newType = e.target.value;
      p.clubs[idx].type = newType;
      if (!CLUB_TYPE_MAP[newType]?.needsNumber) p.clubs[idx].number = '';
      p.clubs[idx].code = formatClubDisplayCode(newType, p.clubs[idx].number);
      renderSettings();
    };
  });

  main.querySelectorAll('.club-number-input').forEach((inp) => {
    inp.oninput = (e) => {
      const idx = Number(e.target.dataset.idx);
      p.clubs[idx].number = e.target.value;
      p.clubs[idx].code = formatClubDisplayCode(p.clubs[idx].type, e.target.value);
      const row = e.target.closest('.bag-club-row');
      const badge = row?.querySelector('.club-label-badge');
      if (badge) badge.textContent = formatClubDisplayName(p.clubs[idx].type, p.clubs[idx].number) || '-';
    };
  });

  main.querySelectorAll('.club-model-input').forEach((inp) => {
    inp.oninput = (e) => {
      const idx = Number(e.target.dataset.idx);
      p.clubs[idx].model = e.target.value;
      p.clubs[idx].name = e.target.value;
    };
  });

  main.querySelectorAll('.club-carry-input').forEach((inp) => {
    inp.oninput = (e) => { p.clubs[Number(e.target.dataset.idx)].carry = e.target.value; };
  });

  main.querySelectorAll('.club-remove-btn').forEach((btn) => {
    btn.onclick = (e) => {
      p.clubs.splice(Number(e.target.dataset.idx), 1);
      renderSettings();
    };
  });

  const newClubTypeSel = document.getElementById('new-club-type');
  const newClubNumInp = document.getElementById('new-club-number');
  const newClubPreviewEl = document.getElementById('new-club-preview');
  const newClubModelInp = document.getElementById('new-club-model');
  const newClubCarryInp = document.getElementById('new-club-carry');

  const refreshNewClubPreview = () => {
    const label = formatClubDisplayName(state.newClub.type, state.newClub.number);
    if (newClubPreviewEl) newClubPreviewEl.textContent = label || '-';
  };

  newClubTypeSel.onchange = (e) => {
    const type = e.target.value;
    state.newClub.type = type;
    const info = CLUB_TYPE_MAP[type];
    if (info?.needsNumber) {
      newClubNumInp.disabled = false;
      newClubNumInp.placeholder = info.placeholder || '번호';
    } else {
      newClubNumInp.disabled = true;
      newClubNumInp.placeholder = '-';
      newClubNumInp.value = '';
      state.newClub.number = '';
    }
    refreshNewClubPreview();
  };
  newClubNumInp.oninput = (e) => {
    state.newClub.number = e.target.value;
    refreshNewClubPreview();
  };
  newClubModelInp.oninput = (e) => { state.newClub.model = e.target.value; };
  newClubCarryInp.oninput = (e) => { state.newClub.carry = e.target.value; };

  document.getElementById('btn-add-club').onclick = () => {
    const type = newClubTypeSel.value;
    const info = CLUB_TYPE_MAP[type];
    const number = info?.needsNumber ? newClubNumInp.value.trim() : '';
    const model = newClubModelInp.value.trim();
    const carry = newClubCarryInp.value.trim();
    if (!type) { showToast('클럽 종류를 선택해 주세요.'); return; }
    if (info?.needsNumber && !number) {
      showToast(info.unit === '도' ? '웨지 도수(예: 56, 60)를 입력해 주세요.' : '클럽 번호(예: 3, 5)를 입력해 주세요.');
      return;
    }
    const displayName = formatClubDisplayName(type, number);
    const displayCode = formatClubDisplayCode(type, number);
    p.clubs.push({
      id: `club_${Date.now()}`,
      type,
      number,
      code: displayCode,
      name: model || displayName,
      model: model || displayName,
      carry: carry === '' ? '' : Number(carry),
      owned: true,
      inBag: true,
    });
    state.newClub = { type: '', number: '', model: '', carry: '' };
    renderSettings();
  };

  const persistAll = async (toastMsg) => {
    syncProfileInputs();
    const saved = await saveUserProfile(p);
    state.profile = saved;
    showToast(toastMsg);
  };

  document.getElementById('btn-save-profile').onclick = () => persistAll('내 프로필이 저장되었습니다.');
  document.getElementById('btn-save-bag').onclick = () => persistAll('내 가방 설정이 저장되었습니다.');
}

async function refreshSavedLayouts(courseName) {
  if (!courseName.trim()) {
    state.courseAdd.savedLayouts = [];
    return;
  }
  state.courseAdd.savedLayouts = await getLayoutsByCourseName(courseName);
}

async function openCourseAdd(courseName = '', presetLayout = null) {
  state.courseAdd = createEmptyCourseAdd(courseName);
  await refreshSavedLayouts(courseName);
  if (presetLayout) {
    state.courseAdd.layoutName = presetLayout.layout_name;
    state.courseAdd.holeCount = presetLayout.hole_count;
    state.courseAdd.segmentRole = presetLayout.segment_role || (presetLayout.hole_count === 9 ? 'ALLER' : 'FULL');
    const savedTees = await getTeesByLayoutId(presetLayout.id);
    const gendersPresent = new Set(savedTees.map((t) => normalizeGenderScope(t.gender_scope)));
    if (gendersPresent.has('M')) state.courseAdd.genderScope = 'M';
    else if (gendersPresent.has('F')) state.courseAdd.genderScope = 'F';
    else state.courseAdd.genderScope = 'U';

    state.courseAdd.lockedTees = sortTeesByOrder(savedTees.map((t) => t.tee_code));
    state.courseAdd.selectedTees = [...state.courseAdd.lockedTees];
    savedTees.forEach((t) => {
      const code = normalizeTeeCode(t.tee_code);
      const g = normalizeGenderScope(t.gender_scope);
      const vKey = makeTeeVariantKey(code, g);
      state.courseAdd.teeMeta[vKey] = {
        cr: t.cr ?? '',
        sr: t.sr ?? '',
        total_meters: t.total_meters ?? '',
      };
      (t.hole_distances || []).forEach((dist, idx) => {
        if (state.courseAdd.holes[idx]) {
          state.courseAdd.holes[idx].distances[vKey] = dist;
          if (g === state.courseAdd.genderScope) {
            state.courseAdd.holes[idx].distances[code] = dist;
          }
        }
      });
    });
  }
  renderCourseAdd();
}

function buildCourseListHtml(courses, query) {
  const q = normalizeSearchText(query);
  const filtered = q ? courses.filter((c) => normalizeSearchText(c.name).includes(q)) : courses;
  if (!filtered.length) return `<p class="card-desc" style="padding:12px 0;">저장된 골프장이 없습니다.</p>`;
  return filtered.map((c) => `
    <div class="course-list-item">
      <p class="course-list-name">🚩 ${c.name}</p>
      ${c.layouts.map((l) => `
        <div class="layout-row" data-course-name="${c.name}" data-layout-id="${l.id}">
          <div class="layout-row-left"><span>${l.layout_name}</span><span class="hole-badge">${l.hole_count}H</span></div>
          <div class="tee-dots-group">
            ${sortTeesByOrder((l.tees || []).map((t) => t.tee_code)).map((code) => {
              const info = TEE_CODES[code] || TEE_CODES[3];
              return `<span class="tee-dot-sm" style="background:${info.color};border-color:${info.border};" title="${info.label}"></span>`;
            }).join('')}
          </div>
        </div>
      `).join('')}
    </div>
  `).join('');
}

function bindCourseListEvents(container, courses) {
  container.querySelectorAll('.layout-row').forEach((row) => {
    row.onclick = async () => {
      const targetCourse = courses.find((c) => c.name === row.dataset.courseName);
      const targetLayout = targetCourse?.layouts.find((l) => l.id === row.dataset.layoutId);
      await openCourseAdd(row.dataset.courseName, targetLayout || null);
    };
  });
}

async function renderCourses() {
  const main = document.getElementById('app-content');
  const courses = await getCoursesWithDetails();
  main.innerHTML = `
    <section class="card"><h2 class="card-title">🚩 골프장 관리</h2><p class="card-desc">저장된 골프장과 코스를 검색·추가하고 티박스 구성을 관리합니다.</p></section>
    <section class="card">
      <label class="field-label" for="search-course-input" style="margin-top:0;">🚩 골프장 추가</label>
      <input id="search-course-input" class="input" type="text" autocomplete="off" value="${state.courseSearch}" placeholder="골프장 이름 입력 (입력 시 저장된 구장 자동 검색)" />
      <div class="course-search-action"><span>일치하는 구장이 없으면 새 골프장으로 추가</span><button type="button" class="btn-add-sm" id="btn-go-course-add">+ 추가</button></div>
    </section>
    <section class="card" id="course-list-card">${buildCourseListHtml(courses, state.courseSearch)}</section>
  `;
  const searchInput = document.getElementById('search-course-input');
  const listCard = document.getElementById('course-list-card');
  let isComposing = false;
  const updateListOnly = () => { state.courseSearch = searchInput.value; listCard.innerHTML = buildCourseListHtml(courses, state.courseSearch); bindCourseListEvents(listCard, courses); };
  searchInput.addEventListener('compositionstart', () => { isComposing = true; });
  searchInput.addEventListener('compositionend', () => { isComposing = false; updateListOnly(); });
  searchInput.addEventListener('input', () => { state.courseSearch = searchInput.value; if (!isComposing) updateListOnly(); });
  bindCourseListEvents(listCard, courses);
  document.getElementById('btn-go-course-add').onclick = () => {
    const currentVal = (searchInput ? searchInput.value : state.courseSearch).trim();
    state.courseSearch = currentVal;
    openCourseAdd(currentVal);
  };
}

function renderCourseAdd() {
  const main = document.getElementById('app-content');
  const d = state.courseAdd;
  const activeHoleCount = Number(d.holeCount) === 9 ? 9 : 18;
  const holesToShow = d.holes.slice(0, activeHoleCount);
  const orderedTees = sortTeesByOrder(d.selectedTees);
  const activeGender = normalizeGenderScope(d.genderScope);

  const savedLinksHtml = d.savedLayouts.length
    ? d.savedLayouts.map((l) => `<button type="button" class="course-chip-link" data-layout-id="${l.id}">${l.layout_name} (${l.hole_count}H)</button>`).join('')
    : `<span>저장된 코스가 없습니다.</span>`;

  const teePickerHtml = TEE_ORDER.map((code) => {
    const t = TEE_CODES[code];
    const isChecked = d.selectedTees.includes(code);
    const isLocked = d.lockedTees.includes(code);
    return `
      <label class="tee-pick-item ${isLocked ? 'is-locked' : ''}">
        <span class="tee-dot" style="background:${t.color};border-color:${t.border};"></span>
        <input type="checkbox" class="tee-check" data-tee="${code}" ${isChecked ? 'checked' : ''} ${isLocked ? 'disabled' : ''} />
        <span>${t.label}</span>
      </label>
    `;
  }).join('');

  const teeMetaHtml = orderedTees.map((code) => {
    const t = TEE_CODES[code];
    const vKey = makeTeeVariantKey(code, activeGender);
    const meta = d.teeMeta[vKey] || { cr: '', sr: '', total_meters: '' };
    return `
      <div class="tee-meta-row">
        <div class="tee-meta-name"><span class="tee-dot-sm" style="background:${t.color};border-color:${t.border};"></span><span>${t.label} (${activeGender})</span></div>
        <input type="number" step="0.1" inputmode="decimal" class="mini-input meta-input" data-tee="${code}" data-field="cr" placeholder="CR" value="${meta.cr}" />
        <input type="number" inputmode="numeric" class="mini-input meta-input" data-tee="${code}" data-field="sr" placeholder="SR" value="${meta.sr}" />
        <input type="number" inputmode="numeric" class="mini-input meta-input" data-tee="${code}" data-field="total_meters" placeholder="총거리(m)" value="${meta.total_meters}" />
      </div>
    `;
  }).join('');

  const fixedRowsHtml = holesToShow.map((h) => `
    <div class="hole-grid-row">
      <div class="cell-h">${h.hole_number}H</div>
      <div class="cell-par"><input type="number" inputmode="numeric" class="mini-input hole-meta-input" data-hole="${h.hole_number}" data-field="par" value="${h.par}" /></div>
      <div class="cell-hcp"><input type="number" inputmode="numeric" class="mini-input hole-meta-input" data-hole="${h.hole_number}" data-field="hcp" value="${h.hcp}" /></div>
    </div>
  `).join('');

  const scrollHeadHtml = orderedTees.length
    ? orderedTees.map((code) => {
        const t = TEE_CODES[code];
        return `<div class="cell-dist cell-dist-head"><span class="tee-dot-sm" style="background:${t.color};border-color:${t.border};"></span><span>${t.label}</span></div>`;
      }).join('')
    : `<div class="cell-dist" style="width:auto;flex:1;font-size:11px;color:#64746B;">티박스를 선택하세요</div>`;

  const scrollRowsHtml = holesToShow.map((h) => `
    <div class="hole-grid-row">
      ${orderedTees.length
        ? orderedTees.map((code) => {
            const vKey = makeTeeVariantKey(code, activeGender);
            const val = (h.distances && (h.distances[vKey] ?? h.distances[code])) || '';
            return `<div class="cell-dist"><input type="number" inputmode="numeric" class="mini-input dist-input" data-hole="${h.hole_number}" data-tee="${code}" value="${val}" /></div>`;
          }).join('')
        : `<div class="cell-dist" style="width:auto;flex:1;"></div>`}
    </div>
  `).join('');

  main.innerHTML = `
    <section class="card">
      <div class="card-header-row"><h2 class="card-title">🚩 골프장 추가</h2><button type="button" class="btn-outline" id="btn-cancel-course-add">취소 / 이전화면</button></div>
      <label class="field-label" for="input-course-name">골프장명</label>
      <input id="input-course-name" class="input" type="text" autocomplete="off" value="${d.courseName}" placeholder="골프장 이름 입력" />
      <div class="row-2">
        <div>
          <label class="field-label" for="input-layout-name">코스명</label>
          <input id="input-layout-name" class="input" type="text" autocomplete="off" list="saved-layouts-list" value="${d.layoutName}" placeholder="예: Aller, Retour, Main Course" />
          <datalist id="saved-layouts-list">${d.savedLayouts.map((l) => `<option value="${l.layout_name}">${l.layout_name} (${l.hole_count}H)</option>`).join('')}</datalist>
        </div>
        <div>
          <label class="field-label" for="select-hole-count">홀수</label>
          <select id="select-hole-count" class="select">
            <option value="18" ${d.holeCount === 18 ? 'selected' : ''}>18H</option>
            <option value="9" ${d.holeCount === 9 ? 'selected' : ''}>9H</option>
          </select>
        </div>
      </div>
      <div class="saved-course-links" id="saved-course-links">${savedLinksHtml}</div>
      <div class="ai-scan-bar">
        <input id="input-scorecard-photo" type="file" accept="image/*" capture="environment" hidden />
        <button type="button" class="btn-ai-scan" id="btn-ai-scan-scorecard"><span>📷</span><span>스코어카드 사진으로 AI DB 자동 입력</span></button>
        <p class="ai-scan-status" id="ai-scan-status" hidden></p>
      </div>
      ${d.holeCount === 9 ? `<div class="tee-gender-row" style="margin-top:8px;"><strong>9H 구분:</strong>${Object.entries(COURSE_SEGMENT_CODES).filter(([k]) => k !== 'FULL').map(([k, label]) => `<label><input type="radio" name="segment-role" value="${k}" ${d.segmentRole === k ? 'checked' : ''} /> ${label}</label>`).join('')}</div>` : ''}
      <label class="field-label">티박스 선택 (프랑스 ffgolf 7종)</label>
      <div class="tee-picker-grid">${teePickerHtml}</div>
      <div class="tee-gender-row"><strong>구분:</strong>${Object.entries(TEE_GENDER_CODES).map(([k, label]) => `<label><input type="radio" name="tee-gender" value="${k}" ${d.genderScope === k ? 'checked' : ''} /> ${label}</label>`).join('')}</div>
      ${orderedTees.length ? `<div class="tee-meta-list">${teeMetaHtml}</div>` : ''}
      <div class="hole-table-wrap">
        <div class="hole-fixed-col"><div class="hole-grid-head"><div class="cell-h">홀</div><div class="cell-par" style="text-align:center;">Par</div><div class="cell-hcp" style="text-align:center;">HCP</div></div>${fixedRowsHtml}</div>
        <div class="hole-scroll-col"><div class="hole-grid-head">${scrollHeadHtml}</div>${scrollRowsHtml}</div>
      </div>
      <div class="scroll-hint">${orderedTees.length >= 4 ? '← 거리 영역을 좌우로 밀어 입력하세요 · 9홀 이상은 위아래 스크롤 →' : '9홀 이상은 위아래로 스크롤하세요'}</div>
      <button type="button" class="btn-primary" id="btn-save-course">저장</button>
    </section>
  `;

  document.getElementById('btn-cancel-course-add').onclick = () => renderCourses();
  const photoInput = document.getElementById('input-scorecard-photo');
  const scanBtn = document.getElementById('btn-ai-scan-scorecard');
  const scanStatus = document.getElementById('ai-scan-status');
  scanBtn.onclick = () => { photoInput.value = ''; photoInput.click(); };
  photoInput.onchange = () => {
    const file = photoInput.files && photoInput.files[0];
    if (!file) return;
    scanStatus.textContent = `선택된 사진: ${file.name} (AI 파싱 연동 대기 중)`;
    scanStatus.hidden = false;
    showToast('스코어카드 사진이 선택되었습니다. (AI 연동 예정)');
  };

  const courseNameInput = document.getElementById('input-course-name');
  courseNameInput.addEventListener('input', (e) => { d.courseName = e.target.value; });
  courseNameInput.addEventListener('change', async (e) => {
    d.courseName = e.target.value;
    await refreshSavedLayouts(d.courseName);
    const linksEl = document.getElementById('saved-course-links');
    if (linksEl) {
      linksEl.innerHTML = d.savedLayouts.length
        ? d.savedLayouts.map((l) => `<button type="button" class="course-chip-link" data-layout-id="${l.id}">${l.layout_name} (${l.hole_count}H)</button>`).join('')
        : `<span>저장된 코스가 없습니다.</span>`;
      linksEl.querySelectorAll('.course-chip-link').forEach((btn) => {
        btn.onclick = async () => {
          const layout = d.savedLayouts.find((l) => l.id === btn.dataset.layoutId);
          if (!layout) return;
          await openCourseAdd(d.courseName, layout);
          showToast(`${layout.layout_name} (${layout.hole_count}H) 불러옴`);
        };
      });
    }
  });

  document.getElementById('input-layout-name').oninput = (e) => { d.layoutName = e.target.value; };
  document.getElementById('select-hole-count').onchange = (e) => { d.holeCount = Number(e.target.value); d.segmentRole = d.holeCount === 9 ? 'ALLER' : 'FULL'; renderCourseAdd(); };
  main.querySelectorAll('.course-chip-link').forEach((btn) => {
    btn.onclick = async () => {
      const layout = d.savedLayouts.find((l) => l.id === btn.dataset.layoutId);
      if (!layout) return;
      await openCourseAdd(d.courseName, layout);
      showToast(`${layout.layout_name} (${layout.hole_count}H) 불러옴`);
    };
  });
  main.querySelectorAll('input[name="segment-role"]').forEach((r) => { r.onchange = (e) => { d.segmentRole = e.target.value; }; });
  main.querySelectorAll('input[name="tee-gender"]').forEach((r) => {
    r.onchange = (e) => {
      d.genderScope = normalizeGenderScope(e.target.value);
      renderCourseAdd();
    };
  });
  main.querySelectorAll('.tee-check').forEach((chk) => {
    chk.onchange = (e) => {
      const code = normalizeTeeCode(e.target.dataset.tee);
      if (e.target.checked) {
        if (!d.selectedTees.includes(code)) { d.selectedTees.push(code); d.selectedTees = sortTeesByOrder(d.selectedTees); }
        const vKey = makeTeeVariantKey(code, activeGender);
        if (!d.teeMeta[vKey]) d.teeMeta[vKey] = { cr: '', sr: '', total_meters: '' };
      } else {
        d.selectedTees = d.selectedTees.filter((c) => c !== code);
      }
      renderCourseAdd();
    };
  });
  main.querySelectorAll('.meta-input').forEach((inp) => {
    inp.oninput = (e) => {
      const code = normalizeTeeCode(e.target.dataset.tee);
      const field = e.target.dataset.field;
      const vKey = makeTeeVariantKey(code, activeGender);
      if (!d.teeMeta[vKey]) d.teeMeta[vKey] = { cr: '', sr: '', total_meters: '' };
      d.teeMeta[vKey][field] = e.target.value;
    };
  });
  main.querySelectorAll('.hole-meta-input').forEach((inp) => {
    inp.oninput = (e) => {
      const holeIdx = Number(e.target.dataset.hole) - 1;
      d.holes[holeIdx][e.target.dataset.field] = e.target.value;
    };
  });
  main.querySelectorAll('.dist-input').forEach((inp) => {
    inp.oninput = (e) => {
      const holeIdx = Number(e.target.dataset.hole) - 1;
      const code = normalizeTeeCode(e.target.dataset.tee);
      const vKey = makeTeeVariantKey(code, activeGender);
      d.holes[holeIdx].distances[vKey] = e.target.value;
      d.holes[holeIdx].distances[code] = e.target.value;
    };
  });

  document.getElementById('btn-save-course').onclick = async () => {
    if (!d.courseName.trim() || !d.layoutName.trim()) { showToast('골프장명과 코스명을 입력해 주세요.'); return; }
    const teesPayload = [];
    sortTeesByOrder(d.selectedTees).forEach((code) => {
      const variants = ['M', 'F', 'U'].filter((g) => Boolean(d.teeMeta[makeTeeVariantKey(code, g)]));
      const gendersToSave = variants.length ? variants : [activeGender];
      gendersToSave.forEach((g) => {
        const vKey = makeTeeVariantKey(code, g);
        const meta = d.teeMeta[vKey] || { cr: '', sr: '', total_meters: '' };
        teesPayload.push({
          tee_code: code,
          gender_scope: g,
          cr: meta.cr ?? '',
          sr: meta.sr ?? '',
          total_meters: meta.total_meters ?? '',
          hole_distances: holesToShow.map((h) => h.distances[vKey] ?? h.distances[code] ?? ''),
        });
      });
    });

    await saveCourseBundle({
      courseName: d.courseName,
      layoutName: d.layoutName,
      holeCount: d.holeCount,
      segmentRole: d.segmentRole,
      tees: teesPayload,
      holes: holesToShow.map((h) => ({ hole_number: h.hole_number, par: h.par, hcp: h.hcp })),
    });
    showToast('골프장 정보가 저장되었습니다.');
    await renderCourses();
  };
}

function renderTab(tab) {
  state.activeTab = tab;
  setActiveNav(tab);
  switch (tab) {
    case 'home': renderHome(); break;
    case 'round_start': renderEmptyPage({ title: '⛳ 새 라운드 시작' }); break;
    case 'scorecards': renderEmptyPage({ title: '📝 스코어 카드', actionBtn: { label: '라운드 상세 보기 (빈 페이지)', onClick: () => renderTab('round_detail') } }); break;
    case 'round_detail': setActiveNav('scorecards'); renderEmptyPage({ title: '📄 완료된 라운드 상세', backTab: 'scorecards', backLabel: '◀ 기록 목록으로' }); break;
    case 'courses': renderCourses(); break;
    case 'companions': renderEmptyPage({ title: '👥 동반자 관리' }); break;
    case 'stats': renderEmptyPage({ title: '📊 통계' }); break;
    case 'settings': renderSettings(); break;
  }
}

async function initApp() {
  window.addEventListener('online', updateNetworkBadge);
  window.addEventListener('offline', updateNetworkBadge);
  updateNetworkBadge();
  const headerHomeBtn = document.getElementById('header-home-btn');
  if (headerHomeBtn) headerHomeBtn.addEventListener('click', () => renderTab('home'));
  document.querySelectorAll('.nav-btn').forEach((btn) => btn.addEventListener('click', () => renderTab(btn.dataset.tab)));
  try {
    await openDB();
    await getAllCourses();
    await ensureProfileLoaded();
    renderTab('home');
  } catch (err) {
    const errEl = document.getElementById('init-error-msg');
    if (errEl) { errEl.textContent = '초기화 오류: ' + (err?.message || err); errEl.hidden = false; }
  }
}

document.addEventListener('DOMContentLoaded', initApp);
