// MyGolf Tracker v2 - app.js (뼈대 + 골프장 추가 UI/거리 내부 가로 스크롤)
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
  saveCourseBundle,
} from './db.js';

const state = {
  activeTab: 'courses', // 기본 진입 테스트: 골프장 탭 -> 골프장 추가 뼈대 확인 가능
  courseAdd: {
    courseName: 'Golf Paris Val d'Europe',
    layoutName: '',
    holeCount: 18,
    segmentRole: 'FULL',
    genderScope: 'M',
    selectedTees: [], // 처음엔 비어있음 -> 체크할 때마다 CR/SR/총거리 및 홀 거리 컬럼 생성
    lockedTees: [],   // 이미 저장된 코스 선택 시 잠금 처리
    savedLayouts: [],
    teeMeta: {},      // { Jaune: { cr: '', sr: '', total_meters: '' } }
    holes: Array.from({ length: 18 }, (_, i) => ({
      hole_number: i + 1,
      par: '',
      hcp: '',
      distances: {},
    })),
  },
};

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

function renderPlaceholder(title, desc) {
  const main = document.getElementById('app-content');
  main.innerHTML = `
    <section class="card">
      <h2 class="card-title">${title}</h2>
      <p class="card-desc">${desc}</p>
    </section>
  `;
}

async function refreshSavedLayouts(courseName) {
  state.courseAdd.savedLayouts = await getLayoutsByCourseName(courseName);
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
      <input id="input-course-name" class="input" type="text" value="${d.courseName}" placeholder="골프장 이름 입력" />

      <div class="row-2">
        <div>
          <label class="field-label" for="input-layout-name">코스명</label>
          <input id="input-layout-name" class="input" type="text" list="saved-layouts-list" value="${d.layoutName}" placeholder="예: Aller, Retour, Main Course" />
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

      <div class="saved-course-links">${savedLinksHtml}</div>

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

  // 이벤트 바인딩
  document.getElementById('btn-cancel-course-add').onclick = () => {
    renderPlaceholder('🚩 골프장 관리', '저장된 골프장과 코스를 검색·추가하는 화면 뼈대입니다.');
  };

  document.getElementById('input-course-name').onchange = async (e) => {
    d.courseName = e.target.value;
    await refreshSavedLayouts(d.courseName);
    renderCourseAdd();
  };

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
      d.layoutName = layout.layout_name;
      d.holeCount = layout.hole_count;
      const savedTees = await getTeesByLayoutId(layout.id);
      d.lockedTees = savedTees.map((t) => t.tee_code);
      d.selectedTees = [...new Set([...d.lockedTees, ...d.selectedTees])];
      renderCourseAdd();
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
    await refreshSavedLayouts(d.courseName);
    showToast('골프장 정보가 저장되었습니다.');
  };
}

function renderTab(tab) {
  state.activeTab = tab;
  setActiveNav(tab);
  switch (tab) {
    case 'round_start':
      renderPlaceholder('⛳ 새 라운드 시작', '골프장/코스/시작 일시/게임 방식/동반자 3명 선택 화면 뼈대입니다.');
      break;
    case 'scorecards':
      renderPlaceholder('📝 스코어 카드', '저장된 라운드 기록 목록 및 상세 기록 화면 뼈대입니다.');
      break;
    case 'courses':
      renderCourseAdd();
      break;
    case 'companions':
      renderPlaceholder('👥 동반자 관리', '동반자 등록/목록(이름·핸디·출발티·성별) 화면 뼈대입니다.');
      break;
    case 'stats':
      renderPlaceholder('📊 통계', 'WHS 핸디캡 인덱스, 평균 타수/퍼팅, FIR/GIR, 컨택 품질 분포 화면 뼈대입니다.');
      break;
    case 'settings':
      renderPlaceholder('⚙️ 설정', '환경 설정, 내 정보, Google Drive 동기화 및 JSON 백업/복원 화면 뼈대입니다.');
      break;
  }
}

async function initApp() {
  window.addEventListener('online', updateNetworkBadge);
  window.addEventListener('offline', updateNetworkBadge);
  updateNetworkBadge();

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => renderTab(btn.dataset.tab));
  });

  try {
    await openDB();
    await getAllCourses();
    await refreshSavedLayouts(state.courseAdd.courseName);
    renderTab('courses');
  } catch (err) {
    const errEl = document.getElementById('init-error-msg');
    if (errEl) {
      errEl.textContent = '초기화 오류: ' + (err?.message || err);
      errEl.hidden = false;
    }
  }
}

document.addEventListener('DOMContentLoaded', initApp);
