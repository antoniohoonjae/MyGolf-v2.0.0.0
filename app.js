// MyGolf Tracker v2 - app.js (코스명 아래 스코어카드 사진 AI 자동 입력 버튼 추가)
import {
  TEE_CODES,
  TEE_ORDER,
  TEE_GENDER_CODES,
  COURSE_SEGMENT_CODES,
} from './codes.js';
import {
  openDB,
  getAllCourses,
  getLayoutsByCourseName,
  getTeesByLayoutId,
  getCoursesWithDetails,
  saveCourseBundle,
} from './db.js';

const state = {
  activeTab: 'home',
  settingsSubTab: 'settings',
  courseSearch: '',
  courseAdd: createEmptyCourseAdd(''),
};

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

function renderHome() {
  const main = document.getElementById('app-content');
  main.innerHTML = `
    <section class="home-grid" aria-label="홈 메뉴">
      <button type="button" class="home-tile" data-nav="round_start">
        <span class="home-tile-icon">⛳</span>
        <span class="home-tile-title">라운드 시작</span>
      </button>
      <button type="button" class="home-tile" data-nav="scorecards">
        <span class="home-tile-icon">📋</span>
        <span class="home-tile-title">스코어 카드</span>
      </button>
      <button type="button" class="home-tile" data-nav="courses">
        <span class="home-tile-icon">🚩</span>
        <span class="home-tile-title">골프장 정보</span>
      </button>
      <button type="button" class="home-tile" data-nav="companions">
        <span class="home-tile-icon">👥</span>
        <span class="home-tile-title">동반자</span>
      </button>
      <button type="button" class="home-tile" data-nav="stats">
        <span class="home-tile-icon">📊</span>
        <span class="home-tile-title">통계</span>
      </button>
      <button type="button" class="home-tile" data-nav="settings">
        <span class="home-tile-icon">⚙️</span>
        <span class="home-tile-title">설정</span>
        <span class="home-tile-sub">설정, 백업, 동기화, 내 정보</span>
      </button>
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
  if (backTab) {
    document.getElementById('btn-empty-back').onclick = () => renderTab(backTab);
  }
  if (actionBtn) {
    document.getElementById('btn-empty-action').onclick = actionBtn.onClick;
  }
}

function renderSettingsEmpty() {
  const main = document.getElementById('app-content');
  const isSettings = state.settingsSubTab === 'settings';
  main.innerHTML = `
    <div class="seg-tabs">
      <button type="button" class="seg-tab-btn ${isSettings ? 'active' : ''}" data-sub="settings">⚙️ 설정</button>
      <button type="button" class="seg-tab-btn ${!isSettings ? 'active' : ''}" data-sub="profile">👤 내 정보</button>
    </div>
    <section class="card empty-page-card">
      <h2 class="card-title">${isSettings ? '⚙️ 설정' : '👤 내 정보'}</h2>
    </section>
  `;
  main.querySelectorAll('.seg-tab-btn').forEach((btn) => {
    btn.onclick = () => {
      state.settingsSubTab = btn.dataset.sub;
      renderSettingsEmpty();
    };
  });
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
    state.courseAdd.lockedTees = savedTees.map((t) => t.tee_code);
    state.courseAdd.selectedTees = [...state.courseAdd.lockedTees];
    savedTees.forEach((t) => {
      state.courseAdd.teeMeta[t.tee_code] = {
        cr: t.cr || '',
        sr: t.sr || '',
        total_meters: t.total_meters || '',
      };
      (t.hole_distances || []).forEach((dist, idx) => {
        if (state.courseAdd.holes[idx]) {
          state.courseAdd.holes[idx].distances[t.tee_code] = dist;
        }
      });
    });
  }
  renderCourseAdd();
}

function buildCourseListHtml(courses, query) {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? courses.filter((c) => c.name.toLowerCase().includes(q))
    : courses;

  if (!filtered.length) {
    return `<p class="card-desc" style="padding:12px 0;">저장된 골프장이 없습니다.</p>`;
  }

  return filtered.map((c) => `
    <div class="course-list-item">
      <p class="course-list-name">🚩 ${c.name}</p>
      ${c.layouts.map((l) => `
        <div class="layout-row" data-course-name="${c.name}" data-layout-id="${l.id}">
          <div class="layout-row-left">
            <span>${l.layout_name}</span>
            <span class="hole-badge">${l.hole_count}H</span>
          </div>
          <div class="tee-dots-group">
            ${(l.tees || []).map((t) => {
              const info = TEE_CODES[t.tee_code] || TEE_CODES.Jaune;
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
      const courseName = row.dataset.courseName;
      const layoutId = row.dataset.layoutId;
      const targetCourse = courses.find((c) => c.name === courseName);
      const targetLayout = targetCourse?.layouts.find((l) => l.id === layoutId);
      await openCourseAdd(courseName, targetLayout || null);
    };
  });
}

async function renderCourses() {
  const main = document.getElementById('app-content');
  const courses = await getCoursesWithDetails();

  main.innerHTML = `
    <section class="card">
      <h2 class="card-title">🚩 골프장 관리</h2>
      <p class="card-desc">저장된 골프장과 코스를 검색·추가하고 티박스 구성을 관리합니다.</p>
    </section>

    <section class="card">
      <label class="field-label" for="search-course-input" style="margin-top:0;">🚩 골프장 추가</label>
      <input id="search-course-input" class="input" type="text" autocomplete="off" value="${state.courseSearch}" placeholder="골프장 이름 입력 (입력 시 저장된 구장 자동 검색)" />
      <div class="course-search-action">
        <span>일치하는 구장이 없으면 새 골프장으로 추가</span>
        <button type="button" class="btn-add-sm" id="btn-go-course-add">+ 추가</button>
      </div>
    </section>

    <section class="card" id="course-list-card">
      ${buildCourseListHtml(courses, state.courseSearch)}
    </section>
  `;

  const searchInput = document.getElementById('search-course-input');
  const listCard = document.getElementById('course-list-card');
  let isComposing = false;

  const updateListOnly = () => {
    state.courseSearch = searchInput.value;
    listCard.innerHTML = buildCourseListHtml(courses, state.courseSearch);
    bindCourseListEvents(listCard, courses);
  };

  searchInput.addEventListener('compositionstart', () => {
    isComposing = true;
  });

  searchInput.addEventListener('compositionend', () => {
    isComposing = false;
    updateListOnly();
  });

  searchInput.addEventListener('input', () => {
    state.courseSearch = searchInput.value;
    if (!isComposing) {
      updateListOnly();
    }
  });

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

  const savedLinksHtml = d.savedLayouts.length
    ? d.savedLayouts.map((l) =>
        `<button type="button" class="course-chip-link" data-layout-id="${l.id}">${l.layout_name} (${l.hole_count}H)</button>`
      ).join('')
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

  const teeMetaHtml = d.selectedTees.map((code) => {
    const t = TEE_CODES[code];
    const meta = d.teeMeta[code] || { cr: '', sr: '', total_meters: '' };
    return `
      <div class="tee-meta-row">
        <div class="tee-meta-name">
          <span class="tee-dot-sm" style="background:${t.color};border-color:${t.border};"></span>
          <span>${t.label}</span>
        </div>
        <input type="number" step="0.1" inputmode="decimal" class="mini-input meta-input" data-tee="${code}" data-field="cr" placeholder="CR" value="${meta.cr}" />
        <input type="number" inputmode="numeric" class="mini-input meta-input" data-tee="${code}" data-field="sr" placeholder="SR" value="${meta.sr}" />
        <input type="number" inputmode="numeric" class="mini-input meta-input" data-tee="${code}" data-field="total_meters" placeholder="총거리(m)" value="${meta.total_meters}" />
      </div>
    `;
  }).join('');

  const fixedRowsHtml = holesToShow.map((h) => `
    <div class="hole-grid-row">
      <div class="cell-h">${h.hole_number}H</div>
      <div class="cell-par">
        <input type="number" inputmode="numeric" class="mini-input hole-meta-input" data-hole="${h.hole_number}" data-field="par" value="${h.par}" />
      </div>
      <div class="cell-hcp">
        <input type="number" inputmode="numeric" class="mini-input hole-meta-input" data-hole="${h.hole_number}" data-field="hcp" value="${h.hcp}" />
      </div>
    </div>
  `).join('');

  const scrollHeadHtml = d.selectedTees.length
    ? d.selectedTees.map((code) => {
        const t = TEE_CODES[code];
        return `
          <div class="cell-dist cell-dist-head">
            <span class="tee-dot-sm" style="background:${t.color};border-color:${t.border};"></span>
            <span>${t.label}</span>
          </div>
        `;
      }).join('')
    : `<div class="cell-dist" style="width:auto;flex:1;font-size:11px;color:#64746B;">티박스를 선택하세요</div>`;

  const scrollRowsHtml = holesToShow.map((h) => `
    <div class="hole-grid-row">
      ${
        d.selectedTees.length
          ? d.selectedTees.map((code) => `
              <div class="cell-dist">
                <input type="number" inputmode="numeric" class="mini-input dist-input"
                  data-hole="${h.hole_number}" data-tee="${code}"
                  value="${(h.distances && h.distances[code]) || ''}" />
              </div>
            `).join('')
          : `<div class="cell-dist" style="width:auto;flex:1;"></div>`
      }
    </div>
  `).join('');

  main.innerHTML = `
    <section class="card">
      <div class="card-header-row">
        <h2 class="card-title">🚩 골프장 추가</h2>
        <button type="button" class="btn-outline" id="btn-cancel-course-add">취소 / 이전화면</button>
      </div>

      <label class="field-label" for="input-course-name">골프장명</label>
      <input id="input-course-name" class="input" type="text" autocomplete="off" value="${d.courseName}" placeholder="골프장 이름 입력" />

      <div class="row-2">
        <div>
          <label class="field-label" for="input-layout-name">코스명</label>
          <input id="input-layout-name" class="input" type="text" autocomplete="off" list="saved-layouts-list" value="${d.layoutName}" placeholder="예: Aller, Retour, Main Course" />
          <datalist id="saved-layouts-list">
            ${d.savedLayouts.map((l) => `<option value="${l.layout_name}">${l.layout_name} (${l.hole_count}H)</option>`).join('')}
          </datalist>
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
        <button type="button" class="btn-ai-scan" id="btn-ai-scan-scorecard">
          <span>📷</span>
          <span>스코어카드 사진으로 AI DB 자동 입력</span>
        </button>
        <p class="ai-scan-status" id="ai-scan-status" hidden></p>
      </div>

      ${d.holeCount === 9 ? `
        <div class="tee-gender-row" style="margin-top:8px;">
          <strong>9H 구분:</strong>
          ${Object.entries(COURSE_SEGMENT_CODES).filter(([k]) => k !== 'FULL').map(([k, label]) => `
            <label><input type="radio" name="segment-role" value="${k}" ${d.segmentRole === k ? 'checked' : ''} /> ${label}</label>
          `).join('')}
        </div>
      ` : ''}

      <label class="field-label">티박스 선택 (프랑스 ffgolf 7종)</label>
      <div class="tee-picker-grid">${teePickerHtml}</div>

      <div class="tee-gender-row">
        <strong>구분:</strong>
        ${Object.entries(TEE_GENDER_CODES).map(([k, label]) => `
          <label><input type="radio" name="tee-gender" value="${k}" ${d.genderScope === k ? 'checked' : ''} /> ${label}</label>
        `).join('')}
      </div>

      ${d.selectedTees.length ? `<div class="tee-meta-list">${teeMetaHtml}</div>` : ''}

      <div class="hole-table-wrap">
        <div class="hole-fixed-col">
          <div class="hole-grid-head">
            <div class="cell-h">홀</div>
            <div class="cell-par" style="text-align:center;">Par</div>
            <div class="cell-hcp" style="text-align:center;">HCP</div>
          </div>
          ${fixedRowsHtml}
        </div>
        <div class="hole-scroll-col">
          <div class="hole-grid-head">${scrollHeadHtml}</div>
          ${scrollRowsHtml}
        </div>
      </div>
      ${d.selectedTees.length >= 4 ? `<div class="scroll-hint">← 거리 영역을 좌우로 밀어 입력하세요 →</div>` : ''}

      <button type="button" class="btn-primary" id="btn-save-course">저장</button>
    </section>
  `;

  document.getElementById('btn-cancel-course-add').onclick = () => {
    renderCourses();
  };

  const photoInput = document.getElementById('input-scorecard-photo');
  const scanBtn = document.getElementById('btn-ai-scan-scorecard');
  const scanStatus = document.getElementById('ai-scan-status');

  scanBtn.onclick = () => {
    photoInput.value = '';
    photoInput.click();
  };

  photoInput.onchange = () => {
    const file = photoInput.files && photoInput.files[0];
    if (!file) return;
    scanStatus.textContent = `선택된 사진: ${file.name} (AI 파싱 연동 대기 중)`;
    scanStatus.hidden = false;
    showToast('스코어카드 사진이 선택되었습니다. (AI 연동 예정)');
  };

  const courseNameInput = document.getElementById('input-course-name');
  courseNameInput.addEventListener('input', (e) => {
    d.courseName = e.target.value;
  });
  courseNameInput.addEventListener('change', async (e) => {
    d.courseName = e.target.value;
    await refreshSavedLayouts(d.courseName);
    const linksEl = document.getElementById('saved-course-links');
    if (linksEl) {
      linksEl.innerHTML = d.savedLayouts.length
        ? d.savedLayouts.map((l) =>
            `<button type="button" class="course-chip-link" data-layout-id="${l.id}">${l.layout_name} (${l.hole_count}H)</button>`
          ).join('')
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

  document.getElementById('input-layout-name').oninput = (e) => {
    d.layoutName = e.target.value;
  };

  document.getElementById('select-hole-count').onchange = (e) => {
    d.holeCount = Number(e.target.value);
    d.segmentRole = d.holeCount === 9 ? 'ALLER' : 'FULL';
    renderCourseAdd();
  };

  main.querySelectorAll('.course-chip-link').forEach((btn) => {
    btn.onclick = async () => {
      const layout = d.savedLayouts.find((l) => l.id === btn.dataset.layoutId);
      if (!layout) return;
      await openCourseAdd(d.courseName, layout);
      showToast(`${layout.layout_name} (${layout.hole_count}H) 불러옴`);
    };
  });

  main.querySelectorAll('input[name="segment-role"]').forEach((r) => {
    r.onchange = (e) => { d.segmentRole = e.target.value; };
  });

  main.querySelectorAll('input[name="tee-gender"]').forEach((r) => {
    r.onchange = (e) => { d.genderScope = e.target.value; };
  });

  main.querySelectorAll('.tee-check').forEach((chk) => {
    chk.onchange = (e) => {
      const code = e.target.dataset.tee;
      if (e.target.checked) {
        if (!d.selectedTees.includes(code)) d.selectedTees.push(code);
        if (!d.teeMeta[code]) d.teeMeta[code] = { cr: '', sr: '', total_meters: '' };
      } else {
        d.selectedTees = d.selectedTees.filter((c) => c !== code);
      }
      renderCourseAdd();
    };
  });

  main.querySelectorAll('.meta-input').forEach((inp) => {
    inp.oninput = (e) => {
      const { tee, field } = e.target.dataset;
      if (!d.teeMeta[tee]) d.teeMeta[tee] = { cr: '', sr: '', total_meters: '' };
      d.teeMeta[tee][field] = e.target.value;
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
      d.holes[holeIdx].distances[e.target.dataset.tee] = e.target.value;
    };
  });

  document.getElementById('btn-save-course').onclick = async () => {
    if (!d.courseName.trim() || !d.layoutName.trim()) {
      showToast('골프장명과 코스명을 입력해 주세요.');
      return;
    }
    const teesPayload = d.selectedTees.map((code) => ({
      tee_code: code,
      gender_scope: d.genderScope,
      cr: d.teeMeta[code]?.cr || '',
      sr: d.teeMeta[code]?.sr || '',
      total_meters: d.teeMeta[code]?.total_meters || '',
      hole_distances: holesToShow.map((h) => h.distances[code] || ''),
    }));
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
    case 'home':
      renderHome();
      break;
    case 'round_start':
      renderEmptyPage({ title: '⛳ 새 라운드 시작' });
      break;
    case 'scorecards':
      renderEmptyPage({
        title: '📝 스코어 카드',
        actionBtn: {
          label: '라운드 상세 보기 (빈 페이지)',
          onClick: () => renderTab('round_detail'),
        },
      });
      break;
    case 'round_detail':
      setActiveNav('scorecards');
      renderEmptyPage({
        title: '📄 완료된 라운드 상세',
        backTab: 'scorecards',
        backLabel: '◀ 기록 목록으로',
      });
      break;
    case 'courses':
      renderCourses();
      break;
    case 'companions':
      renderEmptyPage({ title: '👥 동반자 관리' });
      break;
    case 'stats':
      renderEmptyPage({ title: '📊 통계' });
      break;
    case 'settings':
      renderSettingsEmpty();
      break;
  }
}

async function initApp() {
  window.addEventListener('online', updateNetworkBadge);
  window.addEventListener('offline', updateNetworkBadge);
  updateNetworkBadge();

  const headerHomeBtn = document.getElementById('header-home-btn');
  if (headerHomeBtn) {
    headerHomeBtn.addEventListener('click', () => renderTab('home'));
  }

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => renderTab(btn.dataset.tab));
  });

  try {
    await openDB();
    await getAllCourses();
    renderTab('home');
  } catch (err) {
    const errEl = document.getElementById('init-error-msg');
    if (errEl) {
      errEl.textContent = '초기화 오류: ' + (err?.message || err);
      errEl.hidden = false;
    }
  }
}

document.addEventListener('DOMContentLoaded', initApp);
