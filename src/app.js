import { icon } from './icons.js';
import {
  toLocalISO,
  addDays,
  diffDays,
  formatShortDate,
  formatTimeNow,
  fmtRM,
  fmtShort,
  splitAmount,
  suggestAutoSavings,
  calculateSavingsFirstPlan,
  computeMetrics,
} from './engine.js';
import {
  WALLET_CATEGORIES,
  loadState,
  saveState,
  exportStateJSON,
} from './storage.js';

let state = loadState();
let currentTab = 'today';
let activeSheet = null;
let toastTimer = null;

// Ephemeral drafts for sheets & setup
let logDraft = { raw: '', category: 'food', note: '' };
let setupDraft = {
  balance: 2400,
  startDate: toLocalISO(),
  paydayDate: addDays(toLocalISO(), 34),
  autoMode: true,
  asbAmount: state.locks?.asbAmount ?? 750,
  emergencyAmount: state.locks?.emergencyAmount ?? 112,
};

function syncDraftWithAuto() {
  if (!setupDraft.autoMode) return;
  const s = suggestAutoSavings({
    bankBalance: setupDraft.balance,
    startDate: setupDraft.startDate,
    paydayDate: setupDraft.paydayDate,
    commitments: state.commitments,
    buckets: state.buckets,
  });
  setupDraft.asbAmount = s.asb;
  setupDraft.emergencyAmount = s.emergency;
}

const els = {
  toast: document.getElementById('toast'),
  toastTitle: document.getElementById('toast-title'),
  toastBody: document.getElementById('toast-body'),
  mainScroll: document.getElementById('main-scroll'),
  viewOnboarding: document.getElementById('view-onboarding'),
  viewToday: document.getElementById('view-today'),
  viewVault: document.getElementById('view-vault'),
  viewCycle: document.getElementById('view-cycle'),
  bottomNav: document.getElementById('bottom-nav'),
  sheetBackdrop: document.getElementById('sheet-backdrop'),
  sheetPanel: document.getElementById('sheet-panel'),
  importInput: document.getElementById('import-file-input'),
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getAllCategories() {
  return [
    ...WALLET_CATEGORIES,
    ...state.buckets.map((b) => ({
      id: b.id,
      label: b.name,
      target: 'vault',
      icon: b.icon || 'bag',
    })),
  ];
}

function persist() {
  saveState(state);
}

function showToast(title, body = '') {
  els.toastTitle.textContent = title;
  els.toastBody.textContent = body;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2800);
}

// ============================================================================
// RENDER ROUTER
// ============================================================================
function render() {
  const hasCycle = Boolean(state.onboarded && state.cycle);

  els.viewOnboarding.classList.toggle('hidden', hasCycle);
  els.bottomNav.classList.toggle('hidden', !hasCycle);

  if (!hasCycle) {
    els.viewToday.classList.add('hidden');
    els.viewVault.classList.add('hidden');
    els.viewCycle.classList.add('hidden');
    renderOnboarding();
    return;
  }

  els.viewToday.classList.toggle('hidden', currentTab !== 'today');
  els.viewVault.classList.toggle('hidden', currentTab !== 'vault');
  els.viewCycle.classList.toggle('hidden', currentTab !== 'cycle');

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === currentTab);
  });

  const m = computeMetrics(state);
  if (!m) return;

  if (currentTab === 'today') renderToday(m);
  if (currentTab === 'vault') renderVault(m);
  if (currentTab === 'cycle') renderCycle(m);
}

function switchTab(tab) {
  currentTab = tab;
  els.mainScroll.scrollTop = 0;
  render();
}

// ============================================================================
// ONBOARDING (FIRST PAYDAY SETUP)
// ============================================================================
function renderOnboarding() {
  syncDraftWithAuto();
  const plan = calculateSavingsFirstPlan({
    bankBalance: setupDraft.balance,
    startDate: setupDraft.startDate,
    paydayDate: setupDraft.paydayDate,
    commitments: state.commitments,
    buckets: state.buckets,
    asbAmount: setupDraft.asbAmount,
    emergencyAmount: setupDraft.emergencyAmount,
  });

  const activeDays = diffDays(setupDraft.startDate, setupDraft.paydayDate);
  const asbPct = setupDraft.balance > 0 ? Math.round((setupDraft.asbAmount / setupDraft.balance) * 100) : 0;

  els.viewOnboarding.innerHTML = `
    <div style="padding-top: 8px;">
      <div class="label-muted">BajetJela</div>
      <h1 style="margin: 4px 0 0; font-size: 26px; font-weight: 600; letter-spacing: -0.02em;">Start your payday</h1>
    </div>

    <div>
      <div class="row-between mb-2">
        <span class="label-muted">Bank Balance</span>
        <span class="label-faint">Salary + leftover</span>
      </div>
      <div class="input-box">
        <span class="label-faint" style="font-size: 15px;">RM</span>
        <input id="ob-balance" type="number" inputmode="decimal" step="50" value="${setupDraft.balance}" class="num" />
      </div>
    </div>

    <div>
      <div class="row-between mb-2">
        <span class="label-muted">Next Payday</span>
        <div class="seg-pills">
          ${[28, 30, 34].map((d) => `
            <button type="button" class="seg-pill ${activeDays === d ? 'active' : ''}" data-ob-days="${d}">${d}d</button>
          `).join('')}
        </div>
      </div>
      <div class="input-box input-sm">
        <input id="ob-payday-date" type="date" value="${setupDraft.paydayDate}" min="${addDays(setupDraft.startDate, 1)}" />
      </div>
    </div>

    <div>
      <div class="row-between mb-2">
        <span class="label-muted">Savings <span id="ob-asb-pct" class="label-faint">${asbPct > 0 ? `· ${asbPct}% ASB` : ''}</span></span>
        <button type="button" id="ob-auto-btn" class="seg-pill ${setupDraft.autoMode ? 'active' : ''}" style="border:1px solid var(--border);">Auto</button>
      </div>
      <div class="grid-2">
        <div class="card" style="padding: 10px 14px;">
          <label class="label-muted" for="ob-asb">ASB</label>
          <div style="display:flex; align-items:baseline; gap:4px; margin-top:4px;">
            <span class="label-faint">RM</span>
            <input id="ob-asb" type="number" inputmode="decimal" step="50" value="${setupDraft.asbAmount}" class="num" style="width:100%; border:none; outline:none; background:transparent; font-size:17px; font-weight:600;" />
          </div>
        </div>
        <div class="card" style="padding: 10px 14px;">
          <label class="label-muted" for="ob-emg">Emergency</label>
          <div style="display:flex; align-items:baseline; gap:4px; margin-top:4px;">
            <span class="label-faint">RM</span>
            <input id="ob-emg" type="number" inputmode="decimal" step="10" value="${setupDraft.emergencyAmount}" class="num" style="width:100%; border:none; outline:none; background:transparent; font-size:17px; font-weight:600;" />
          </div>
        </div>
      </div>
    </div>

    <div class="list-card" id="ob-summary">
      ${renderPlanBreakdownRows(plan)}
    </div>

    <button type="button" id="ob-start-btn" class="btn-primary" ${plan.shortfall ? 'disabled' : ''}>
      Start Cycle
    </button>
  `;

  bindPaydayFormHandlers('ob', () => {
    const p = calculateSavingsFirstPlan({
      bankBalance: setupDraft.balance,
      startDate: setupDraft.startDate,
      paydayDate: setupDraft.paydayDate,
      commitments: state.commitments,
      buckets: state.buckets,
      asbAmount: setupDraft.asbAmount,
      emergencyAmount: setupDraft.emergencyAmount,
    });
    const sum = document.getElementById('ob-summary');
    const btn = document.getElementById('ob-start-btn');
    const pctEl = document.getElementById('ob-asb-pct');
    const autoBtn = document.getElementById('ob-auto-btn');
    const pctVal = setupDraft.balance > 0 ? Math.round((setupDraft.asbAmount / setupDraft.balance) * 100) : 0;
    if (pctEl) pctEl.textContent = pctVal > 0 ? `· ${pctVal}% ASB` : '';
    if (autoBtn) autoBtn.classList.toggle('active', setupDraft.autoMode);
    if (sum) {
      sum.innerHTML = renderPlanBreakdownRows(p);
      bindBreakdownEditButtons(sum);
    }
    if (btn) btn.disabled = p.shortfall;
  });

  bindBreakdownEditButtons(els.viewOnboarding);

  document.getElementById('ob-start-btn').addEventListener('click', () => {
    commitNewCycle();
  });
}

function renderPlanBreakdownRows(p) {
  if (p.shortfall) {
    return `
      <div style="padding: 16px; text-align: center; font-size: 13px; font-weight: 500;" class="text-warn">
        Need ${fmtShort(p.neededMinimum)} for bills, savings &amp; buckets
      </div>
      <div class="list-row" style="justify-content: center; gap: 16px;">
        <button type="button" class="pill-btn" data-edit-list="commitments">Edit Bills</button>
        <button type="button" class="pill-btn" data-edit-list="buckets">Edit Buckets</button>
      </div>
    `;
  }

  return `
    <button type="button" class="list-row" data-edit-list="commitments">
      <span class="label-muted">Commitments (${state.commitments.length}) · Edit</span>
      <span class="num" style="font-size:13px; font-weight:500;">-${fmtShort(p.billsTotal)}</span>
    </button>
    <div class="list-row">
      <span class="label-muted">Savings Locked</span>
      <span class="num text-safe" style="font-size:13px; font-weight:500;">-${fmtShort(p.savingsTotal)}</span>
    </div>
    <button type="button" class="list-row" data-edit-list="buckets">
      <span class="label-muted">Buckets (${state.buckets.length}) · Edit</span>
      <span class="num" style="font-size:13px; font-weight:500;">-${fmtShort(p.bucketsTotal)}</span>
    </button>
    <div class="list-row" style="background: var(--subtle);">
      <div>
        <div style="font-size:13px; font-weight:600;">TnG Daily Spend</div>
        <div class="label-muted num">${fmtRM(p.baselineDaily)}/day · ${fmtShort(p.weeklyAmount)}/wk</div>
      </div>
      <span class="num" style="font-size:16px; font-weight:600;">${fmtShort(p.dailyTotal)}</span>
    </div>
  `;
}

function bindBreakdownEditButtons(root, returnToPayday = false) {
  root.querySelectorAll('[data-edit-list]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const which = btn.dataset.editList;
      if (which === 'commitments') openCommitmentsSheet(returnToPayday);
      if (which === 'buckets') openBucketsSheet(returnToPayday);
    });
  });
}

function bindPaydayFormHandlers(prefix, onUpdate) {
  const balEl = document.getElementById(`${prefix}-balance`);
  const dateEl = document.getElementById(`${prefix}-payday-date`);
  const asbEl = document.getElementById(`${prefix}-asb`);
  const emgEl = document.getElementById(`${prefix}-emg`);
  const autoBtn = document.getElementById(`${prefix}-auto-btn`);

  balEl?.addEventListener('input', () => {
    setupDraft.balance = parseFloat(balEl.value) || 0;
    if (setupDraft.autoMode) {
      syncDraftWithAuto();
      if (asbEl) asbEl.value = setupDraft.asbAmount;
      if (emgEl) emgEl.value = setupDraft.emergencyAmount;
    }
    onUpdate();
  });
  asbEl?.addEventListener('input', () => {
    setupDraft.autoMode = false;
    setupDraft.asbAmount = Math.max(0, parseFloat(asbEl.value) || 0);
    onUpdate();
  });
  emgEl?.addEventListener('input', () => {
    setupDraft.autoMode = false;
    setupDraft.emergencyAmount = Math.max(0, parseFloat(emgEl.value) || 0);
    onUpdate();
  });
  autoBtn?.addEventListener('click', () => {
    setupDraft.autoMode = true;
    syncDraftWithAuto();
    if (asbEl) asbEl.value = setupDraft.asbAmount;
    if (emgEl) emgEl.value = setupDraft.emergencyAmount;
    onUpdate();
  });
  dateEl?.addEventListener('change', () => {
    if (dateEl.value && diffDays(setupDraft.startDate, dateEl.value) >= 1) {
      setupDraft.paydayDate = dateEl.value;
      syncDraftWithAuto();
      if (prefix === 'ob') renderOnboarding();
      else renderPaydaySheetContent();
    }
  });

  document.querySelectorAll(`[data-${prefix}-days]`).forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = Number(btn.dataset[`${prefix}Days`]);
      setupDraft.paydayDate = addDays(setupDraft.startDate, d);
      syncDraftWithAuto();
      if (prefix === 'ob') renderOnboarding();
      else renderPaydaySheetContent();
    });
  });
}

function commitNewCycle() {
  const plan = calculateSavingsFirstPlan({
    bankBalance: setupDraft.balance,
    startDate: setupDraft.startDate,
    paydayDate: setupDraft.paydayDate,
    commitments: state.commitments,
    buckets: state.buckets,
    asbAmount: setupDraft.asbAmount,
    emergencyAmount: setupDraft.emergencyAmount,
  });

  if (plan.shortfall) return;

  state.onboarded = true;
  state.cycle = {
    startDate: plan.startDate,
    paydayDate: plan.paydayDate,
    totalDays: plan.totalDays,
    startingBalance: plan.balance,
    vaultExtra: 0,
    baselineDaily: plan.baselineDaily,
    activeWeekIndex: 0,
    weeks: plan.weeks,
  };
  state.commitments = state.commitments.map((c) => ({ ...c, paid: false }));
  state.locks = {
    asbAmount: plan.asb,
    asbTransferred: false,
    emergencyAmount: plan.emergency,
  };
  state.transactions = [];

  persist();
  closeSheet();
  currentTab = 'today';
  render();
  showToast('Cycle Started', `Move ${fmtShort(plan.weeklyAmount)} to TnG · ${fmtRM(plan.baselineDaily)}/day`);
}

// ============================================================================
// TAB 1: TODAY
// ============================================================================
function renderToday(m) {
  const isOver = m.safeToday < 0;
  const hero = splitAmount(isOver ? 0 : m.safeToday);

  let deltaHtml = '';
  if (isOver) {
    deltaHtml = `<span class="text-warn num">${fmtRM(Math.abs(m.safeToday))} over · ${fmtShort(Math.round(m.futureDailyEstimate))}/d next</span>`;
  } else if (m.rolloverDelta >= 0.5) {
    deltaHtml = `<span class="text-safe num">+${fmtRM(m.rolloverDelta)} rollover</span>`;
  } else if (m.rolloverDelta <= -0.5) {
    deltaHtml = `<span class="label-muted num">${fmtRM(m.rolloverDelta)}/d adjusted</span>`;
  } else {
    deltaHtml = `<span class="label-faint num">${fmtRM(state.cycle.baselineDaily)}/day</span>`;
  }

  const maxRef = Math.max(
    state.cycle.baselineDaily * 1.4,
    ...m.weekDays.map((d) => d.spent),
    m.startingTodayAllowance,
    1
  );

  const barsHtml = m.weekDays
    .map((d) => {
      let h = 0;
      let color = 'var(--track)';
      let numVal = 0;

      if (d.isPast) {
        h = Math.max(12, Math.min(100, (d.spent / maxRef) * 100));
        color = d.spent > state.cycle.baselineDaily ? 'var(--warn)' : 'var(--ink)';
        numVal = Math.round(d.spent);
      } else if (d.isToday) {
        h = Math.max(14, Math.min(100, (d.spent / maxRef) * 100));
        color = isOver ? 'var(--warn)' : 'var(--safe)';
        numVal = Math.round(d.spent);
      } else {
        h = Math.max(14, Math.min(100, (m.futureDailyEstimate / maxRef) * 100));
        color = 'var(--track)';
        numVal = Math.round(m.futureDailyEstimate);
      }

      const opacity = d.isToday ? 1 : d.isPast ? 0.75 : 0.75;
      return `
        <div class="day-col">
          <div class="day-bar-wrap">
            <div class="day-bar" style="height:${h}%; background:${color}; opacity:${opacity};"></div>
          </div>
          <span class="day-letter ${d.isToday ? 'today' : ''}">${d.letter}</span>
          <span class="day-num num ${d.isToday ? 'today' : ''}">${numVal}</span>
        </div>
      `;
    })
    .join('');

  const allCats = getAllCategories();
  const recentTx = state.transactions.slice(0, 8);
  const txHtml =
    recentTx.length === 0
      ? `<div class="center label-faint" style="padding: 20px 0;">No spend logged yet</div>`
      : recentTx
          .map((tx) => {
            const cat = allCats.find((c) => c.id === tx.category) || { label: 'Spend', icon: 'utensils' };
            const isVault = tx.target === 'vault';
            const dateLabel = tx.date === m.today ? tx.time : formatShortDate(tx.date);
            return `
              <button type="button" class="ledger-row" data-tx-id="${tx.id}">
                <div class="ledger-left">
                  <div class="icon-circle">${icon(cat.icon, 15)}</div>
                  <div style="min-width:0;">
                    <div class="tx-title">${escapeHtml(tx.title)}</div>
                    <div class="tx-meta">
                      ${escapeHtml(dateLabel)}${tx.source === 'sync' ? ' · Sync' : ''}${isVault ? ' · Vault' : ''}
                    </div>
                  </div>
                </div>
                <span class="tx-amt num ${isVault ? 'label-muted' : ''}">-${fmtRM(tx.amount)}</span>
              </button>
            `;
          })
          .join('');

  const pctWeek = Math.max(0, Math.min(100, (m.weeklyRemaining / Math.max(1, m.weeklyAllowance)) * 100));

  els.viewToday.innerHTML = `
    <div class="row-between">
      <span class="label-muted">${m.cycleEnded ? 'Payday reached' : `TnG · ${m.daysToPayday}d to payday`}</span>
      <button type="button" class="pill-btn" id="btn-open-sync">Sync</button>
    </div>

    <div class="hero-block">
      <div class="label-muted">Safe today</div>
      <div class="hero-figure">
        <span class="hero-currency">RM</span>
        <span class="hero-whole num ${isOver ? 'text-warn' : ''}">${hero.whole}</span>
        <span class="hero-dec num">.${hero.dec}</span>
      </div>
      <div class="hero-sub">${deltaHtml}</div>
    </div>

    <div>
      <div class="row-between mb-2" style="font-size:12px;">
        <span class="label-muted">${escapeHtml(m.activeWeek.label)}</span>
        <span class="num" style="font-weight:600;">${fmtRM(m.weeklyRemaining)} <span class="label-faint" style="font-weight:400;">/ ${fmtShort(m.weeklyAllowance)}</span></span>
      </div>
      <div class="track">
        <div class="track-fill" style="width:${pctWeek}%; background:${m.weeklyRemaining < state.cycle.baselineDaily ? 'var(--warn)' : 'var(--safe)'};"></div>
      </div>
    </div>

    <div class="card card-pad">
      <div class="week-strip" style="grid-template-columns: repeat(${m.weekDays.length}, minmax(0, 1fr));">
        ${barsHtml}
      </div>
    </div>

    ${
      m.nextWeek
        ? `
      <button type="button" class="topup-banner ${m.topUpDue ? 'due' : ''}" id="btn-open-topup">
        <span style="font-weight:500;">${m.topUpDue ? 'Top-up due' : `Next top-up · ${formatShortDate(m.nextWeek.startDate)}`}</span>
        <span class="num text-safe" style="display:flex; align-items:center; gap:6px; font-weight:600;">
          +${fmtShort(m.nextWeek.scheduledAmount)}
          ${icon('arrow-right', 14)}
        </span>
      </button>`
        : m.cycleEnded
        ? `
      <button type="button" class="topup-banner due" id="btn-new-payday-banner">
        <span style="font-weight:600;">Payday is here</span>
        <span class="text-safe" style="display:flex; align-items:center; gap:6px; font-weight:600;">
          Start new cycle ${icon('arrow-right', 14)}
        </span>
      </button>`
        : ''
    }

    <div>
      <div class="label-muted mb-2">Recent</div>
      <div>${txHtml}</div>
    </div>
  `;

  document.getElementById('btn-open-sync')?.addEventListener('click', openSyncSheet);
  document.getElementById('btn-open-topup')?.addEventListener('click', openTopUpSheet);
  document.getElementById('btn-new-payday-banner')?.addEventListener('click', openPaydaySheet);

  els.viewToday.querySelectorAll('[data-tx-id]').forEach((row) => {
    row.addEventListener('click', () => openTxDetailSheet(row.dataset.txId));
  });
}

// ============================================================================
// TAB 2: VAULT
// ============================================================================
function renderVault(m) {
  const bal = splitAmount(m.expectedCimb);
  const total = Math.max(1, m.expectedCimb, m.unpaidBills + m.lockedInBank + m.reservedTopUps + m.bucketsRemaining);
  const pBills = (m.unpaidBills / total) * 100;
  const pLock = (m.lockedInBank / total) * 100;
  const pTop = (m.reservedTopUps / total) * 100;
  const pBuck = (m.bucketsRemaining / total) * 100;

  const unpaidCount = state.commitments.filter((b) => !b.paid).length;
  const billsHtml =
    state.commitments.length === 0
      ? `<div class="list-row"><span class="label-faint">No commitments</span></div>`
      : state.commitments
          .map(
            (b) => `
          <button type="button" class="list-row" data-bill-id="${b.id}">
            <div style="display:flex; align-items:center; gap:10px; min-width:0;">
              <span class="check-circle ${b.paid ? 'checked' : ''}">
                ${b.paid ? icon('check', 12) : ''}
              </span>
              <span class="${b.paid ? 'line-through' : ''}" style="font-size:14px; font-weight:${b.paid ? '400' : '500'}; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(b.name)}</span>
            </div>
            <span class="num ${b.paid ? 'line-through' : ''}" style="font-size:14px; font-weight:${b.paid ? '400' : '600'};">${fmtShort(b.amount)}</span>
          </button>
        `
          )
          .join('');

  const bucketsHtml =
    m.bucketStats.length === 0
      ? `<div class="list-row"><span class="label-faint">No buckets</span></div>`
      : m.bucketStats
          .map((b) => {
            const pct = Math.max(0, Math.min(100, (b.remaining / Math.max(1, b.budget)) * 100));
            const low = pct < 25;
            return `
            <button type="button" class="list-row" style="flex-direction:column; align-items:stretch; gap:8px;" data-bucket-log="${b.id}">
              <div class="row-between">
                <div style="display:flex; align-items:center; gap:10px;">
                  <span class="label-muted">${icon(b.icon || 'bag', 15)}</span>
                  <span style="font-size:14px; font-weight:500;">${escapeHtml(b.name)}</span>
                </div>
                <span class="num ${low ? 'text-warn' : ''}" style="font-size:14px; font-weight:600;">${fmtShort(b.remaining)}</span>
              </div>
              <div class="track track-sm">
                <div class="track-fill" style="width:${pct}%; background:${low ? 'var(--warn)' : 'var(--ink)'}; opacity:${low ? 1 : 0.75};"></div>
              </div>
            </button>
          `;
          })
          .join('');

  els.viewVault.innerHTML = `
    <div class="row-between">
      <span class="label-muted">CIMB Vault</span>
      <button type="button" class="pill-btn" id="btn-adjust-vault">Adjust</button>
    </div>

    <div>
      <div class="hero-figure">
        <span class="hero-currency">RM</span>
        <span class="hero-whole hero-whole-md num">${bal.whole}</span>
        <span class="hero-dec num" style="font-size:20px;">.${bal.dec}</span>
      </div>

      <div class="mt-2 ${m.bufferAmount < 0 ? 'text-warn' : 'text-safe'} num" style="display:inline-flex; align-items:center; gap:6px; font-size:13px; font-weight:500;">
        ${icon('lock', 13)}
        <span>Min Balance ${fmtShort(m.minBalance)}${m.bufferAmount < 0 ? ` · Short ${fmtShort(Math.abs(m.bufferAmount))}` : ''}</span>
      </div>

      <div class="stacked-bar mt-4">
        ${m.unpaidBills > 0 ? `<div class="stacked-seg" style="width:${pBills}%; background:var(--warn);"></div>` : ''}
        <div class="stacked-seg" style="width:${pLock}%; background:var(--ink);"></div>
        <div class="stacked-seg" style="width:${pTop}%; background:var(--safe);"></div>
        <div class="stacked-seg" style="width:${pBuck}%; background:var(--faint);"></div>
      </div>

      <div class="legend-row num">
        ${m.unpaidBills > 0 ? `<span class="text-warn">Bills <strong class="text-warn">${fmtShort(m.unpaidBills)}</strong></span>` : ''}
        <span>Locks <strong>${fmtShort(m.lockedInBank)}</strong></span>
        <span>Top-ups <strong>${fmtShort(m.reservedTopUps)}</strong></span>
        <span>Buckets <strong>${fmtShort(m.bucketsRemaining)}</strong></span>
      </div>
    </div>

    <div>
      <div class="sec-head">
        <span class="label-muted">Commitments ${unpaidCount === 0 ? '· Paid' : `· ${unpaidCount} left`}</span>
        <button type="button" class="sec-action" id="btn-edit-bills">Edit</button>
      </div>
      <div class="list-card">${billsHtml}</div>
    </div>

    <div>
      <div class="sec-head">
        <span class="label-muted">Savings Locks</span>
        <button type="button" class="sec-action" id="btn-edit-savings">Edit</button>
      </div>
      <div class="list-card">
        <div class="list-row">
          <div>
            <div style="font-size:14px; font-weight:500;">ASB</div>
            <div class="num ${state.locks.asbTransferred ? 'text-safe' : 'label-faint'}" style="font-size:12px;">
              ${state.locks.asbTransferred ? 'Transferred' : fmtShort(state.locks.asbAmount)}
            </div>
          </div>
          <button type="button" id="btn-toggle-asb" class="ios-switch ${state.locks.asbTransferred ? 'on' : ''}" aria-label="ASB Transferred"></button>
        </div>
        <div class="list-row">
          <span style="font-size:14px; font-weight:500;">Emergency</span>
          <span class="num ${m.bufferAmount < 0 ? 'text-warn' : ''}" style="font-size:14px; font-weight:600;">${m.bufferAmount < 0 ? `Short ${fmtShort(Math.abs(m.bufferAmount))}` : fmtShort(m.bufferAmount)}</span>
        </div>
      </div>
    </div>

    <div>
      <div class="sec-head">
        <span class="label-muted">Buckets</span>
        <button type="button" class="sec-action" id="btn-edit-buckets">Edit</button>
      </div>
      <div class="list-card">${bucketsHtml}</div>
    </div>
  `;

  els.viewVault.querySelectorAll('[data-bill-id]').forEach((btn) => {
    btn.addEventListener('click', () => toggleBill(btn.dataset.billId));
  });
  els.viewVault.querySelectorAll('[data-bucket-log]').forEach((btn) => {
    btn.addEventListener('click', () => openLogSheet(btn.dataset.bucketLog));
  });
  document.getElementById('btn-toggle-asb')?.addEventListener('click', toggleASB);
  document.getElementById('btn-adjust-vault')?.addEventListener('click', () => openAdjustVaultSheet('sync'));
  document.getElementById('btn-edit-savings')?.addEventListener('click', openSavingsSheet);
  document.getElementById('btn-edit-bills')?.addEventListener('click', () => openCommitmentsSheet(false));
  document.getElementById('btn-edit-buckets')?.addEventListener('click', () => openBucketsSheet(false));
}

// ============================================================================
// TAB 3: CYCLE
// ============================================================================
function renderCycle(m) {
  const c = state.cycle;
  const pct = Math.min(100, (m.currentDay / Math.max(1, c.totalDays)) * 100);
  const weeklyStd = c.weeks[0]?.scheduledAmount || Math.round(c.baselineDaily * 7);

  const weeksHtml = c.weeks
    .map(
      (w) => `
      <div class="list-row">
        <div style="display:flex; align-items:center; gap:10px;">
          <span class="check-circle ${w.funded ? 'checked' : ''}">
            ${w.funded ? icon('check', 12) : ''}
          </span>
          <div>
            <div class="${w.funded && w.index < m.activeIdx ? 'line-through' : ''}" style="font-size:13px; font-weight:500;">
              ${escapeHtml(w.label)} · ${formatShortDate(w.startDate)}
            </div>
            ${w.carriedOver > 0 ? `<div class="text-safe num" style="font-size:12px;">+${fmtShort(w.carriedOver)} carried</div>` : ''}
          </div>
        </div>
        <span class="num ${w.funded && w.index < m.activeIdx ? 'label-faint' : ''}" style="font-size:13px; font-weight:600;">${fmtShort(w.scheduledAmount)}</span>
      </div>
    `
    )
    .join('');

  els.viewCycle.innerHTML = `
    <div class="row-between" style="align-items:flex-start;">
      <div>
        <div class="label-muted">Payday Cycle</div>
        <div style="font-size:22px; font-weight:600; letter-spacing:-0.02em; margin-top:2px;">
          ${formatShortDate(c.startDate)} – ${formatShortDate(c.paydayDate)}
        </div>
      </div>
      <button type="button" class="pill-btn-dark" id="btn-open-payday">New Payday</button>
    </div>

    <div>
      <div class="row-between mb-2 label-muted num">
        <span>Day ${m.currentDay} / ${c.totalDays}</span>
        <span>${m.daysToPayday}d left</span>
      </div>
      <div class="track">
        <div class="track-fill" style="width:${pct}%; background:var(--ink);"></div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card card-pad">
        <div class="label-muted">Weekly</div>
        <div class="num mt-1" style="font-size:19px; font-weight:600;">${fmtShort(weeklyStd)}</div>
      </div>
      <div class="card card-pad">
        <div class="label-muted">Daily</div>
        <div class="num mt-1" style="font-size:19px; font-weight:600;">${fmtRM(c.baselineDaily)}</div>
      </div>
    </div>

    <div>
      <div class="label-muted mb-2">Top-Ups</div>
      <div class="list-card">${weeksHtml}</div>
    </div>

    <div class="row-between" style="padding-top: 4px;">
      <button type="button" class="pill-btn" id="btn-export-backup">Export Backup</button>
      <button type="button" class="pill-btn" id="btn-import-backup">Import Backup</button>
    </div>
  `;

  document.getElementById('btn-open-payday')?.addEventListener('click', openPaydaySheet);
  document.getElementById('btn-export-backup')?.addEventListener('click', () => {
    exportStateJSON(state);
    showToast('Backup Exported', 'Saved JSON file');
  });
  document.getElementById('btn-import-backup')?.addEventListener('click', () => {
    els.importInput.click();
  });
}

// ============================================================================
// ACTIONS
// ============================================================================
function toggleBill(id) {
  const bill = state.commitments.find((b) => b.id === id);
  if (!bill) return;
  bill.paid = !bill.paid;
  persist();
  render();
  showToast(bill.paid ? `${bill.name} Paid` : `${bill.name} Unpaid`, bill.paid ? `Min Balance -${fmtShort(bill.amount)}` : `Min Balance +${fmtShort(bill.amount)}`);
}

function toggleASB() {
  state.locks.asbTransferred = !state.locks.asbTransferred;
  persist();
  render();
  showToast(
    state.locks.asbTransferred ? 'ASB Transferred' : 'ASB Locked',
    state.locks.asbTransferred ? `Min Balance -${fmtShort(state.locks.asbAmount)}` : `Min Balance +${fmtShort(state.locks.asbAmount)}`
  );
}

// ============================================================================
// SHEET INFRASTRUCTURE
// ============================================================================
function openSheet(name, html) {
  activeSheet = name;
  els.sheetPanel.innerHTML = `<div class="sheet-handle"></div>${html}`;
  els.sheetBackdrop.classList.add('open');
  els.sheetBackdrop.setAttribute('aria-hidden', 'false');
}

function closeSheet() {
  activeSheet = null;
  els.sheetBackdrop.classList.remove('open');
  els.sheetBackdrop.setAttribute('aria-hidden', 'true');
}

// ============================================================================
// SHEET: QUICK LOG
// ============================================================================
function openLogSheet(preselectCategory = 'food') {
  logDraft = { raw: '', category: preselectCategory, note: '' };
  renderLogSheet();
}

function renderLogSheet() {
  const allCats = getAllCategories();
  if (!allCats.some((c) => c.id === logDraft.category)) {
    logDraft.category = 'food';
  }
  const amt = parseFloat(logDraft.raw) || 0;
  const displayAmt =
    logDraft.raw === ''
      ? '0.00'
      : logDraft.raw.endsWith('.')
      ? `${logDraft.raw}0`
      : amt.toFixed(2);

  const cat = allCats.find((c) => c.id === logDraft.category) || allCats[0];
  const m = computeMetrics(state);
  let impactHtml = '';

  if (m) {
    if (cat.target === 'wallet') {
      const nextSafe = m.safeToday - amt;
      impactHtml = `TnG · Safe today <strong class="${nextSafe < 0 ? 'text-warn' : 'text-safe'}">${fmtRM(Math.max(0, nextSafe))}</strong>`;
    } else {
      const bStat = m.bucketStats.find((b) => b.id === cat.id);
      const rem = Math.max(0, (bStat ? bStat.remaining : 0) - amt);
      impactHtml = `Vault · ${escapeHtml(cat.label)} <strong>${fmtShort(rem)} left</strong>`;
    }
  }

  const pillsHtml = allCats
    .map(
      (c) => `
      <button type="button" class="cat-pill ${c.id === logDraft.category ? 'active' : ''}" data-log-cat="${c.id}">
        ${icon(c.icon, 14)}
        <span>${escapeHtml(c.label)}</span>
      </button>
    `
    )
    .join('');

  const html = `
    <div class="row-between">
      <span class="label-muted">Log Spend</span>
      <button type="button" class="label-muted" id="sheet-close-btn">Close</button>
    </div>

    <div class="center" style="padding: 12px 0 6px;">
      <div style="display:inline-flex; align-items:baseline; gap:6px;">
        <span class="label-faint" style="font-size:16px;">RM</span>
        <span class="num" style="font-size:40px; font-weight:600; letter-spacing:-0.03em;">${displayAmt}</span>
      </div>
      <input id="log-note" class="note-line" type="text" placeholder="Note" value="${escapeHtml(logDraft.note)}" />
    </div>

    <div class="pills-wrap mt-3">${pillsHtml}</div>
    <div class="center label-muted num mt-3">${impactHtml}</div>

    <div class="keypad mt-4">
      ${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back']
        .map(
          (k) => `
        <button type="button" class="key-btn num" data-key="${k}" aria-label="${k === 'back' ? 'Backspace' : k}">
          ${k === 'back' ? icon('back', 18) : k}
        </button>
      `
        )
        .join('')}
    </div>

    <button type="button" id="btn-save-log" class="btn-primary mt-4" ${amt <= 0 ? 'disabled' : ''}>Save</button>
  `;

  if (activeSheet === 'log') {
    els.sheetPanel.innerHTML = `<div class="sheet-handle"></div>${html}`;
  } else {
    openSheet('log', html);
  }

  document.getElementById('sheet-close-btn')?.addEventListener('click', closeSheet);
  const noteInput = document.getElementById('log-note');
  noteInput?.addEventListener('input', () => {
    logDraft.note = noteInput.value;
  });

  els.sheetPanel.querySelectorAll('[data-log-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      logDraft.category = btn.dataset.logCat;
      renderLogSheet();
    });
  });

  els.sheetPanel.querySelectorAll('[data-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.key;
      if (k === 'back') {
        logDraft.raw = logDraft.raw.slice(0, -1);
      } else if (k === '.') {
        if (!logDraft.raw.includes('.')) {
          logDraft.raw = logDraft.raw === '' ? '0.' : `${logDraft.raw}.`;
        }
      } else {
        if (logDraft.raw.includes('.') && logDraft.raw.split('.')[1].length >= 2) return;
        if (logDraft.raw.length >= 7) return;
        logDraft.raw += k;
      }
      renderLogSheet();
    });
  });

  document.getElementById('btn-save-log')?.addEventListener('click', () => {
    const amount = parseFloat(logDraft.raw);
    if (!amount || amount <= 0) return;
    const chosen = getAllCategories().find((c) => c.id === logDraft.category);
    if (!chosen) return;

    state.transactions.unshift({
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: logDraft.note.trim() || chosen.label,
      category: chosen.id,
      target: chosen.target,
      amount: +amount.toFixed(2),
      date: toLocalISO(),
      time: formatTimeNow(),
      weekIndex: chosen.target === 'wallet' ? state.cycle.activeWeekIndex : null,
      source: 'manual',
    });

    persist();
    closeSheet();
    render();
    showToast('Logged', `${fmtRM(amount)} · ${chosen.label}`);
  });
}

// ============================================================================
// SHEET: SYNC TNG BALANCE
// ============================================================================
function openSyncSheet() {
  const m = computeMetrics(state);
  if (!m) return;

  const html = `
    <div class="row-between mb-4">
      <span style="font-size:15px; font-weight:600;">Sync TnG</span>
      <button type="button" class="label-muted" id="sheet-close-btn">Close</button>
    </div>

    <div class="row-between mb-3" style="font-size:13px;">
      <span class="label-muted">Expected</span>
      <span class="num" style="font-weight:600;">${fmtRM(m.weeklyRemaining)}</span>
    </div>

    <div class="input-box">
      <span class="label-faint" style="font-size:15px;">RM</span>
      <input id="sync-actual" type="number" inputmode="decimal" step="0.10" placeholder="${Math.max(0, m.weeklyRemaining).toFixed(2)}" class="num" />
    </div>

    <div id="sync-diff" class="row-between mt-3 label-muted" style="min-height:18px;"></div>

    <button type="button" id="btn-apply-sync" class="btn-primary mt-5">Update</button>
  `;

  openSheet('sync', html);
  document.getElementById('sheet-close-btn')?.addEventListener('click', closeSheet);

  const input = document.getElementById('sync-actual');
  const diffBox = document.getElementById('sync-diff');
  setTimeout(() => input?.focus(), 60);

  const updateDiff = () => {
    const val = parseFloat(input.value);
    if (Number.isNaN(val)) {
      diffBox.innerHTML = '';
      return;
    }
    const diff = +(m.weeklyRemaining - val).toFixed(2);
    if (Math.abs(diff) < 0.01) {
      diffBox.innerHTML = `<span>Difference</span><strong class="text-safe">RM 0.00</strong>`;
    } else if (diff > 0) {
      diffBox.innerHTML = `<span>Logged spend</span><strong class="text-warn num">-${fmtRM(diff)}</strong>`;
    } else {
      diffBox.innerHTML = `<span>Added back</span><strong class="text-safe num">+${fmtRM(Math.abs(diff))}</strong>`;
    }
  };

  input?.addEventListener('input', updateDiff);

  document.getElementById('btn-apply-sync')?.addEventListener('click', () => {
    const actual = parseFloat(input.value);
    if (Number.isNaN(actual)) return;
    const diff = +(m.weeklyRemaining - actual).toFixed(2);

    if (Math.abs(diff) >= 0.01) {
      if (diff > 0) {
        state.transactions.unshift({
          id: `tx_${Date.now()}`,
          title: 'TnG Sync',
          category: 'food',
          target: 'wallet',
          amount: diff,
          date: toLocalISO(),
          time: formatTimeNow(),
          weekIndex: state.cycle.activeWeekIndex,
          source: 'sync',
        });
      } else {
        // Extra money / refund in wallet increases active week budget
        const activeWeek = state.cycle.weeks[state.cycle.activeWeekIndex];
        activeWeek.budget = +(activeWeek.budget + Math.abs(diff)).toFixed(2);
      }
      persist();
    }

    closeSheet();
    render();
    showToast('TnG Synced', fmtRM(actual));
  });
}

// ============================================================================
// SHEET: STACKING TOP-UP (RM 280 + LEFTOVER)
// ============================================================================
function openTopUpSheet() {
  const m = computeMetrics(state);
  if (!m || !m.nextWeek) return;

  const leftover = Math.max(0, m.weeklyRemaining);
  const newTotal = +(m.nextWeek.scheduledAmount + leftover).toFixed(2);
  const afterCimb = +(m.expectedCimb - m.nextWeek.scheduledAmount).toFixed(2);

  const html = `
    <div class="row-between mb-4">
      <span style="font-size:15px; font-weight:600;">Top-Up · ${escapeHtml(m.nextWeek.label)}</span>
      <button type="button" class="label-muted" id="sheet-close-btn">Close</button>
    </div>

    <div class="list-card">
      <div class="list-row">
        <span class="label-muted">CIMB → TnG</span>
        <span class="num" style="font-size:14px; font-weight:600;">${fmtRM(m.nextWeek.scheduledAmount)}</span>
      </div>
      <div class="list-row">
        <span class="label-muted">Leftover kept</span>
        <span class="num text-safe" style="font-size:14px; font-weight:600;">+${fmtRM(leftover)}</span>
      </div>
      <div class="list-row" style="background: var(--subtle);">
        <span style="font-size:13px; font-weight:600;">New week total</span>
        <span class="num" style="font-size:15px; font-weight:600;">${fmtRM(newTotal)}</span>
      </div>
    </div>

    <div class="row-between mt-3 label-muted" style="padding: 0 2px;">
      <span>CIMB after transfer</span>
      <span class="num" style="font-weight:500;">${fmtRM(afterCimb)}</span>
    </div>

    <button type="button" id="btn-confirm-topup" class="btn-primary mt-5">
      Confirm ${fmtShort(m.nextWeek.scheduledAmount)}
    </button>
  `;

  openSheet('topup', html);
  document.getElementById('sheet-close-btn')?.addEventListener('click', closeSheet);
  document.getElementById('btn-confirm-topup')?.addEventListener('click', () => {
    const next = state.cycle.weeks[state.cycle.activeWeekIndex + 1];
    if (!next) return;
    next.funded = true;
    next.carriedOver = leftover;
    next.budget = newTotal;
    state.cycle.activeWeekIndex += 1;

    persist();
    closeSheet();
    currentTab = 'today';
    render();
    showToast('Top-Up Done', `New week: ${fmtRM(newTotal)}`);
  });
}

// ============================================================================
// SHEET: NEW PAYDAY (SAVINGS-FIRST)
// ============================================================================
function openPaydaySheet() {
  setupDraft = {
    balance: state.cycle?.startingBalance || 2400,
    startDate: toLocalISO(),
    paydayDate: addDays(toLocalISO(), state.cycle?.totalDays || 34),
    autoMode: true,
    asbAmount: state.locks?.asbAmount ?? 750,
    emergencyAmount: state.locks?.emergencyAmount ?? 112,
  };
  syncDraftWithAuto();
  renderPaydaySheetContent();
}

function renderPaydaySheetContent() {
  syncDraftWithAuto();
  const plan = calculateSavingsFirstPlan({
    bankBalance: setupDraft.balance,
    startDate: setupDraft.startDate,
    paydayDate: setupDraft.paydayDate,
    commitments: state.commitments,
    buckets: state.buckets,
    asbAmount: setupDraft.asbAmount,
    emergencyAmount: setupDraft.emergencyAmount,
  });

  const activeDays = diffDays(setupDraft.startDate, setupDraft.paydayDate);
  const asbPct = setupDraft.balance > 0 ? Math.round((setupDraft.asbAmount / setupDraft.balance) * 100) : 0;

  const html = `
    <div class="row-between mb-4">
      <span style="font-size:15px; font-weight:600;">New Payday</span>
      <button type="button" class="label-muted" id="sheet-close-btn">Close</button>
    </div>

    <div>
      <div class="row-between mb-2">
        <span class="label-muted">Bank Balance</span>
        <span class="label-faint">Salary + leftover</span>
      </div>
      <div class="input-box">
        <span class="label-faint" style="font-size:15px;">RM</span>
        <input id="pd-balance" type="number" inputmode="decimal" step="50" value="${setupDraft.balance}" class="num" />
      </div>
    </div>

    <div class="mt-4">
      <div class="row-between mb-2">
        <span class="label-muted">Next Payday</span>
        <div class="seg-pills">
          ${[28, 30, 34].map((d) => `
            <button type="button" class="seg-pill ${activeDays === d ? 'active' : ''}" data-pd-days="${d}">${d}d</button>
          `).join('')}
        </div>
      </div>
      <div class="input-box input-sm">
        <input id="pd-payday-date" type="date" value="${setupDraft.paydayDate}" min="${addDays(setupDraft.startDate, 1)}" />
      </div>
    </div>

    <div class="mt-4">
      <div class="row-between mb-2">
        <span class="label-muted">Savings <span id="pd-asb-pct" class="label-faint">${asbPct > 0 ? `· ${asbPct}% ASB` : ''}</span></span>
        <button type="button" id="pd-auto-btn" class="seg-pill ${setupDraft.autoMode ? 'active' : ''}" style="border:1px solid var(--border);">Auto</button>
      </div>
      <div class="grid-2">
        <div class="card" style="padding: 10px 14px;">
          <label class="label-muted" for="pd-asb">ASB</label>
          <div style="display:flex; align-items:baseline; gap:4px; margin-top:4px;">
            <span class="label-faint">RM</span>
            <input id="pd-asb" type="number" inputmode="decimal" step="50" value="${setupDraft.asbAmount}" class="num" style="width:100%; border:none; outline:none; background:transparent; font-size:17px; font-weight:600;" />
          </div>
        </div>
        <div class="card" style="padding: 10px 14px;">
          <label class="label-muted" for="pd-emg">Emergency</label>
          <div style="display:flex; align-items:baseline; gap:4px; margin-top:4px;">
            <span class="label-faint">RM</span>
            <input id="pd-emg" type="number" inputmode="decimal" step="10" value="${setupDraft.emergencyAmount}" class="num" style="width:100%; border:none; outline:none; background:transparent; font-size:17px; font-weight:600;" />
          </div>
        </div>
      </div>
    </div>

    <div class="list-card mt-4" id="pd-summary">
      ${renderPlanBreakdownRows(plan)}
    </div>

    <button type="button" id="pd-start-btn" class="btn-primary mt-5" ${plan.shortfall ? 'disabled' : ''}>
      Start Cycle
    </button>
  `;

  if (activeSheet === 'payday') {
    els.sheetPanel.innerHTML = `<div class="sheet-handle"></div>${html}`;
  } else {
    openSheet('payday', html);
  }

  document.getElementById('sheet-close-btn')?.addEventListener('click', closeSheet);
  bindPaydayFormHandlers('pd', () => {
    const p = calculateSavingsFirstPlan({
      bankBalance: setupDraft.balance,
      startDate: setupDraft.startDate,
      paydayDate: setupDraft.paydayDate,
      commitments: state.commitments,
      buckets: state.buckets,
      asbAmount: setupDraft.asbAmount,
      emergencyAmount: setupDraft.emergencyAmount,
    });
    const sum = document.getElementById('pd-summary');
    const btn = document.getElementById('pd-start-btn');
    const pctEl = document.getElementById('pd-asb-pct');
    const autoBtn = document.getElementById('pd-auto-btn');
    const pctVal = setupDraft.balance > 0 ? Math.round((setupDraft.asbAmount / setupDraft.balance) * 100) : 0;
    if (pctEl) pctEl.textContent = pctVal > 0 ? `· ${pctVal}% ASB` : '';
    if (autoBtn) autoBtn.classList.toggle('active', setupDraft.autoMode);
    if (sum) {
      sum.innerHTML = renderPlanBreakdownRows(p);
      bindBreakdownEditButtons(sum, true);
    }
    if (btn) btn.disabled = p.shortfall;
  });

  bindBreakdownEditButtons(els.sheetPanel, true);
  document.getElementById('pd-start-btn')?.addEventListener('click', commitNewCycle);
}

// ============================================================================
// SHEET: EDIT SAVINGS (MID-CYCLE)
// ============================================================================
function openSavingsSheet() {
  const m = computeMetrics(state);
  if (!m) return;

  const html = `
    <div class="row-between mb-4">
      <span style="font-size:15px; font-weight:600;">Edit ASB Target</span>
      <button type="button" class="label-muted" id="sheet-close-btn">Close</button>
    </div>

    <div class="input-box">
      <span class="label-faint" style="font-size:15px;">RM</span>
      <input id="ed-asb" type="number" inputmode="decimal" step="50" value="${state.locks.asbAmount}" class="num" />
    </div>

    <div id="ed-asb-preview" class="row-between mt-3 label-muted num">
      <span>Emergency left in CIMB</span>
      <strong class="${m.bufferAmount < 0 ? 'text-warn' : ''}">${m.bufferAmount < 0 ? `Short ${fmtShort(Math.abs(m.bufferAmount))}` : fmtShort(m.bufferAmount)}</strong>
    </div>

    <button type="button" id="btn-save-locks" class="btn-primary mt-5">Save</button>
  `;

  openSheet('savings', html);
  document.getElementById('sheet-close-btn')?.addEventListener('click', closeSheet);

  const inp = document.getElementById('ed-asb');
  const prev = document.getElementById('ed-asb-preview');
  inp?.addEventListener('input', () => {
    const nextAsb = Math.max(0, parseFloat(inp.value) || 0);
    const delta = state.locks.asbTransferred ? 0 : nextAsb - state.locks.asbAmount;
    const nextBuf = +(m.bufferAmount - delta).toFixed(2);
    prev.innerHTML = `
      <span>Emergency left in CIMB</span>
      <strong class="${nextBuf < 0 ? 'text-warn' : 'text-safe'}">${nextBuf < 0 ? `Short ${fmtShort(Math.abs(nextBuf))}` : fmtShort(nextBuf)}</strong>
    `;
  });

  document.getElementById('btn-save-locks')?.addEventListener('click', () => {
    const nextAsb = Math.max(0, parseFloat(inp.value) || 0);
    state.locks.asbAmount = nextAsb;
    persist();
    closeSheet();
    render();
    showToast('ASB Updated', fmtShort(nextAsb));
  });
}

// ============================================================================
// SHEET: ADJUST CIMB / ADD EXTRA CASH
// ============================================================================
function openAdjustVaultSheet(mode = 'sync', dest = 'emergency') {
  const m = computeMetrics(state);
  if (!m) return;

  const isSync = mode === 'sync';
  const html = `
    <div class="row-between mb-4">
      <div class="seg-pills">
        <button type="button" class="seg-pill ${isSync ? 'active' : ''}" id="adj-tab-sync">Sync CIMB</button>
        <button type="button" class="seg-pill ${!isSync ? 'active' : ''}" id="adj-tab-add">Add Cash</button>
      </div>
      <button type="button" class="label-muted" id="sheet-close-btn">Close</button>
    </div>

    ${
      isSync
        ? `
      <div class="row-between mb-3" style="font-size:13px;">
        <span class="label-muted">Expected CIMB</span>
        <span class="num" style="font-weight:600;">${fmtRM(m.expectedCimb)}</span>
      </div>
      <div class="input-box">
        <span class="label-faint" style="font-size:15px;">RM</span>
        <input id="adj-cimb-actual" type="number" inputmode="decimal" step="1" placeholder="${m.expectedCimb.toFixed(2)}" class="num" />
      </div>
      <div id="adj-cimb-diff" class="row-between mt-3 label-muted" style="min-height:18px;"></div>
      <button type="button" id="btn-apply-cimb" class="btn-primary mt-5">Update Balance</button>
    `
        : `
      <div class="label-muted mb-2">Extra money in</div>
      <div class="input-box">
        <span class="label-faint" style="font-size:15px;">RM</span>
        <input id="adj-add-amt" type="number" inputmode="decimal" step="10" placeholder="0.00" class="num" />
      </div>
      <div class="mt-4">
        <div class="label-muted mb-2">Put into</div>
        <div class="pills-wrap" style="justify-content:flex-start;">
          ${[
            { id: 'emergency', label: 'Emergency' },
            { id: 'asb', label: 'ASB' },
            { id: 'wallet', label: 'TnG Week' },
          ]
            .map(
              (d) => `
            <button type="button" class="cat-pill ${dest === d.id ? 'active' : ''}" data-add-dest="${d.id}">${d.label}</button>
          `
            )
            .join('')}
        </div>
      </div>
      <button type="button" id="btn-apply-add" class="btn-primary mt-5">Add Money</button>
    `
    }
  `;

  if (activeSheet === 'adjust-vault') {
    els.sheetPanel.innerHTML = `<div class="sheet-handle"></div>${html}`;
  } else {
    openSheet('adjust-vault', html);
  }

  document.getElementById('sheet-close-btn')?.addEventListener('click', closeSheet);
  document.getElementById('adj-tab-sync')?.addEventListener('click', () => openAdjustVaultSheet('sync', dest));
  document.getElementById('adj-tab-add')?.addEventListener('click', () => openAdjustVaultSheet('add', dest));

  if (isSync) {
    const inp = document.getElementById('adj-cimb-actual');
    const diffBox = document.getElementById('adj-cimb-diff');
    setTimeout(() => inp?.focus(), 50);

    inp?.addEventListener('input', () => {
      const actual = parseFloat(inp.value);
      if (Number.isNaN(actual)) {
        diffBox.innerHTML = '';
        return;
      }
      const diff = +(actual - m.expectedCimb).toFixed(2);
      const nextBuf = +(m.bufferAmount + diff).toFixed(2);
      if (Math.abs(diff) < 0.01) {
        diffBox.innerHTML = `<span>Difference</span><strong class="text-safe">RM 0.00</strong>`;
      } else if (diff > 0) {
        diffBox.innerHTML = `<span>Emergency +${fmtRM(diff)}</span><strong class="text-safe num">${fmtRM(nextBuf)}</strong>`;
      } else {
        diffBox.innerHTML = `<span>Emergency ${fmtRM(diff)}</span><strong class="text-warn num">${nextBuf < 0 ? `Short ${fmtRM(Math.abs(nextBuf))}` : fmtRM(nextBuf)}</strong>`;
      }
    });

    document.getElementById('btn-apply-cimb')?.addEventListener('click', () => {
      const actual = parseFloat(inp.value);
      if (Number.isNaN(actual)) return;
      const diff = +(actual - m.expectedCimb).toFixed(2);
      state.cycle.vaultExtra = +((state.cycle.vaultExtra || 0) + diff).toFixed(2);
      persist();
      closeSheet();
      render();
      showToast('CIMB Synced', fmtRM(actual));
    });
  } else {
    const inp = document.getElementById('adj-add-amt');
    setTimeout(() => inp?.focus(), 50);

    els.sheetPanel.querySelectorAll('[data-add-dest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const curVal = inp?.value || '';
        openAdjustVaultSheet('add', btn.dataset.addDest);
        const newInp = document.getElementById('adj-add-amt');
        if (newInp && curVal) newInp.value = curVal;
      });
    });

    document.getElementById('btn-apply-add')?.addEventListener('click', () => {
      const amt = parseFloat(inp.value);
      if (!amt || amt <= 0) return;
      if (dest === 'emergency') {
        state.cycle.vaultExtra = +((state.cycle.vaultExtra || 0) + amt).toFixed(2);
      } else if (dest === 'asb') {
        state.cycle.vaultExtra = +((state.cycle.vaultExtra || 0) + amt).toFixed(2);
        state.locks.asbAmount = +(state.locks.asbAmount + amt).toFixed(2);
      } else if (dest === 'wallet') {
        const w = state.cycle.weeks[state.cycle.activeWeekIndex];
        if (w) w.budget = +(w.budget + amt).toFixed(2);
      }
      persist();
      closeSheet();
      render();
      showToast('Added', `+${fmtShort(amt)}`);
    });
  }
}

// ============================================================================
// SHEET: MANAGE COMMITMENTS
// ============================================================================
function openCommitmentsSheet(returnToPayday = false) {
  const rows = state.commitments
    .map(
      (c, i) => `
      <div class="list-row" style="gap: 8px;">
        <input type="text" class="input-text" value="${escapeHtml(c.name)}" data-bill-name="${i}" style="flex:1;" />
        <input type="number" inputmode="decimal" class="input-text num" value="${c.amount}" data-bill-amt="${i}" style="width:92px;" />
        <button type="button" class="label-faint" data-bill-del="${i}" aria-label="Remove" style="padding:6px;">
          ${icon('trash', 16)}
        </button>
      </div>
    `
    )
    .join('');

  const html = `
    <div class="row-between mb-4">
      <span style="font-size:15px; font-weight:600;">Commitments</span>
      <button type="button" class="label-muted" id="sheet-close-btn">Done</button>
    </div>

    <div class="list-card">${rows || '<div class="list-row"><span class="label-faint">None yet</span></div>'}</div>

    <div class="mt-4" style="display:flex; gap:8px;">
      <input type="text" id="new-bill-name" class="input-text" placeholder="Name (e.g. PTPTN)" style="flex:1;" />
      <input type="number" inputmode="decimal" id="new-bill-amt" class="input-text num" placeholder="RM" style="width:88px;" />
      <button type="button" id="btn-add-bill" class="pill-btn-dark" style="padding: 0 14px;">Add</button>
    </div>
  `;

  if (activeSheet === 'commitments') {
    els.sheetPanel.innerHTML = `<div class="sheet-handle"></div>${html}`;
  } else {
    openSheet('commitments', html);
  }

  document.getElementById('sheet-close-btn')?.addEventListener('click', () => {
    if (returnToPayday) {
      renderPaydaySheetContent();
    } else {
      closeSheet();
      render();
    }
  });

  els.sheetPanel.querySelectorAll('[data-bill-name]').forEach((inp) => {
    inp.addEventListener('input', () => {
      state.commitments[Number(inp.dataset.billName)].name = inp.value;
      persist();
    });
  });
  els.sheetPanel.querySelectorAll('[data-bill-amt]').forEach((inp) => {
    inp.addEventListener('input', () => {
      state.commitments[Number(inp.dataset.billAmt)].amount = Math.max(0, parseFloat(inp.value) || 0);
      persist();
    });
  });
  els.sheetPanel.querySelectorAll('[data-bill-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.commitments.splice(Number(btn.dataset.billDel), 1);
      persist();
      openCommitmentsSheet(returnToPayday);
    });
  });

  document.getElementById('btn-add-bill')?.addEventListener('click', () => {
    const name = document.getElementById('new-bill-name').value.trim();
    const amount = Math.max(0, parseFloat(document.getElementById('new-bill-amt').value) || 0);
    if (!name || amount <= 0) return;
    state.commitments.push({
      id: `bill_${Date.now()}`,
      name,
      amount,
      paid: false,
    });
    persist();
    openCommitmentsSheet(returnToPayday);
  });
}

// ============================================================================
// SHEET: MANAGE BUCKETS
// ============================================================================
function openBucketsSheet(returnToPayday = false) {
  const rows = state.buckets
    .map(
      (b, i) => `
      <div class="list-row" style="gap: 8px;">
        <input type="text" class="input-text" value="${escapeHtml(b.name)}" data-b-name="${i}" style="flex:1;" />
        <input type="number" inputmode="decimal" class="input-text num" value="${b.budget}" data-b-amt="${i}" style="width:92px;" />
        <button type="button" class="label-faint" data-b-del="${i}" aria-label="Remove" style="padding:6px;">
          ${icon('trash', 16)}
        </button>
      </div>
    `
    )
    .join('');

  const html = `
    <div class="row-between mb-4">
      <span style="font-size:15px; font-weight:600;">Buckets</span>
      <button type="button" class="label-muted" id="sheet-close-btn">Done</button>
    </div>

    <div class="list-card">${rows || '<div class="list-row"><span class="label-faint">None yet</span></div>'}</div>

    <div class="mt-4" style="display:flex; gap:8px;">
      <input type="text" id="new-b-name" class="input-text" placeholder="Name (e.g. Fuel)" style="flex:1;" />
      <input type="number" inputmode="decimal" id="new-b-amt" class="input-text num" placeholder="RM" style="width:88px;" />
      <button type="button" id="btn-add-b" class="pill-btn-dark" style="padding: 0 14px;">Add</button>
    </div>
  `;

  if (activeSheet === 'buckets') {
    els.sheetPanel.innerHTML = `<div class="sheet-handle"></div>${html}`;
  } else {
    openSheet('buckets', html);
  }

  document.getElementById('sheet-close-btn')?.addEventListener('click', () => {
    if (returnToPayday) {
      renderPaydaySheetContent();
    } else {
      closeSheet();
      render();
    }
  });

  els.sheetPanel.querySelectorAll('[data-b-name]').forEach((inp) => {
    inp.addEventListener('input', () => {
      state.buckets[Number(inp.dataset.bName)].name = inp.value;
      persist();
    });
  });
  els.sheetPanel.querySelectorAll('[data-b-amt]').forEach((inp) => {
    inp.addEventListener('input', () => {
      state.buckets[Number(inp.dataset.bAmt)].budget = Math.max(0, parseFloat(inp.value) || 0);
      persist();
    });
  });
  els.sheetPanel.querySelectorAll('[data-b-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.buckets.splice(Number(btn.dataset.bDel), 1);
      persist();
      openBucketsSheet(returnToPayday);
    });
  });

  document.getElementById('btn-add-b')?.addEventListener('click', () => {
    const name = document.getElementById('new-b-name').value.trim();
    const budget = Math.max(0, parseFloat(document.getElementById('new-b-amt').value) || 0);
    if (!name || budget <= 0) return;
    state.buckets.push({
      id: `b_${Date.now()}`,
      name,
      budget,
      icon: 'bag',
    });
    persist();
    openBucketsSheet(returnToPayday);
  });
}

// ============================================================================
// SHEET: TRANSACTION DETAIL / DELETE
// ============================================================================
function openTxDetailSheet(txId) {
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx) return;
  const cat = getAllCategories().find((c) => c.id === tx.category);

  const html = `
    <div class="row-between mb-4">
      <span style="font-size:15px; font-weight:600;">${escapeHtml(tx.title)}</span>
      <button type="button" class="label-muted" id="sheet-close-btn">Close</button>
    </div>

    <div class="list-card">
      <div class="list-row">
        <span class="label-muted">Amount</span>
        <span class="num" style="font-weight:600;">-${fmtRM(tx.amount)}</span>
      </div>
      <div class="list-row">
        <span class="label-muted">Category</span>
        <span>${escapeHtml(cat ? cat.label : tx.category)}</span>
      </div>
      <div class="list-row">
        <span class="label-muted">Wallet</span>
        <span>${tx.target === 'vault' ? 'CIMB Vault' : 'Touch \'n Go'}</span>
      </div>
      <div class="list-row">
        <span class="label-muted">Date</span>
        <span>${formatShortDate(tx.date)} · ${escapeHtml(tx.time)}</span>
      </div>
    </div>

    <button type="button" id="btn-del-tx" class="btn-danger-ghost mt-5">Delete Entry</button>
  `;

  openSheet('tx', html);
  document.getElementById('sheet-close-btn')?.addEventListener('click', closeSheet);
  document.getElementById('btn-del-tx')?.addEventListener('click', () => {
    state.transactions = state.transactions.filter((t) => t.id !== txId);
    persist();
    closeSheet();
    render();
    showToast('Deleted', `${tx.title} removed`);
  });
}

// ============================================================================
// GLOBAL LISTENERS & BOOT
// ============================================================================
document.getElementById('nav-today').addEventListener('click', () => switchTab('today'));
document.getElementById('nav-vault').addEventListener('click', () => switchTab('vault'));
document.getElementById('nav-cycle').addEventListener('click', () => switchTab('cycle'));
document.getElementById('btn-open-log').addEventListener('click', () => openLogSheet('food'));

els.sheetBackdrop.addEventListener('click', (e) => {
  if (e.target === els.sheetBackdrop) {
    closeSheet();
    render();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && activeSheet) {
    closeSheet();
    render();
  }
});

els.importInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.commitments)) {
        state = parsed;
        persist();
        render();
        showToast('Backup Restored', 'Data loaded');
      } else {
        showToast('Invalid File', 'Could not read backup');
      }
    } catch {
      showToast('Invalid File', 'Could not read backup');
    }
    els.importInput.value = '';
  };
  reader.readAsText(file);
});

// Register offline-first Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

render();
