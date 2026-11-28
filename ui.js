/* ============================================================================
   yike-ledger · ui.js (v5.0)
   纯视图渲染、图表、日历（默认视图）、双格小方卡、兴趣小类圆点、
   报表收入分析、头像点击替换与 theme.css 主题管理。
   ============================================================================ */

let activeTab = 'ledger';
let activeImpTab = 'upload';
let ledgerViewMode = 'calendar'; // v5.0 默认打开日历视图！
let ledgerSortBy = 'time';       // 'time' | 'amount'
let selectedCalDate = '';
let selectedCategoryFilter = 'ALL';
let searchKeyword = '';
let reportMode = 'month';        // 'month' | 'year'
let reportFlow = 'expense';      // 'expense' | 'income' (方式 A，默认支出)
let reportYear = new Date().getFullYear();
let editingTxId = null;
let addTxType = 'expense';
let addTxSelectedCat = '吃饭';
let addTxSubTag = '';
let recatTxId = null;
let recatSelectedCat = '日用';
let recatSubTag = '';
let pendingEncryptedFile = null;
let pendingEncryptedType = 'zip';
let pendingUnknownRows = null;
let pendingUnknownPlatform = '自定义表格';
let doughnutChart = null;
let trendChart = null;

function fmtMoney(n) {
  return Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function catIconHtml(iconName, cls = 'w-3.5 h-3.5') {
  return `<i data-lucide="${iconName || 'tag'}" class="${cls}" stroke-width="1.5"></i>`;
}

function showToast(msg) {
  const el = document.getElementById('toastEl');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden', 'toast-enter');
  void el.offsetWidth;
  el.classList.add('toast-enter');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

function copyToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast('已复制到剪贴板')).catch(() => fallbackCopy(text));
  } else fallbackCopy(text);
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); showToast('已复制到剪贴板'); } catch (_) { showToast('请手动复制'); }
  document.body.removeChild(ta);
}

function applyThemeAndBackground() {
  const isDark = appState.themeMode === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  const themeBtn = document.getElementById('toggleThemeBtn');
  if (themeBtn) themeBtn.innerHTML = isDark ? '<i data-lucide="sun" class="w-3.5 h-3.5"></i>' : '<i data-lucide="moon" class="w-3.5 h-3.5"></i>';

  // Custom theme.css override
  const overrideEl = document.getElementById('customThemeOverride');
  if (overrideEl) overrideEl.textContent = appState.activeThemeCss || '';

  // Avatar (default cat cutout vs user custom avatar)
  const avatarImg = document.getElementById('heroMascotImg');
  if (avatarImg) {
    if (!avatarImg.dataset.defaultSrc && avatarImg.src) avatarImg.dataset.defaultSrc = avatarImg.src;
    avatarImg.src = appState.customAvatar || avatarImg.dataset.defaultSrc || '';
  }

  const cardOp = Math.min(96, Math.max(35, Number(appState.cardOpacity ?? 84)));
  document.documentElement.style.setProperty('--card-alpha', (cardOp / 100).toFixed(2));
  document.documentElement.style.setProperty('--hero-alpha', Math.min(0.96, (cardOp + 6) / 100).toFixed(2));

  const bgLayer = document.getElementById('bgFixedLayer');
  const overlay = document.getElementById('bgOverlayLayer');
  if (!bgLayer || !overlay) return;
  if (appState.bgImage) {
    bgLayer.classList.remove('ins-paper');
    bgLayer.style.backgroundImage = `url("${appState.bgImage}")`;
    const alpha = (Number(appState.bgOverlayOpacity ?? 25) / 100).toFixed(2);
    overlay.style.backgroundColor = isDark ? `rgba(18, 18, 22, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
  } else {
    bgLayer.classList.add('ins-paper');
    bgLayer.style.backgroundImage = '';
    overlay.style.backgroundColor = 'transparent';
  }
}

function compressImageFile(file, maxW = 1080) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// =========================================================================
// TAB SWITCHING & MAIN RENDER
// =========================================================================
function switchTab(tabName) {
  activeTab = tabName;
  ['ledger', 'import', 'reports', 'vault'].forEach(t => {
    document.getElementById(`view-${t}`).classList.toggle('hidden', t !== tabName);
  });
  document.querySelectorAll('.nav-btn').forEach(btn => {
    const on = btn.dataset.nav === tabName;
    btn.classList.toggle('ink-primary', on);
    btn.classList.toggle('font-semibold', on);
    btn.classList.toggle('ink-muted', !on);
  });
  renderAll();
}

function switchImportSubTab(sub) {
  activeImpTab = sub;
  ['upload', 'rules', 'triage', 'ai'].forEach(k => {
    document.getElementById(`imp-panel-${k}`).classList.toggle('hidden', k !== sub);
  });
  document.querySelectorAll('[data-imp-tab]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.impTab === sub);
  });
  renderImportView();
  if (window.lucide) lucide.createIcons();
}

function renderAll() {
  applyThemeAndBackground();
  document.getElementById('currentMonthText').textContent = formatMonthCN(appState.currentMonth);
  renderLedgerView();
  if (activeTab === 'import') renderImportView();
  if (activeTab === 'reports') renderReportsView();
  if (activeTab === 'vault') renderVaultView();
  if (window.lucide) lucide.createIcons();
}

// =========================================================================
// VIEW 1: LEDGER HOME (Centered Hero + Plan 1 Twin Square Cards + Calendar Default)
// =========================================================================
function renderLedgerView() {
  const ym = appState.currentMonth;
  const sum = getMonthSummary(ym);

  // Header Lock Icon
  const locked = isMonthLocked(ym);
  const lockBtn = document.getElementById('toggleMonthLockBtn');
  if (lockBtn) {
    lockBtn.innerHTML = locked
      ? '<i data-lucide="lock" class="w-3.5 h-3.5 ink-pink"></i>'
      : '<i data-lucide="unlock" class="w-3.5 h-3.5"></i>';
    lockBtn.title = locked ? '本月已锁定，点击解锁' : '点击锁定本月对账';
  }

  // Hero Split Card
  document.getElementById('heroNetExpense').textContent = `¥ ${fmtMoney(sum.netExpense)}`;
  document.getElementById('heroIncome').textContent = `¥ ${fmtMoney(sum.income)}`;
  document.getElementById('heroBalance').textContent = `${sum.balance >= 0 ? '¥ ' : '-¥ '}${fmtMoney(Math.abs(sum.balance))}`;

  // Plan 1: Twin Square Cards + Hero Bottom Budget Hairline
  const budget = Math.max(1, Number(appState.monthlyBudget || 4500));
  const remain = budget - sum.netExpense;
  const pct = Math.min(100, Math.round((sum.netExpense / budget) * 100));
  document.getElementById('heroBudgetBar').style.width = `${pct}%`;
  document.getElementById('heroBudgetPct').textContent = `${pct}%`;
  document.getElementById('heroBudgetText').textContent = remain >= 0 ? `¥${fmtMoney(remain)}` : `-¥${fmtMoney(Math.abs(remain))}`;
  document.getElementById('heroBudgetSub').textContent = remain >= 0 ? '本月剩余额度 ✦' : '已超出月度预算';

  document.getElementById('moodQuoteText').textContent = appState.moodQuote || '把每一笔日常收好';
  const insightEl = document.getElementById('insightText');
  const snackAmt = sum.byCategory['零食'] || 0;
  const topEntry = Object.entries(sum.byCategory).filter(([k]) => k !== '待确认').sort((a, b) => b[1] - a[1])[0];
  if (snackAmt > 0) {
    insightEl.textContent = `零食本月 ¥${snackAmt.toFixed(0)} · 点此改寄语`;
  } else if (topEntry && topEntry[1] > 0) {
    insightEl.textContent = `${topEntry[0]}本月 ¥${topEntry[1].toFixed(0)}`;
  } else {
    insightEl.textContent = '零食本月 ¥0 · 点此改寄语';
  }

  // Sort & View Mode Controls (Calendar FIRST & Default)
  document.getElementById('sortLabelText').textContent = ledgerSortBy === 'amount' ? '金额' : '时间';
  const isCal = ledgerViewMode === 'calendar';
  document.getElementById('viewModeCalBtn').className = isCal ? 'px-2.5 py-1.5 rounded-xl text-[11px] font-medium btn-primary transition' : 'px-2.5 py-1.5 rounded-xl text-[11px] font-medium ink-muted transition';
  document.getElementById('viewModeListBtn').className = isCal ? 'px-2.5 py-1.5 rounded-xl text-[11px] font-medium ink-muted transition' : 'px-2.5 py-1.5 rounded-xl text-[11px] font-medium btn-primary transition';
  document.getElementById('calendarViewContainer').classList.toggle('hidden', !isCal);
  document.getElementById('transactionListContainer').classList.toggle('hidden', isCal);

  // Category Filter Chips with Counts
  const catCounts = {};
  CATEGORIES.forEach(c => { catCounts[c.id] = 0; });
  sum.expenses.forEach(t => { const k = catCounts[t.category] !== undefined ? t.category : '待确认'; catCounts[k]++; });

  const filterRow = document.getElementById('categoryFilterRow');
  const chips = [
    { id: 'ALL', icon: 'layers', label: `全部 (${sum.active.length})` },
    ...CATEGORIES.filter(c => c.id !== '待确认').map(c => ({ id: c.id, icon: c.icon, label: `${c.label} (${catCounts[c.id] || 0})` })),
    { id: '待确认', icon: 'circle-help', label: `待确认 (${sum.pendingCount})` },
    { id: 'FILTERED', icon: 'shield-off', label: `已过滤 (${sum.filtered.length})` }
  ];
  filterRow.innerHTML = chips.map(ch => {
    const on = selectedCategoryFilter === ch.id;
    return `<button type="button" data-filter-cat="${ch.id}" class="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-medium transition ${
      on ? 'btn-primary shadow-sm' : 'soft-card ink-secondary hover:opacity-80'
    }">${catIconHtml(ch.icon, 'w-3 h-3')}<span>${ch.label}</span></button>`;
  }).join('');
  filterRow.querySelectorAll('button[data-filter-cat]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedCategoryFilter = btn.dataset.filterCat;
      // Clicking a specific category or filtered chip while in calendar switches smoothly if searching/filtering filtered
      if (selectedCategoryFilter === 'FILTERED' && ledgerViewMode === 'calendar') ledgerViewMode = 'list';
      renderLedgerView();
      if (window.lucide) lucide.createIcons();
    });
  });

  if (isCal) {
    renderCalendarView(ym, sum);
    return;
  }

  let displayList = selectedCategoryFilter === 'FILTERED' ? [...sum.filtered] : [...sum.active];
  if (selectedCategoryFilter !== 'ALL' && selectedCategoryFilter !== 'FILTERED') {
    displayList = displayList.filter(t => t.category === selectedCategoryFilter);
  }
  if (searchKeyword.trim()) {
    const kw = searchKeyword.trim().toLowerCase();
    displayList = displayList.filter(t =>
      (t.merchant || '').toLowerCase().includes(kw) ||
      (t.category || '').toLowerCase().includes(kw) ||
      (t.subTag || '').toLowerCase().includes(kw) ||
      String(t.amount).includes(kw)
    );
  }

  const container = document.getElementById('transactionListContainer');
  if (displayList.length === 0) {
    container.innerHTML = `<div class="soft-card p-8 text-center space-y-1.5"><div class="w-9 h-9 rounded-full bg-subtle flex items-center justify-center mx-auto ink-muted">${catIconHtml('inbox', 'w-4 h-4')}</div><div class="text-xs font-medium ink-secondary">暂无账单记录</div></div>`;
    return;
  }

  if (ledgerSortBy === 'amount') {
    displayList.sort((a, b) => Number(b.amount) - Number(a.amount));
    container.innerHTML = `<div class="soft-card px-3.5">${displayList.map((t, idx) => renderTxRowHtml(t, idx === displayList.length - 1, true)).join('')}</div>`;
  } else {
    const grouped = {};
    displayList.sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)).forEach(t => {
      if (!grouped[t.date]) grouped[t.date] = [];
      grouped[t.date].push(t);
    });
    container.innerHTML = Object.entries(grouped).map(([date, items]) => {
      const dayExp = items.filter(i => i.type === 'expense' && i.status === 'active').reduce((s, i) => s + Number(i.amount), 0);
      const dayInc = items.filter(i => i.type === 'income' && i.status === 'active').reduce((s, i) => s + Number(i.amount), 0);
      return `<div>
        <div class="flex items-center justify-between px-1 mb-1 text-[11px] ink-muted">
          <span class="font-medium ink-secondary">${date.slice(5)}</span>
          <span>${dayInc > 0 ? `收 ${fmtMoney(dayInc)} · ` : ''}支 ${fmtMoney(dayExp)}</span>
        </div>
        <div class="soft-card px-3.5">${items.map((t, idx) => renderTxRowHtml(t, idx === items.length - 1, false)).join('')}</div>
      </div>`;
    }).join('');
  }

  container.querySelectorAll('[data-edit-tx]').forEach(el => el.addEventListener('click', () => openEditTxModal(el.dataset.editTx)));
  container.querySelectorAll('button[data-recat-id]').forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); openRecatModal(btn.dataset.recatId); }));
  container.querySelectorAll('button[data-restore-id]').forEach(btn => btn.addEventListener('click', async () => {
    const tx = appState.transactions.find(x => x.id === btn.dataset.restoreId);
    if (tx) {
      tx.status = 'active';
      const m = matchCategorySmart(tx.rawMerchant || tx.merchant, tx.rawAlipayCat);
      tx.category = m.category; tx.subTag = m.subTag || ''; tx.catSource = m.source;
      await saveState(); showToast('已恢复计入'); renderAll();
    }
  }));
}

function renderTxRowHtml(t, isLast, showDate) {
  const cat = CAT_MAP[t.category] || { icon: t.type === 'income' ? 'arrow-down-left' : 'shield-off' };
  const isFiltered = t.status === 'filtered';
  const subInfo = (t.category === '兴趣' && t.subTag && INTEREST_SUBTAG_MAP[t.subTag]) ? INTEREST_SUBTAG_MAP[t.subTag] : null;
  const subDotInline = subInfo
    ? `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-subtle text-[9px] ink-secondary" title="兴趣·${subInfo.label}"><span class="interest-dot" style="background:${subInfo.color}"></span>${subInfo.label}</span>`
    : '';
  const catBtnLabel = subInfo
    ? `<span class="inline-flex items-center gap-1"><span class="interest-dot" style="background:${subInfo.color}"></span>${t.category}·${subInfo.label} ▾</span>`
    : `${t.category} ▾`;

  return `<div class="py-3 flex items-start justify-between gap-2.5 ${isLast ? '' : 'dotted-divider'}">
    <div ${isFiltered ? '' : `data-edit-tx="${t.id}"`} class="flex items-start gap-2.5 min-w-0 flex-1 ${isFiltered ? '' : 'cursor-pointer active:opacity-70'}">
      <div class="w-8 h-8 rounded-xl bg-subtle border border-hair flex items-center justify-center ink-secondary shrink-0 mt-0.5 relative">
        ${catIconHtml(cat.icon, 'w-3.5 h-3.5')}
        ${subInfo ? `<span class="interest-dot absolute -top-0.5 -right-0.5 ring-2 ring-white" style="background:${subInfo.color}"></span>` : ''}
      </div>
      <div class="min-w-0 flex-1">
        <div class="text-xs font-medium ink-primary break-words leading-snug">${escapeHtml(t.merchant)}</div>
        <div class="flex items-center flex-wrap gap-1.5 mt-0.5 text-[10px] ink-muted">
          <span>${showDate ? `${t.date.slice(5)} ` : ''}${t.time || ''}</span>
          <span class="px-1.5 rounded bg-subtle">${t.platform || '手动'}</span>
          ${subDotInline}
          ${t.refundOffset > 0 ? `<span class="px-1.5 rounded bg-pink-soft ink-pink">冲抵 ¥${t.refundOffset}</span>` : ''}
          ${isFiltered ? `<span class="px-1.5 rounded bg-pink-soft ink-pink">${escapeHtml(t.filterReason || '已过滤')}</span>` : ''}
        </div>
      </div>
    </div>
    <div class="text-right shrink-0 flex flex-col items-end gap-1">
      <div class="serif-num text-sm font-semibold ${isFiltered ? 'ink-muted line-through' : 'ink-primary'}">${t.type === 'income' ? '+' : '-'}${fmtMoney(t.amount)}</div>
      ${isFiltered
        ? `<button type="button" data-restore-id="${t.id}" class="text-[10px] px-2 py-0.5 rounded-full bg-subtle ink-primary">恢复</button>`
        : (t.type === 'expense'
          ? `<button type="button" data-recat-id="${t.id}" class="text-[10px] px-2 py-0.5 rounded-full ${t.category === '待确认' ? 'bg-pink-soft ink-pink font-medium' : 'bg-subtle ink-secondary'}">${catBtnLabel}</button>`
          : `<span class="text-[10px] ink-muted">收入</span>`)}
    </div>
  </div>`;
}

function renderCalendarView(ym, sum) {
  const [y, m] = ym.split('-').map(Number);
  const firstDow = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(y, m, 0).getDate();

  // Filter active items by category/search if selected
  let filteredActive = [...sum.active];
  if (selectedCategoryFilter !== 'ALL' && selectedCategoryFilter !== 'FILTERED') {
    filteredActive = filteredActive.filter(t => t.category === selectedCategoryFilter);
  }
  if (searchKeyword.trim()) {
    const kw = searchKeyword.trim().toLowerCase();
    filteredActive = filteredActive.filter(t =>
      (t.merchant || '').toLowerCase().includes(kw) ||
      (t.category || '').toLowerCase().includes(kw) ||
      (t.subTag || '').toLowerCase().includes(kw) ||
      String(t.amount).includes(kw)
    );
  }

  const daySpend = {};
  filteredActive.filter(t => t.type === 'expense').forEach(t => {
    daySpend[t.date] = (daySpend[t.date] || 0) + Number(t.amount || 0);
  });
  const maxSpend = Math.max(1, ...Object.values(daySpend));

  if (!selectedCalDate || !selectedCalDate.startsWith(ym)) {
    const todayStr = new Date().toISOString().slice(0, 10);
    selectedCalDate = todayStr.startsWith(ym) ? todayStr : `${ym}-01`;
  }

  let cellsHtml = '';
  for (let i = 0; i < firstDow; i++) cellsHtml += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${ym}-${String(d).padStart(2, '0')}`;
    const amt = daySpend[ds] || 0;
    const isSel = selectedCalDate === ds;
    const heat = amt > 0 ? Math.min(0.32, 0.08 + (amt / maxSpend) * 0.24) : 0;
    const bgStyle = isSel ? '' : (amt > 0 ? `background: rgba(212, 163, 181, ${heat.toFixed(2)});` : '');
    cellsHtml += `<button type="button" data-cal-date="${ds}" style="${bgStyle}" class="py-1.5 px-0.5 rounded-xl flex flex-col items-center justify-center min-h-[42px] transition ${
      isSel ? 'btn-primary shadow-sm' : 'ink-primary hover:opacity-75'
    }"><span class="text-[11px] font-medium">${d}</span><span class="text-[9px] font-mono leading-tight mt-0.5 ${isSel ? 'opacity-80' : 'ink-muted'}">${amt > 0 ? Math.round(amt) : ''}</span></button>`;
  }
  const grid = document.getElementById('calendarGrid');
  grid.innerHTML = cellsHtml;
  grid.querySelectorAll('button[data-cal-date]').forEach(btn => btn.addEventListener('click', () => { selectedCalDate = btn.dataset.calDate; renderCalendarView(ym, sum); if (window.lucide) lucide.createIcons(); }));

  let dayItems = filteredActive.filter(t => t.date === selectedCalDate);
  if (ledgerSortBy === 'amount') dayItems.sort((a, b) => Number(b.amount) - Number(a.amount));
  const dayExp = dayItems.filter(t => t.type === 'expense').reduce((a, b) => a + Number(b.amount), 0);
  const detailEl = document.getElementById('calendarDayDetail');
  detailEl.innerHTML = `
    <div class="flex items-center justify-between px-1">
      <div class="text-xs font-semibold ink-primary">${selectedCalDate} <span class="text-[11px] font-normal ink-muted ml-1">支 ¥${fmtMoney(dayExp)}</span></div>
      <button type="button" id="calQuickAddBtn" class="px-3 py-1 rounded-full btn-primary text-[11px] font-medium">+ 补记这一天</button>
    </div>
    <div class="soft-card px-3.5">
      ${dayItems.length === 0 ? `<div class="py-5 text-center text-xs ink-muted">这一天暂无消费</div>` : dayItems.map((t, idx) => renderTxRowHtml(t, idx === dayItems.length - 1, false)).join('')}
    </div>`;
  document.getElementById('calQuickAddBtn').addEventListener('click', () => openAddTxModal(selectedCalDate));
  detailEl.querySelectorAll('[data-edit-tx]').forEach(el => el.addEventListener('click', () => openEditTxModal(el.dataset.editTx)));
  detailEl.querySelectorAll('button[data-recat-id]').forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); openRecatModal(btn.dataset.recatId); }));
}

// =========================================================================
// VIEW 2: 4-TAB IMPORT / RULES / TRIAGE / AI
// =========================================================================
function renderImportView() {
  const ym = appState.currentMonth;
  const sum = getMonthSummary(ym);

  document.getElementById('impTabPendingDot').textContent = sum.pendingCount > 0 ? `(${sum.pendingCount})` : '';
  document.getElementById('cleanCompactLabel').textContent = `已自动过滤 ${sum.filtered.length} 笔无效流水 · 冲抵退款 ${sum.refundCount} 笔`;

  const fBox = document.getElementById('filteredItemsList');
  fBox.innerHTML = sum.filtered.length === 0
    ? `<div class="text-[11px] ink-muted text-center py-2">本月暂无被拦截流水</div>`
    : sum.filtered.map(t => `<div class="flex items-center justify-between p-2 rounded-xl bg-subtle text-xs">
        <div class="min-w-0 pr-2"><div class="font-medium ink-primary truncate">${escapeHtml(t.merchant)}</div><div class="text-[10px] ink-pink">${t.date} · ${escapeHtml(t.filterReason || '')}</div></div>
        <div class="shrink-0 flex items-center gap-2"><span class="serif-num ink-muted">¥${fmtMoney(t.amount)}</span><button type="button" data-restore-clean="${t.id}" class="px-2 py-0.5 rounded-lg btn-primary text-[10px]">恢复</button></div>
      </div>`).join('');
  fBox.querySelectorAll('button[data-restore-clean]').forEach(btn => btn.addEventListener('click', async () => {
    const tx = appState.transactions.find(x => x.id === btn.dataset.restoreClean);
    if (tx) {
      tx.status = 'active';
      const m = matchCategorySmart(tx.rawMerchant || tx.merchant, tx.rawAlipayCat);
      tx.category = m.category; tx.subTag = m.subTag || ''; tx.catSource = m.source;
      await saveState(); showToast('已恢复'); renderAll();
    }
  }));

  // Rules Tab
  document.getElementById('rulesTotalBadge').textContent = `共 ${appState.rules.length} 条`;
  const rBox = document.getElementById('rulesListContainer');
  const sortedRules = [...appState.rules].sort((a, b) => (a.source === 'user' ? -1 : 1));
  rBox.innerHTML = sortedRules.map(r => `<div class="flex items-center justify-between px-3 py-2 rounded-xl bg-subtle text-xs">
    <div class="flex items-center gap-2 min-w-0">
      <span class="font-medium ink-primary truncate">「${escapeHtml(r.keyword)}」</span>
      <span class="ink-muted">→</span>
      <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pink-soft ink-pink text-[10px] shrink-0">${catIconHtml(CAT_MAP[r.category]?.icon, 'w-3 h-3')}${r.category}</span>
    </div>
    <button type="button" data-del-rule="${r.id}" class="ink-muted hover:opacity-70 text-[11px] shrink-0">删除</button>
  </div>`).join('');
  rBox.querySelectorAll('button[data-del-rule]').forEach(btn => btn.addEventListener('click', async () => {
    appState.rules = appState.rules.filter(r => r.id !== btn.dataset.delRule);
    await saveState(); renderImportView(); showToast('已删除规则');
  }));

  // Triage Tab
  const pending = sum.expenses.filter(t => t.category === '待确认').sort((a, b) => b.amount - a.amount);
  document.getElementById('pendingCountBadge').textContent = `${pending.length} 笔`;
  const triageList = document.getElementById('fastTriageList');
  const smallCount = pending.filter(t => t.amount <= 50).length;
  document.getElementById('bulkSmallDailyBtn').textContent = `≤ ¥50 归「日用」(${smallCount} 笔)`;
  document.getElementById('triageQuickActions').classList.toggle('hidden', smallCount === 0);

  triageList.innerHTML = pending.length === 0
    ? `<div class="text-center text-xs ink-muted py-3">本月没有待确认账单 ✦</div>`
    : pending.map(t => `<div class="rounded-2xl bg-subtle p-3 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0"><div class="text-xs font-medium ink-primary break-words">${escapeHtml(t.merchant)}</div><div class="text-[10px] ink-muted mt-0.5">${t.date} · ${t.platform}</div></div>
          <div class="serif-num text-sm font-semibold ink-pink shrink-0">¥${fmtMoney(t.amount)}</div>
        </div>
        <div class="flex flex-wrap gap-1.5">${CATEGORIES.filter(c => c.id !== '待确认').map(c =>
          `<button type="button" data-triage-tx="${t.id}" data-triage-cat="${c.id}" class="inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[10px] soft-card ink-primary">${catIconHtml(c.icon, 'w-3 h-3')}${c.label}</button>`
        ).join('')}</div>
      </div>`).join('');
  triageList.querySelectorAll('button[data-triage-tx]').forEach(btn => btn.addEventListener('click', async () => {
    const tx = appState.transactions.find(x => x.id === btn.dataset.triageTx);
    if (!tx) return;
    const cat = btn.dataset.triageCat;
    tx.category = cat;
    tx.subTag = cat === '兴趣' ? detectInterestSubTag(tx.rawMerchant || tx.merchant) : '';
    tx.catSource = '速分确认';
    if (!isGenericEcommerce(tx.merchant)) {
      const kw = (tx.merchant || '').split(/[·（( _-]/)[0].trim().slice(0, 10);
      if (kw.length >= 2 && !appState.rules.some(r => r.keyword.toLowerCase() === kw.toLowerCase())) {
        appState.rules.unshift({ id: 'ru_' + Date.now(), keyword: kw, category: cat, source: 'user' });
      }
    }
    await saveState(); showToast(`已归入「${cat}」`); renderAll();
  }));

  // AI Tab
  const cfg = appState.aiConfig || {};
  document.getElementById('aiBaseUrlInput').value = cfg.baseUrl || '';
  document.getElementById('aiApiKeyInput').value = cfg.apiKey || '';
  document.getElementById('aiModelInput').value = cfg.model || '';
  document.getElementById('aiDesensitizeToggle').checked = cfg.desensitize !== false;
  document.getElementById('privacyKeywordsInput').value = (appState.privacyKeywords || []).join(', ');
  document.getElementById('aiConfigStatusBadge').textContent = (cfg.baseUrl && cfg.apiKey) ? (cfg.model || '已配置') : '未配置';

  const previewBox = document.getElementById('desensitizedPreviewBox');
  previewBox.textContent = pending.length === 0 ? '暂无待确认流水' : pending.map((t, i) => `${i + 1}. ${desensitizeMerchant(t.merchant)} | ¥${t.amount.toFixed(2)}`).join('\n');
}

// =========================================================================
// VIEW 3: REPORTS (MONTHLY/ANNUAL + WAY A EXPENSE/INCOME TOGGLE)
// =========================================================================
function renderReportsView() {
  const isYear = reportMode === 'year';
  const isIncome = reportFlow === 'income';
  const isDark = appState.themeMode === 'dark';

  document.getElementById('reportModeMonthBtn').className = isYear ? 'py-1.5 rounded-xl text-xs font-medium ink-muted transition' : 'py-1.5 rounded-xl text-xs font-semibold btn-primary transition';
  document.getElementById('reportModeYearBtn').className = isYear ? 'py-1.5 rounded-xl text-xs font-semibold btn-primary transition' : 'py-1.5 rounded-xl text-xs font-medium ink-muted transition';
  document.getElementById('reportFlowExpenseBtn').className = isIncome ? 'py-1.5 rounded-xl text-xs font-medium ink-muted transition' : 'py-1.5 rounded-xl text-xs font-semibold btn-primary transition';
  document.getElementById('reportFlowIncomeBtn').className = isIncome ? 'py-1.5 rounded-xl text-xs font-semibold btn-primary transition' : 'py-1.5 rounded-xl text-xs font-medium ink-muted transition';

  const ys = document.getElementById('reportYearSwitcher');
  ys.classList.toggle('hidden', !isYear); ys.classList.toggle('flex', isYear);
  document.getElementById('reportYearText').textContent = `${reportYear}年`;
  document.getElementById('annualSummaryStrip').classList.toggle('hidden', !isYear);

  document.getElementById('reportExpenseBreakdownCard').classList.toggle('hidden', isIncome);
  document.getElementById('reportIncomeListCard').classList.toggle('hidden', !isIncome);
  document.getElementById('trendCategorySelect').classList.toggle('hidden', isIncome);
  document.getElementById('recentSevenCard').classList.toggle('hidden', isYear || isIncome);

  const ym = appState.currentMonth;
  const sum = isYear ? getYearSummary(reportYear) : getMonthSummary(ym);

  if (isYear) {
    document.getElementById('annualTotalExp').textContent = `¥${fmtMoney(sum.netExpense)}`;
    document.getElementById('annualTotalInc').textContent = `¥${fmtMoney(sum.income)}`;
    const bal = sum.balance;
    document.getElementById('annualBalance').textContent = `${bal >= 0 ? '¥' : '-¥'}${fmtMoney(Math.abs(bal))}`;
  }

  // ---- INCOME ANALYSIS MODE (Way A) ----
  if (isIncome) {
    if (isYear) {
      document.getElementById('reportKpi1Label').textContent = `${reportYear}年 总收入`;
      document.getElementById('reportDailyAvg').textContent = `¥ ${fmtMoney(sum.income)}`;
      document.getElementById('reportMomBadge').textContent = `有收入月份：${sum.incomeMonths} 个月`;
      document.getElementById('reportKpi2Label').textContent = '月均收入';
      document.getElementById('reportTopCat').textContent = `¥ ${fmtMoney(sum.incomeMonths > 0 ? sum.income / sum.incomeMonths : 0)}`;
      document.getElementById('reportTopCatAmt').textContent = `共 ${sum.incomes.length} 笔收入`;
      document.getElementById('trendChartTitle').textContent = `${reportYear}年 1-12月收入趋势`;
    } else {
      const prevSum = getMonthSummary(shiftMonth(ym, -1));
      document.getElementById('reportKpi1Label').textContent = '本月总收入';
      document.getElementById('reportDailyAvg').textContent = `¥ ${fmtMoney(sum.income)}`;
      const momEl = document.getElementById('reportMomBadge');
      if (prevSum.income > 0) {
        const pct = (((sum.income - prevSum.income) / prevSum.income) * 100).toFixed(1);
        momEl.textContent = `环比上月 ${Number(pct) > 0 ? '+' : ''}${pct}%`;
      } else momEl.textContent = '上月暂无收入对比';
      document.getElementById('reportKpi2Label').textContent = '收入笔数';
      document.getElementById('reportTopCat').textContent = `${sum.incomes.length} 笔`;
      document.getElementById('reportTopCatAmt').textContent = sum.incomes.length > 0 ? `单笔均 ¥${fmtMoney(sum.income / sum.incomes.length)}` : '本月暂无入账';
      document.getElementById('trendChartTitle').textContent = '近 6 个月收入趋势';
    }

    // Income List
    const sortedInc = [...sum.incomes].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
    document.getElementById('reportIncomeCountBadge').textContent = `${sortedInc.length} 笔`;
    const incListEl = document.getElementById('reportIncomeList');
    incListEl.innerHTML = sortedInc.length === 0
      ? `<div class="py-6 text-center text-xs ink-muted">该时段暂无收入记录</div>`
      : sortedInc.map((t, idx) => `<div data-edit-inc="${t.id}" class="py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:opacity-80 ${idx === sortedInc.length - 1 ? '' : 'dotted-divider'}">
          <div class="min-w-0">
            <div class="text-xs font-medium ink-primary truncate">${escapeHtml(t.merchant)}</div>
            <div class="text-[10px] ink-muted mt-0.5">${t.date} ${t.time || ''} · ${t.platform || '手动'}</div>
          </div>
          <div class="serif-num text-sm font-semibold ink-pink shrink-0">+¥${fmtMoney(t.amount)}</div>
        </div>`).join('');
    incListEl.querySelectorAll('[data-edit-inc]').forEach(el => el.addEventListener('click', () => openEditTxModal(el.dataset.editInc)));

    // Income Trend Bar Chart
    const months = isYear ? Array.from({ length: 12 }, (_, i) => `${reportYear}-${String(i + 1).padStart(2, '0')}`) : Array.from({ length: 6 }, (_, i) => shiftMonth(ym, i - 5));
    const values = months.map(m => getMonthSummary(m).income);
    const maxVal = Math.max(0, ...values);
    if (trendChart) trendChart.destroy();
    const tCtx = document.getElementById('monthlyTrendChart');
    if (window.Chart && tCtx) {
      trendChart = new Chart(tCtx, {
        type: 'bar',
        data: {
          labels: months.map(m => `${parseInt(m.split('-')[1], 10)}月`),
          datasets: [{ data: values, backgroundColor: months.map((m, idx) => isYear ? (values[idx] > 0 && values[idx] === maxVal ? '#d4a3b5' : (isDark ? '#71717a' : '#27272a')) : (m === ym ? '#d4a3b5' : (isDark ? '#3f3f46' : '#d4d4d8'))), borderRadius: 8, maxBarThickness: isYear ? 16 : 26 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, grid: { color: isDark ? '#27272a' : '#ececf0' }, ticks: { font: { size: 10 }, color: '#71717a' } }, x: { grid: { display: false }, ticks: { font: { size: 10 }, color: '#71717a' } } } }
      });
    }
    return;
  }

  // ---- EXPENSE ANALYSIS MODE (Default) ----
  document.getElementById('reportKpi2Label').textContent = '头号消费分类';
  if (isYear) {
    document.getElementById('reportKpi1Label').textContent = `${reportYear}年 月均支出`;
    document.getElementById('reportDailyAvg').textContent = `¥ ${fmtMoney(sum.activeMonths > 0 ? sum.netExpense / sum.activeMonths : 0)}`;
    document.getElementById('reportMomBadge').textContent = `有记录月份：${sum.activeMonths} 个月`;
    document.getElementById('trendChartTitle').textContent = `${reportYear}年 1-12月消费趋势`;
  } else {
    const prevSum = getMonthSummary(shiftMonth(ym, -1));
    const daysInMonth = new Date(Number(ym.split('-')[0]), Number(ym.split('-')[1]), 0).getDate();
    document.getElementById('reportKpi1Label').textContent = '本月日均支出';
    document.getElementById('reportDailyAvg').textContent = `¥ ${fmtMoney(sum.netExpense / daysInMonth)}`;
    const momEl = document.getElementById('reportMomBadge');
    if (prevSum.netExpense > 0) {
      const pct = (((sum.netExpense - prevSum.netExpense) / prevSum.netExpense) * 100).toFixed(1);
      momEl.textContent = `环比上月 ${Number(pct) > 0 ? '+' : ''}${pct}%`;
    } else momEl.textContent = '上月暂无对比';
    document.getElementById('trendChartTitle').textContent = '近 6 个月消费趋势';
  }

  const TONES = isDark
    ? ['#f4f4f5', '#d8a7b8', '#a1a1aa', '#71717a', '#52525b', '#e6cad4', '#3f3f46', '#c4b5be', '#27272a']
    : ['#27272a', '#d4a3b5', '#52525b', '#a87487', '#71717a', '#a1a1aa', '#c4c4cc', '#e2cfd6', '#d4d4d8'];
  const catEntries = CATEGORIES.map(c => ({ ...c, amount: +(sum.byCategory[c.id] || 0).toFixed(2) }))
    .filter(c => c.amount > 0).sort((a, b) => b.amount - a.amount)
    .map((c, idx) => ({ ...c, tone: TONES[idx % TONES.length] }));

  const topEl = document.getElementById('reportTopCat');
  if (catEntries.length > 0) {
    const top = catEntries[0];
    topEl.innerHTML = `${catIconHtml(top.icon, 'w-4 h-4')}<span>${top.label}</span>`;
    document.getElementById('reportTopCatAmt').textContent = `¥${fmtMoney(top.amount)} · 占 ${sum.netExpense > 0 ? ((top.amount / sum.netExpense) * 100).toFixed(1) : 0}%`;
  } else { topEl.textContent = '暂无支出'; document.getElementById('reportTopCatAmt').textContent = '占比 0%'; }

  if (doughnutChart) doughnutChart.destroy();
  const dCtx = document.getElementById('categoryDoughnutChart');
  if (window.Chart && dCtx) {
    doughnutChart = new Chart(dCtx, {
      type: 'doughnut',
      data: {
        labels: catEntries.length ? catEntries.map(c => c.label) : ['暂无'],
        datasets: [{ data: catEntries.length ? catEntries.map(c => c.amount) : [1], backgroundColor: catEntries.length ? catEntries.map(c => c.tone) : ['#e4e4e7'], borderWidth: 2, borderColor: isDark ? '#1c1c21' : '#ffffff' }]
      },
      options: { responsive: true, maintainAspectRatio: false, cutout: '66%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 }, color: isDark ? '#a1a1aa' : '#52525b' } } } }
    });
  }

  const bEl = document.getElementById('categoryBreakdownList');
  bEl.innerHTML = catEntries.map(c => {
    const pct = sum.netExpense > 0 ? Math.round((c.amount / sum.netExpense) * 100) : 0;
    return `<button type="button" data-jump-cat="${c.id}" class="w-full text-left flex items-center gap-2.5 p-1.5 rounded-xl hover:opacity-80 transition">
      <span class="w-7 h-7 rounded-xl bg-subtle border border-hair ink-secondary flex items-center justify-center shrink-0">${catIconHtml(c.icon, 'w-3.5 h-3.5')}</span>
      <div class="flex-1 min-w-0">
        <div class="flex items-center justify-between text-xs mb-1"><span class="font-medium ink-primary">${c.label}</span><span class="serif-num font-semibold ink-primary">¥${fmtMoney(c.amount)} <span class="text-[10px] font-normal ink-muted">(${pct}%)</span></span></div>
        <div class="w-full h-1.5 bg-subtle rounded-full overflow-hidden"><div class="h-full rounded-full" style="width:${pct}%; background:${c.tone}"></div></div>
      </div>
    </button>`;
  }).join('') || `<div class="text-center text-xs ink-muted py-2">暂无分类支出</div>`;
  bEl.querySelectorAll('button[data-jump-cat]').forEach(btn => btn.addEventListener('click', () => { selectedCategoryFilter = btn.dataset.jumpCat; switchTab('ledger'); }));

  const selectedCat = document.getElementById('trendCategorySelect').value;
  const months = isYear ? Array.from({ length: 12 }, (_, i) => `${reportYear}-${String(i + 1).padStart(2, '0')}`) : Array.from({ length: 6 }, (_, i) => shiftMonth(ym, i - 5));
  const values = months.map(m => { const s = getMonthSummary(m); return selectedCat === 'ALL' ? s.netExpense : +(s.byCategory[selectedCat] || 0).toFixed(2); });
  const maxVal = Math.max(0, ...values);

  if (trendChart) trendChart.destroy();
  const tCtx = document.getElementById('monthlyTrendChart');
  if (window.Chart && tCtx) {
    trendChart = new Chart(tCtx, {
      type: 'bar',
      data: {
        labels: months.map(m => `${parseInt(m.split('-')[1], 10)}月`),
        datasets: [{ data: values, backgroundColor: months.map((m, idx) => isYear ? (values[idx] > 0 && values[idx] === maxVal ? '#d4a3b5' : (isDark ? '#71717a' : '#27272a')) : (m === ym ? '#d4a3b5' : (isDark ? '#3f3f46' : '#d4d4d8'))), borderRadius: 8, maxBarThickness: isYear ? 16 : 26 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, grid: { color: isDark ? '#27272a' : '#ececf0' }, ticks: { font: { size: 10 }, color: '#71717a' } }, x: { grid: { display: false }, ticks: { font: { size: 10 }, color: '#71717a' } } } }
    });
  }

  if (!isYear) {
    const dayTotals = {};
    sum.expenses.forEach(t => { dayTotals[t.date] = (dayTotals[t.date] || 0) + Number(t.amount); });
    const last7 = Object.entries(dayTotals).sort((a, b) => a[0].localeCompare(b[0])).slice(-7);
    const maxDay = Math.max(1, ...last7.map(d => d[1]));
    document.getElementById('recentSevenBars').innerHTML = last7.length === 0
      ? `<div class="col-span-7 text-center text-xs ink-muted self-center">本月暂无消费</div>`
      : last7.map(([date, amt], idx) => `<div class="flex flex-col items-center gap-1 h-full justify-end">
          <span class="text-[9px] ink-muted serif-num">¥${Math.round(amt)}</span>
          <div class="w-full max-w-[22px] h-16 bg-subtle rounded-full flex items-end overflow-hidden p-0.5"><div class="w-full rounded-full" style="height:${Math.max(16, Math.round((amt / maxDay) * 100))}%; background:${idx === last7.length - 1 ? 'var(--pink-accent)' : 'var(--ink-primary)'}"></div></div>
          <span class="text-[9px] ink-muted">${date.slice(8)}日</span>
        </div>`).join('');
  }
}

// =========================================================================
// VIEW 4: SETTINGS (THEME STUDIO + SCALLOPED RECEIPT + SAVINGS + VAULT)
// =========================================================================
function renderVaultView() {
  const ym = appState.currentMonth;
  const sum = getMonthSummary(ym);

  // Theme Studio (theme.css version manager)
  const themesEl = document.getElementById('savedThemesList');
  if (themesEl) {
    const isDef = !appState.activeThemeCss || appState.activeThemeId === 'default';
    const items = [
      `<div class="flex items-center justify-between px-3 py-2 rounded-xl bg-subtle text-xs">
        <button type="button" data-use-theme="default" class="flex items-center gap-2 text-left flex-1 min-w-0">
          <span class="w-2 h-2 rounded-full ${isDef ? '' : 'opacity-25'}" style="background: var(--pink-accent);"></span>
          <span class="font-medium ink-primary truncate">默认主题 · 黑白灰微粉 ins</span>
        </button>
        <span class="text-[10px] ${isDef ? 'ink-pink font-medium' : 'ink-muted'}">${isDef ? '使用中' : '切换'}</span>
      </div>`,
      ...(appState.savedThemes || []).map(th => {
        const active = appState.activeThemeId === th.id;
        return `<div class="flex items-center justify-between px-3 py-2 rounded-xl bg-subtle text-xs gap-2">
          <button type="button" data-use-theme="${th.id}" class="flex items-center gap-2 text-left flex-1 min-w-0">
            <span class="w-2 h-2 rounded-full ${active ? '' : 'opacity-25'}" style="background: var(--pink-accent);"></span>
            <span class="font-medium ink-primary truncate">${escapeHtml(th.name)}</span>
          </button>
          <div class="flex items-center gap-2 shrink-0">
            <span class="text-[10px] ${active ? 'ink-pink font-medium' : 'ink-muted'}">${active ? '使用中' : ''}</span>
            <button type="button" data-del-theme="${th.id}" class="text-[10px] ink-muted hover:opacity-70">删除</button>
          </div>
        </div>`;
      })
    ];
    themesEl.innerHTML = items.join('');
    themesEl.querySelectorAll('button[data-use-theme]').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.dataset.useTheme;
      if (id === 'default') {
        appState.activeThemeId = 'default';
        appState.activeThemeCss = '';
      } else {
        const found = (appState.savedThemes || []).find(x => x.id === id);
        if (!found) return;
        appState.activeThemeId = found.id;
        appState.activeThemeCss = found.css;
      }
      await saveState(); applyThemeAndBackground(); renderVaultView(); showToast('已切换美化主题');
    }));
    themesEl.querySelectorAll('button[data-del-theme]').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.dataset.delTheme;
      appState.savedThemes = (appState.savedThemes || []).filter(x => x.id !== id);
      if (appState.activeThemeId === id) { appState.activeThemeId = 'default'; appState.activeThemeCss = ''; }
      await saveState(); applyThemeAndBackground(); renderVaultView(); showToast('已删除美化版本');
    }));
  }

  // Receipt Printer
  document.getElementById('printerLcdText').textContent = appState.printerLcd || '点击 OPEN 打印本月小票 ✦';
  document.getElementById('receiptFooterNote').textContent = appState.receiptFooter || '每一笔日常，都有地方安放 ♥';
  document.getElementById('receiptMonthLabel').textContent = `${ym.replace('-', '.')} · NO.${ym.replace('-', '')}`;

  const rows = CATEGORIES.filter(c => (sum.byCategory[c.id] || 0) > 0).sort((a, b) => sum.byCategory[b.id] - sum.byCategory[a.id])
    .map(c => `<div class="flex items-center justify-between"><span class="inline-flex items-center gap-1.5">${catIconHtml(c.icon, 'w-3 h-3 text-[#71717a]')}${c.label}</span><span>¥${fmtMoney(sum.byCategory[c.id])}</span></div>`).join('')
    || `<div class="text-center text-[#71717a]">本月暂无支出</div>`;
  document.getElementById('receiptBody').innerHTML = `${rows}${sum.income > 0 ? `<div class="border-t border-dotted border-[#d4d4d8] mt-2 pt-2 flex justify-between text-[10px] text-[#71717a]"><span>本月收入</span><span>+¥${fmtMoney(sum.income)}</span></div>` : ''}`;
  document.getElementById('receiptTotalText').textContent = `¥ ${fmtMoney(sum.netExpense)}`;

  // Savings Goals
  const goalsEl = document.getElementById('savingsGoalsList');
  if (appState.savingsGoals.length === 0) {
    goalsEl.innerHTML = `<div class="rounded-2xl p-4 bg-subtle text-center text-xs ink-muted">暂无存钱目标</div>`;
  } else {
    goalsEl.innerHTML = appState.savingsGoals.map(g => {
      const pct = g.target > 0 ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
      return `<div class="rounded-2xl p-3 bg-subtle space-y-2">
        <div class="flex items-center justify-between text-xs"><span class="font-medium ink-primary">${escapeHtml(g.name)}</span><span class="font-mono ink-pink">${pct}%</span></div>
        <div class="w-full h-1.5 bg-white/70 rounded-full overflow-hidden"><div class="h-full rounded-full" style="width:${pct}%; background:var(--pink-accent)"></div></div>
        <div class="flex items-center justify-between text-[10px] ink-muted"><span>已存 ¥${fmtMoney(g.current)} / ¥${fmtMoney(g.target)}</span><div class="flex gap-1.5"><button type="button" data-goal-deposit="${g.id}" class="px-2.5 py-0.5 rounded-lg btn-primary">+存入</button><button type="button" data-goal-withdraw="${g.id}" class="px-2 py-0.5 rounded-lg bg-white text-[#18181b]">取出</button></div></div>
      </div>`;
    }).join('');
    goalsEl.querySelectorAll('button[data-goal-deposit]').forEach(btn => btn.addEventListener('click', () => promptGoalAmount(btn.dataset.goalDeposit, 1)));
    goalsEl.querySelectorAll('button[data-goal-withdraw]').forEach(btn => btn.addEventListener('click', () => promptGoalAmount(btn.dataset.goalWithdraw, -1)));
  }

  // Vault
  document.getElementById('storageEngineBadge').textContent = storagePersisted ? `${storageEngine} · 防清理` : storageEngine;
  const activeCount = appState.transactions.filter(t => t.status !== 'deleted').length;
  const trashItems = appState.transactions.filter(t => t.status === 'deleted');
  document.getElementById('vaultStatsText').textContent = `本地共保存 ${activeCount} 笔流水 · ${appState.rules.length} 条规则 · ${(appState.aliases || []).length} 条别名。`;

  const gh = appState.ghSync || {};
  document.getElementById('ghRepoInput').value = gh.repo || '';
  document.getElementById('ghFileInput').value = gh.file || 'ledger_backup.json';
  document.getElementById('ghTokenInput').value = gh.token || '';

  document.getElementById('trashCountLabel').textContent = `回收站 (${trashItems.length})`;
  const trashBox = document.getElementById('trashListBox');
  if (trashItems.length === 0) {
    trashBox.innerHTML = `<div class="text-[11px] ink-muted text-center py-2">回收站为空</div>`;
  } else {
    trashBox.innerHTML = `<div class="flex justify-end"><button type="button" id="emptyTrashBtn" class="text-[10px] ink-pink hover:underline">彻底清空</button></div>` +
      trashItems.map(t => `<div class="flex items-center justify-between p-2 rounded-xl bg-subtle text-xs"><div class="min-w-0 pr-2"><div class="font-medium ink-primary truncate">${escapeHtml(t.merchant)}</div><div class="text-[10px] ink-muted">${t.date} · ¥${fmtMoney(t.amount)}</div></div><button type="button" data-restore-trash="${t.id}" class="px-2.5 py-1 rounded-lg btn-primary text-[10px] shrink-0">还原</button></div>`).join('');
    document.getElementById('emptyTrashBtn').addEventListener('click', async () => { appState.transactions = appState.transactions.filter(t => t.status !== 'deleted'); await saveState(); showToast('已清空回收站'); renderAll(); });
    trashBox.querySelectorAll('button[data-restore-trash]').forEach(btn => btn.addEventListener('click', async () => {
      const tx = appState.transactions.find(x => x.id === btn.dataset.restoreTrash);
      if (tx) { tx.status = 'active'; delete tx.deletedAt; if (tx.rawHash && Array.isArray(appState.deletedHashes)) appState.deletedHashes = appState.deletedHashes.filter(h => h !== tx.rawHash); await saveState(); showToast('已还原'); renderAll(); }
    }));
  }
}

// Clean Receipt PNG Export
function downloadReceiptPng() {
  const ym = appState.currentMonth;
  const sum = getMonthSummary(ym);
  const cats = CATEGORIES.filter(c => (sum.byCategory[c.id] || 0) > 0).sort((a, b) => sum.byCategory[b.id] - sum.byCategory[a.id]);
  const width = 640, height = 430 + cats.length * 44;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ededf1'; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(40, 30, width - 80, height - 60);
  ctx.strokeStyle = '#e4e4e7'; ctx.lineWidth = 2; ctx.strokeRect(40, 30, width - 80, height - 60);
  ctx.fillStyle = '#18181b'; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('月度手账小票', width / 2, 90);
  ctx.fillStyle = '#71717a'; ctx.font = '17px monospace';
  ctx.fillText(`${ym.replace('-', '.')}  ·  NO.${ym.replace('-', '')}`, width / 2, 124);
  ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(70, 150); ctx.lineTo(width - 70, 150); ctx.strokeStyle = '#d4d4d8'; ctx.stroke(); ctx.setLineDash([]);
  let y = 195; ctx.font = '20px sans-serif';
  cats.forEach(c => {
    ctx.textAlign = 'left'; ctx.fillStyle = '#18181b'; ctx.fillText(`· ${c.label}`, 80, y);
    ctx.textAlign = 'right'; ctx.fillText(`¥ ${fmtMoney(sum.byCategory[c.id])}`, width - 80, y);
    y += 44;
  });
  y += 12; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(70, y); ctx.lineTo(width - 70, y); ctx.stroke(); ctx.setLineDash([]);
  y += 44; ctx.textAlign = 'left'; ctx.fillStyle = '#18181b'; ctx.font = 'bold 24px sans-serif'; ctx.fillText('本月净支出', 80, y);
  ctx.textAlign = 'right'; ctx.fillStyle = '#a87487'; ctx.fillText(`¥ ${fmtMoney(sum.netExpense)}`, width - 80, y);
  y += 28;
  for (let bx = 130; bx < width - 130; bx += 7) {
    const bw = (bx % 3 === 0) ? 4 : 2;
    ctx.fillStyle = '#18181b'; ctx.fillRect(bx, y, bw, 32);
  }
  y += 64; ctx.textAlign = 'center'; ctx.fillStyle = '#71717a'; ctx.font = '16px sans-serif';
  ctx.fillText(appState.receiptFooter || '每一笔日常，都有地方安放 ♥', width / 2, y);
  const link = document.createElement('a');
  link.download = `月度手账小票_${ym}.png`; link.href = canvas.toDataURL('image/png'); link.click();
  showToast('小票图片已保存');
}

// =========================================================================
// MODALS & INTERACTIONS (WITH INTEREST SUB-TAG PICKERS)
// =========================================================================
function openGenericDialog({ title, subtitle, inputsHtml, onConfirm }) {
  document.getElementById('dialogTitle').textContent = title;
  document.getElementById('dialogSubtitle').textContent = subtitle || '';
  document.getElementById('dialogInputs').innerHTML = inputsHtml || '';
  const modal = document.getElementById('genericDialogModal');
  modal.classList.remove('hidden');
  const confirmBtn = document.getElementById('dialogConfirmBtn');
  const clone = confirmBtn.cloneNode(true);
  confirmBtn.parentNode.replaceChild(clone, confirmBtn);
  clone.addEventListener('click', async () => { if ((await onConfirm()) !== false) modal.classList.add('hidden'); });
}

function renderInterestSubPicker(wrapId, rowId, selectedVal, onPick) {
  const wrap = document.getElementById(wrapId);
  const row = document.getElementById(rowId);
  if (!wrap || !row) return;
  row.innerHTML = INTEREST_SUBTAGS.map(s => {
    const on = selectedVal === s.id;
    return `<button type="button" data-sub-pick="${s.id}" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] border border-hair transition ${on ? 'btn-primary font-medium' : 'bg-subtle ink-secondary'}">
      <span class="interest-dot" style="background:${s.color}; ${on ? 'box-shadow:0 0 0 1.5px rgba(255,255,255,0.85);' : ''}"></span>
      <span>${s.label}</span>
    </button>`;
  }).join('');
  row.querySelectorAll('button[data-sub-pick]').forEach(btn => {
    btn.addEventListener('click', () => onPick(btn.dataset.subPick));
  });
}

function openAddTxModal(presetDate) {
  const targetDate = typeof presetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(presetDate)
    ? presetDate : `${appState.currentMonth}-${String(Math.min(new Date().getDate(), 28)).padStart(2, '0')}`;
  if (isMonthLocked(targetDate.slice(0, 7))) { showToast('该月已开启对账锁，请先解锁'); return; }
  editingTxId = null; addTxType = 'expense'; addTxSelectedCat = '吃饭'; addTxSubTag = '';
  document.getElementById('addTxModalTitle').textContent = '记一笔日常';
  document.getElementById('saveTxBtn').textContent = '保存';
  document.getElementById('deleteEditingTxBtn').classList.add('hidden');
  document.getElementById('txAmountInput').value = '';
  document.getElementById('txMerchantInput').value = '';
  document.getElementById('txRawMerchantNote').classList.add('hidden');
  document.getElementById('saveAliasWrap').classList.add('hidden');
  document.getElementById('autoRuleHint').classList.add('hidden');
  const now = new Date();
  document.getElementById('txDateInput').value = targetDate;
  document.getElementById('txTimeInput').value = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  document.getElementById('txPlatformInput').value = '微信';
  updateAddTxTypeUI(); renderAddTxCategories();
  document.getElementById('addTxModal').classList.remove('hidden');
}

function openEditTxModal(txId) {
  const tx = appState.transactions.find(t => t.id === txId);
  if (!tx) return;
  if (tx.date && isMonthLocked(tx.date.slice(0, 7))) { showToast('该月已开启对账锁，请先解锁'); return; }
  editingTxId = txId; addTxType = tx.type === 'income' ? 'income' : 'expense';
  addTxSelectedCat = VALID_CATS.includes(tx.category) ? tx.category : '吃饭';
  addTxSubTag = tx.category === '兴趣' ? (tx.subTag || detectInterestSubTag(tx.merchant)) : '';
  document.getElementById('addTxModalTitle').textContent = '编辑账单明细';
  document.getElementById('saveTxBtn').textContent = '保存修改';
  document.getElementById('deleteEditingTxBtn').classList.remove('hidden');
  document.getElementById('txAmountInput').value = tx.amount;
  document.getElementById('txMerchantInput').value = tx.merchant || '';
  const rawNote = document.getElementById('txRawMerchantNote');
  if (tx.rawMerchant && tx.rawMerchant !== tx.merchant) { rawNote.textContent = `原始：${tx.rawMerchant}`; rawNote.classList.remove('hidden'); }
  else rawNote.classList.add('hidden');
  const aliasWrap = document.getElementById('saveAliasWrap');
  const baseKw = (tx.rawMerchant || tx.merchant || '').split(/[·（( _-]/)[0].trim().slice(0, 12);
  if (baseKw && !isGenericEcommerce(baseKw)) {
    aliasWrap.classList.remove('hidden');
    document.getElementById('aliasKeywordInput').value = baseKw;
    document.getElementById('saveAliasCheckbox').checked = false;
  } else aliasWrap.classList.add('hidden');
  document.getElementById('txDateInput').value = tx.date || `${appState.currentMonth}-01`;
  document.getElementById('txTimeInput').value = tx.time || '12:00';
  document.getElementById('txPlatformInput').value = ['微信', '支付宝', '银行卡', '手动'].includes(tx.platform) ? tx.platform : '手动';
  updateAddTxTypeUI(); renderAddTxCategories();
  document.getElementById('addTxModal').classList.remove('hidden');
}

function updateAddTxTypeUI() {
  const isExp = addTxType === 'expense';
  document.getElementById('typeExpenseBtn').className = isExp ? 'py-1.5 rounded-xl text-xs font-semibold btn-primary transition' : 'py-1.5 rounded-xl text-xs font-medium ink-muted transition';
  document.getElementById('typeIncomeBtn').className = isExp ? 'py-1.5 rounded-xl text-xs font-medium ink-muted transition' : 'py-1.5 rounded-xl text-xs font-semibold btn-primary transition';
  document.getElementById('txCategoryWrapper').classList.toggle('hidden', !isExp);
}

function renderAddTxCategories() {
  const grid = document.getElementById('txCategoryGrid');
  grid.innerHTML = CATEGORIES.filter(c => c.id !== '待确认').map(c =>
    `<button type="button" data-pick-cat="${c.id}" class="p-2 rounded-2xl border border-hair flex flex-col items-center gap-1 transition ${addTxSelectedCat === c.id ? 'btn-primary shadow-sm' : 'bg-subtle ink-secondary'}">${catIconHtml(c.icon, 'w-4 h-4')}<span class="text-[10px]">${c.label}</span></button>`
  ).join('');
  if (window.lucide) lucide.createIcons();
  grid.querySelectorAll('button[data-pick-cat]').forEach(btn => btn.addEventListener('click', () => {
    addTxSelectedCat = btn.dataset.pickCat;
    if (addTxSelectedCat === '兴趣' && !addTxSubTag) addTxSubTag = '书';
    renderAddTxCategories();
  }));

  const subWrap = document.getElementById('txInterestSubWrap');
  const showSub = addTxSelectedCat === '兴趣';
  subWrap.classList.toggle('hidden', !showSub);
  if (showSub) {
    renderInterestSubPicker('txInterestSubWrap', 'txInterestSubRow', addTxSubTag, (val) => {
      addTxSubTag = val;
      renderAddTxCategories();
    });
  }
}

function openRecatModal(txId) {
  const tx = appState.transactions.find(t => t.id === txId);
  if (!tx) return;
  if (tx.date && isMonthLocked(tx.date.slice(0, 7))) { showToast('该月已开启对账锁，请先解锁'); return; }
  recatTxId = txId;
  recatSelectedCat = tx.category === '待确认' ? '日用' : (VALID_CATS.includes(tx.category) ? tx.category : '日用');
  recatSubTag = recatSelectedCat === '兴趣' ? (tx.subTag || detectInterestSubTag(tx.merchant) || '书') : '';
  document.getElementById('recatTargetName').textContent = `${tx.merchant} · ¥${fmtMoney(tx.amount)}`;
  const isEcom = isGenericEcommerce(tx.merchant);
  document.getElementById('genericPlatformWarn').classList.toggle('hidden', !isEcom);
  document.getElementById('rememberRuleCheckbox').checked = !isEcom;
  document.getElementById('ruleKeywordInput').value = isEcom ? '' : (tx.merchant || '').split(/[·（( _-]/)[0].trim().slice(0, 10);
  renderRecatCategories();
  document.getElementById('recatModal').classList.remove('hidden');
}

function renderRecatCategories() {
  const grid = document.getElementById('recatCategoryGrid');
  grid.innerHTML = CATEGORIES.filter(c => c.id !== '待确认').map(c =>
    `<button type="button" data-recat-pick="${c.id}" class="p-2 rounded-2xl border border-hair flex flex-col items-center gap-1 transition ${recatSelectedCat === c.id ? 'btn-primary shadow-sm' : 'bg-subtle ink-secondary'}">${catIconHtml(c.icon, 'w-4 h-4')}<span class="text-[10px]">${c.label}</span></button>`
  ).join('');
  if (window.lucide) lucide.createIcons();
  grid.querySelectorAll('button[data-recat-pick]').forEach(btn => btn.addEventListener('click', () => {
    recatSelectedCat = btn.dataset.recatPick;
    if (recatSelectedCat === '兴趣' && !recatSubTag) recatSubTag = '书';
    renderRecatCategories();
  }));

  const subWrap = document.getElementById('recatInterestSubWrap');
  const showSub = recatSelectedCat === '兴趣';
  subWrap.classList.toggle('hidden', !showSub);
  if (showSub) {
    renderInterestSubPicker('recatInterestSubWrap', 'recatInterestSubRow', recatSubTag, (val) => {
      recatSubTag = val;
      renderRecatCategories();
    });
  }
}

function promptGoalAmount(goalId, sign) {
  const goal = appState.savingsGoals.find(g => g.id === goalId);
  if (!goal) return;
  openGenericDialog({
    title: sign > 0 ? `存入「${goal.name}」` : `从「${goal.name}」取出`,
    subtitle: '手动存取，不重复计入日常消费',
    inputsHtml: `<input id="dlgGoalAmt" type="number" step="0.01" min="0" placeholder="金额 (元)" class="w-full px-3 py-2 text-sm rounded-2xl ins-input" />`,
    onConfirm: async () => {
      const val = parseFloat(document.getElementById('dlgGoalAmt').value);
      if (!val || val <= 0) { showToast('请输入有效金额'); return false; }
      goal.current = Math.max(0, +(goal.current + sign * val).toFixed(2));
      await saveState(); showToast(sign > 0 ? `已存入 ¥${fmtMoney(val)}` : `已取出 ¥${fmtMoney(val)}`); renderAll();
    }
  });
}

// =========================================================================
// IMPORT, AI, THEME EXPORT & GITHUB SYNC HANDLERS
// =========================================================================
async function finishImportedBundle(result) {
  const adaptBox = document.getElementById('adaptiveHeaderBox');
  if (result.error === 'UNKNOWN_HEADER') {
    pendingUnknownRows = result.rawRows; pendingUnknownPlatform = result.platformHint || '自定义表格';
    adaptBox.classList.remove('hidden'); showToast('未识别表头，可点「AI 识别表头」'); return;
  }
  adaptBox.classList.add('hidden');
  if (result.error) { showToast(result.error); return; }
  const unlocked = (result.allImported || []).filter(tx => !(tx.date && isMonthLocked(tx.date.slice(0, 7))));
  if (unlocked.length === 0) { showToast('所选月份已锁定或无有效流水'); return; }
  let deduped = 0;
  for (const tx of unlocked) { if (markDuplicateAgainstExisting(tx, appState.transactions)) deduped++; }
  appState.transactions.unshift(...unlocked);
  const latestDate = unlocked[0].date;
  if (latestDate && /^\d{4}-\d{2}/.test(latestDate)) appState.currentMonth = latestDate.slice(0, 7);
  await saveState();
  const activeAdded = unlocked.filter(x => x.status === 'active' && x.type === 'expense').length;
  showToast(`导入 ${activeAdded} 笔有效支出${deduped > 0 ? ` · 去重 ${deduped} 笔` : ''}`);
  renderAll();
}

async function handleBillFile(file) {
  if (!file) return;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.zip')) {
    pendingEncryptedFile = file; pendingEncryptedType = 'zip';
    document.getElementById('pwdModalTitle').textContent = '输入压缩包解压密码';
    document.getElementById('zipFileNameLabel').textContent = file.name;
    document.getElementById('zipPwdInput').value = ''; document.getElementById('zipPwdError').classList.add('hidden');
    document.getElementById('zipPwdModal').classList.remove('hidden'); return;
  }
  if (lower.endsWith('.pdf')) {
    try { await finishImportedBundle(await parseBankPdfToTransactions(new Uint8Array(await file.arrayBuffer()))); }
    catch (err) {
      if (err && (err.name === 'PasswordException' || String(err.message || '').toLowerCase().includes('password'))) {
        pendingEncryptedFile = file; pendingEncryptedType = 'pdf';
        document.getElementById('pwdModalTitle').textContent = '输入银行 PDF 密码';
        document.getElementById('zipFileNameLabel').textContent = file.name;
        document.getElementById('zipPwdInput').value = ''; document.getElementById('zipPwdError').classList.add('hidden');
        document.getElementById('zipPwdModal').classList.remove('hidden');
      } else showToast(err?.message || 'PDF 解析失败');
    }
    return;
  }
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    const rows = (lower.endsWith('.xlsx') || lower.endsWith('.xls')) ? parseXlsxBytesToRows(buf) : parseCsvToRows(decodeBufferAuto(buf));
    await finishImportedBundle(parseAndCleanBillRows(rows, file.name.includes('支付宝') ? '支付宝' : '微信'));
  } catch (err) { showToast(err?.message || '读取文件失败'); }
}

async function extractZipAndImport(file, password) {
  const errEl = document.getElementById('zipPwdError'); errEl.classList.add('hidden');
  try {
    const reader = new zip.ZipReader(new zip.BlobReader(file), { password: password || undefined });
    const entries = await reader.getEntries();
    const billEntry = entries.find(e => !e.directory && /\.(xlsx|xls|csv)$/i.test(e.filename));
    if (!billEntry) { await reader.close(); errEl.textContent = '包内未找到 .xlsx 或 .csv'; errEl.classList.remove('hidden'); return; }
    const uint8 = await billEntry.getData(new zip.Uint8ArrayWriter(), { password: password || undefined });
    await reader.close();
    document.getElementById('zipPwdModal').classList.add('hidden');
    const rows = /\.xlsx?$/i.test(billEntry.filename) ? parseXlsxBytesToRows(uint8) : parseCsvToRows(decodeBufferAuto(uint8));
    await finishImportedBundle(parseAndCleanBillRows(rows, billEntry.filename.includes('支付宝') ? '支付宝' : '微信'));
  } catch (_) { errEl.textContent = '密码不正确，请重试'; errEl.classList.remove('hidden'); }
}

async function handleOrderXlsxFile(file) {
  if (!file) return;
  const box = document.getElementById('orderMatchStatusBox'); box.classList.remove('hidden'); box.textContent = '正在解析电商明细...';
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    const rows = /\.csv$/i.test(file.name) ? parseCsvToRows(decodeBufferAuto(buf)) : parseXlsxBytesToRows(buf);
    let hIdx = rows.findIndex((r, i) => i < 20 && (r.join(',').includes('商品名称') || r.join(',').includes('商品标题') || r.join(',').includes('商品')) && (r.join(',').includes('实付') || r.join(',').includes('金额')));
    if (hIdx === -1) { box.textContent = '未识别电商明细表头（需含商品名称与实付金额列）'; return; }
    const headers = rows[hIdx].map(h => String(h || '').trim());
    const idxTime = headers.findIndex(h => h.includes('提交时间') || h.includes('下单时间') || h.includes('时间'));
    const idxStatus = headers.findIndex(h => h.includes('状态'));
    const idxShop = headers.findIndex(h => h.includes('店铺'));
    const idxTitle = headers.findIndex(h => h.includes('商品名称') || h.includes('商品标题') || h === '商品');
    const idxSpec = headers.findIndex(h => h.includes('型号') || h.includes('款式') || h.includes('规格'));
    const idxPaid = headers.findIndex(h => h.includes('实付'));
    const idxAmt = idxPaid >= 0 ? idxPaid : headers.findIndex(h => h.includes('金额'));

    const validOrders = [];
    for (let i = hIdx + 1; i < rows.length; i++) {
      const cols = rows[i]; if (!cols || cols.length < 3) continue;
      const status = idxStatus >= 0 ? String(cols[idxStatus] || '') : '';
      if (status && /(交易关闭|已取消|已退款|退款成功|待付款|未付款)/.test(status)) continue;
      const amount = Math.abs(parseFloat(String(cols[idxAmt] || '').replace(/[¥￥,\s元]/g, '')));
      const titleRaw = idxTitle >= 0 ? String(cols[idxTitle] || '').trim() : '';
      if (!amount || isNaN(amount) || !titleRaw) continue;
      let displayTitle = cleanSafeTitleNoise(titleRaw);
      const spec = idxSpec >= 0 ? String(cols[idxSpec] || '').trim() : '';
      if (spec && spec.length <= 12 && !displayTitle.includes(spec)) displayTitle = `${displayTitle} (${spec})`;
      const dt = idxTime >= 0 ? normalizeBillDateTime(cols[idxTime]) : null;
      validOrders.push({ date: dt ? dt.datePart : null, amount, title: displayTitle.slice(0, 34), shop: idxShop >= 0 ? cols[idxShop] : '' });
    }
    const { matchedCount, reclassifiedCount } = applyOrderItemsToLedger(validOrders);
    await saveState();
    box.textContent = `解析 ${validOrders.length} 笔有效单，成功对碰 ${matchedCount} 笔（更新分类 ${reclassifiedCount} 笔）。`;
    showToast(`明细对碰成功 ${matchedCount} 笔`); renderAll();
  } catch (err) { box.textContent = `解析失败：${err.message}`; }
}

async function runOrderTextMatch() {
  const raw = document.getElementById('orderMatchInput').value.trim();
  if (!raw) { showToast('请先粘贴订单文字'); return; }
  const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
  const blocks = []; let cur = '';
  for (const line of lines) {
    if ((/^20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}/.test(line) || /^订单号/.test(line)) && cur) { blocks.push(cur); cur = line; }
    else cur = cur ? `${cur} ${line}` : line;
  }
  if (cur) blocks.push(cur);
  const parsedOrders = [];
  for (const block of blocks) {
    const dm = block.match(/(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})/);
    const dateStr = dm ? `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}` : null;
    const amts = [...block.matchAll(/[¥￥]\s*(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*元/g)].map(m => parseFloat(m[1] || m[2])).filter(v => v > 0);
    const fallback = amts.length ? amts : [...block.matchAll(/(?<!\d)(\d+\.\d{2})(?!\d)/g)].map(m => parseFloat(m[1])).filter(v => v > 0);
    if (!fallback.length) continue;
    const title = block.replace(/20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?/g, '').replace(/(?:交易成功|交易完成|已签收|实付款|实付|合计|运费)/g, '').replace(/[¥￥]\s*\d+(?:\.\d{1,2})?/g, '').replace(/\d+(?:\.\d{1,2})?\s*元/g, '').replace(/\s+/g, ' ').trim().slice(0, 34);
    if (title) parsedOrders.push({ date: dateStr, amount: fallback[0], title });
  }
  const { matchedCount } = applyOrderItemsToLedger(parsedOrders);
  if (matchedCount > 0) { await saveState(); document.getElementById('orderMatchInput').value = ''; showToast(`对碰成功 ${matchedCount} 笔`); renderAll(); }
  else showToast('未匹配到相同金额的账单');
}

async function runOrderScreenshotAiMatch(files) {
  const box = document.getElementById('orderMatchStatusBox'); box.classList.remove('hidden');
  const cfg = getLiveAiConfig(); const endpoint = buildChatCompletionsUrl(cfg.baseUrl);
  if (!endpoint || !cfg.apiKey) { box.textContent = '请先在 AI 标签页填写支持看图模型的 API 地址和 Key'; return; }
  box.textContent = `正在识别 ${files.length} 张截图...`;
  try {
    const parts = [{ type: 'text', text: `提取截图中每笔已付款订单，提炼 4~14 字商品名并归入 [${VALID_CATS.join(',')}]（如归入“兴趣”可附 subTag: 书/游戏/周边），只返回纯 JSON：{"orders":[{"date":"2026-11-07","amount":54.58,"title":"珂润保湿面霜","category":"护肤"}]}` }];
    for (const f of Array.from(files).slice(0, 4)) parts.push({ type: 'image_url', image_url: { url: await compressImageFile(f, 1280) } });
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.apiKey.trim()}` }, body: JSON.stringify({ model: cfg.model, temperature: 0.1, messages: [{ role: 'user', content: parts }] }) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = (await res.json())?.choices?.[0]?.message?.content || '';
    const jm = text.match(/\{[\s\S]*\}/); if (!jm) throw new Error('未返回 JSON');
    const orders = Array.isArray(JSON.parse(jm[0]).orders) ? JSON.parse(jm[0]).orders : [];
    const { matchedCount } = applyOrderItemsToLedger(orders);
    await saveState(); box.textContent = `识别 ${orders.length} 笔，对碰回填 ${matchedCount} 笔。`; showToast(`截图对碰 ${matchedCount} 笔`); renderAll();
  } catch (err) { box.textContent = `识别失败：${err.message}`; }
}

async function fetchAiModelList() {
  const cfg = getLiveAiConfig();
  if (!cfg.baseUrl || !cfg.apiKey) { showToast('请先填写 API 地址和 Key'); return; }
  const btn = document.getElementById('fetchAiModelsBtn'); btn.textContent = '...';
  try {
    const base = cfg.baseUrl.replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
    const res = await fetch(base.endsWith('/models') ? base : `${base}/models`, { headers: { 'Authorization': `Bearer ${cfg.apiKey}` } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const ids = (Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : [])).map(m => typeof m === 'string' ? m : m.id).filter(Boolean).map(id => id.replace(/^models\//i, '')).sort();
    if (!ids.length) throw new Error('无模型返回');
    const sel = document.getElementById('aiModelSelect');
    sel.innerHTML = `<option value="">选择模型 (${ids.length} 个)</option>` + ids.map(id => `<option value="${escapeHtml(id)}">${escapeHtml(id)}</option>`).join('');
    sel.classList.remove('hidden'); showToast(`拉取到 ${ids.length} 个模型`);
  } catch (err) { showToast(`拉取失败：${err.message}`); } finally { btn.textContent = '拉取'; }
}

async function runAiSmartOrganizeMonth() {
  if (isMonthLocked(appState.currentMonth)) { showToast('本月已锁定，请先解锁'); return; }
  const sum = getMonthSummary(appState.currentMonth);
  const targets = sum.expenses.filter(t => {
    const m = String(t.merchant || '');
    if (/小红书订单|订单[:：\s]*[A-Za-z0-9_-]{8,}/.test(m)) return false;
    if (isGenericEcommerce(m) && m.length < 18) return false;
    return t.category === '待确认' || m.length > 14 || m.includes('·') || m.includes('【');
  }).slice(0, 40);
  if (!targets.length) { showToast('本月账单已经很清爽'); return; }

  const box = document.getElementById('aiStatusBox'); box.classList.remove('hidden'); box.textContent = `正在整理 ${targets.length} 笔账单...`;
  const desensitize = appState.aiConfig?.desensitize !== false;
  const lines = targets.map((t, i) => `${i + 1}. [${t.category}] ${desensitize ? desensitizeMerchant(t.merchant) : t.merchant} | ¥${t.amount.toFixed(2)}`).join('\n');
  const sys = `你是记账整理助手，分类仅限：${VALID_CATS.join('、')}（奶茶/甜品/炸鸡归“零食”；书/游戏/周边归“兴趣”并附 subTag）。1.仅对冗长商品名精简为4~12字（绝不缩写陌生收款公司如“迈乐加餐厅食品有限公司”）；2.对字面明确的[待确认]补全分类；3.提炼2~6条非泛电商关键词规则。只返回纯 JSON：{"updates":[{"idx":1,"title":"精简标题","category":"护肤","subTag":""}],"new_rules":[{"keyword":"珂润","category":"护肤"}]}`;
  try {
    const reply = await callUserAiApi(sys, lines);
    const jm = reply.match(/\{[\s\S]*\}/); if (!jm) throw new Error('非标准 JSON');
    const parsed = JSON.parse(jm[0]);
    const updates = (parsed.updates || []).filter(u => { const tx = targets[Number(u.idx) - 1]; return tx && ((u.title && u.title !== tx.merchant) || (VALID_CATS.includes(u.category) && tx.category === '待确认')); });
    const newRules = (parsed.new_rules || []).filter(r => r.keyword && VALID_CATS.includes(r.category) && !isGenericEcommerce(r.keyword));
    box.innerHTML = `<div class="font-medium ink-primary">建议更新 ${updates.length} 笔 · 新增 ${newRules.length} 条规则</div>
      <div class="max-h-32 overflow-y-auto space-y-1 text-[11px]">${updates.slice(0, 10).map(u => `<div>· ${escapeHtml(targets[u.idx - 1].merchant.slice(0, 14))} → <b>${escapeHtml(u.title || targets[u.idx - 1].merchant)}</b></div>`).join('') || '无变动'}</div>
      <button id="applyAiOrganizeBtn" type="button" class="w-full py-2 rounded-xl btn-primary text-xs font-medium">确认采纳</button>`;
    document.getElementById('applyAiOrganizeBtn').addEventListener('click', async () => {
      for (const u of updates) {
        const tx = targets[u.idx - 1]; if (!tx) continue;
        if (u.title && u.title !== tx.merchant) { if (!tx.rawMerchant) tx.rawMerchant = tx.merchant; tx.merchant = u.title; }
        if (VALID_CATS.includes(u.category) && tx.category === '待确认') {
          tx.category = u.category;
          tx.subTag = u.category === '兴趣' ? (INTEREST_SUBTAG_MAP[u.subTag] ? u.subTag : detectInterestSubTag(tx.merchant)) : '';
          tx.catSource = 'AI 整理';
        }
      }
      for (const r of newRules) {
        if (!appState.rules.some(ex => ex.keyword.toLowerCase() === r.keyword.toLowerCase())) appState.rules.unshift({ id: 'aio_' + Date.now() + Math.random().toString(36).slice(2, 5), keyword: r.keyword, category: r.category, source: 'user' });
      }
      await saveState(); box.classList.add('hidden'); showToast(`已采纳 ${updates.length} 笔整理`); renderAll();
    });
  } catch (err) { box.textContent = `调用失败：${err.message}`; }
}

async function runAiAdaptiveHeaderImport() {
  if (!pendingUnknownRows) return;
  const desc = document.getElementById('adaptiveHeaderDesc'); desc.textContent = 'AI 识别表头中...';
  const sample = pendingUnknownRows.slice(0, 8).map((r, i) => `Row ${i}: ${r.map(c => desensitizeMerchant(c)).join(' | ')}`).join('\n');
  const sys = `识别表头行(headerRowIndex)及各列索引(0开始，无填-1)。只返回纯 JSON：{"headerRowIndex":0,"dateCol":0,"merchantCol":1,"itemCol":-1,"expenseCol":-1,"incomeCol":-1,"amountCol":2,"inOutCol":-1,"platform":"银行"}`;
  try {
    const reply = await callUserAiApi(sys, sample);
    const jm = reply.match(/\{[\s\S]*\}/); if (!jm) throw new Error('非 JSON');
    const schema = JSON.parse(jm[0]);
    schema.signature = (pendingUnknownRows[Number(schema.headerRowIndex || 0)] || []).join('|').slice(0, 60);
    appState.customImportSchemas.unshift(schema);
    const res = parseRowsWithSchema(pendingUnknownRows, schema, schema.platform || pendingUnknownPlatform);
    pendingUnknownRows = null; document.getElementById('adaptiveHeaderBox').classList.add('hidden');
    await finishImportedBundle(res);
  } catch (err) { desc.textContent = `识别失败：${err.message}`; }
}

async function getExportableThemeCss() {
  if (appState.activeThemeCss && appState.activeThemeCss.trim()) return appState.activeThemeCss;
  const inlineBase = document.getElementById('baseThemeStyle');
  if (inlineBase && inlineBase.textContent.trim()) return inlineBase.textContent;
  try {
    const res = await fetch('./theme.css');
    if (res.ok) return await res.text();
  } catch (_) {}
  return `:root {\n  --bg-outer: #ededf1;\n  --bg-paper: #ffffff;\n  --pink-accent: #d4a3b5;\n  --pink-deep: #a87487;\n  --btn-primary-bg: #18181b;\n}\n`;
}

async function syncWithGithub(dir) {
  const repo = document.getElementById('ghRepoInput').value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  const file = document.getElementById('ghFileInput').value.trim() || 'ledger_backup.json';
  const token = document.getElementById('ghTokenInput').value.trim();
  const st = document.getElementById('ghSyncStatus'); st.classList.remove('hidden');
  if (!repo || !token) { st.textContent = '请填写 owner/repo 和 Token'; return; }
  appState.ghSync = { repo, file, token }; await saveState();
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${encodeURIComponent(file)}`;
  const headers = { 'Authorization': `Bearer ${token}`, 'Accept': 'application/vnd.github+json' };
  try {
    if (dir === 'push') {
      st.textContent = '正在上传...';
      let sha; const check = await fetch(apiUrl, { headers }); if (check.ok) sha = (await check.json()).sha;
      const b64 = btoa(unescape(encodeURIComponent(JSON.stringify({ ...appState, ghSync: { repo, file, token: '' } }, null, 2))));
      const put = await fetch(apiUrl, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ message: `sync ${new Date().toISOString().slice(0, 16)}`, content: b64, sha }) });
      if (!put.ok) throw new Error(`HTTP ${put.status}`);
      st.textContent = `已上传至 ${repo}/${file}`; showToast('已同步到 GitHub');
    } else {
      st.textContent = '正在拉取...';
      const get = await fetch(apiUrl, { headers }); if (!get.ok) throw new Error(`HTTP ${get.status}`);
      const parsed = JSON.parse(decodeURIComponent(escape(atob(((await get.json()).content || '').replace(/\n/g, '')))));
      if (!Array.isArray(parsed.transactions)) throw new Error('JSON 无效');
      appState = { ...createCleanState(), ...parsed, ghSync: { repo, file, token } };
      migrateLegacyState(appState);
      await saveState(); st.textContent = `已恢复 ${appState.transactions.length} 笔`; showToast('已从 GitHub 恢复'); renderAll();
    }
  } catch (err) { st.textContent = `同步失败：${err.message}`; }
}

// =========================================================================
// EVENT BINDINGS & BOOT
// =========================================================================
function bindEvents() {
  document.querySelectorAll('.nav-btn').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.nav)));
  document.querySelectorAll('[data-imp-tab]').forEach(btn => btn.addEventListener('click', () => switchImportSubTab(btn.dataset.impTab)));

  document.getElementById('prevMonthBtn').addEventListener('click', () => { appState.currentMonth = shiftMonth(appState.currentMonth, -1); saveState(); renderAll(); });
  document.getElementById('nextMonthBtn').addEventListener('click', () => { appState.currentMonth = shiftMonth(appState.currentMonth, 1); saveState(); renderAll(); });

  document.getElementById('toggleThemeBtn').addEventListener('click', async () => {
    appState.themeMode = appState.themeMode === 'dark' ? 'light' : 'dark';
    await saveState(); renderAll();
  });

  document.getElementById('toggleMonthLockBtn').addEventListener('click', async () => {
    const ym = appState.currentMonth;
    if (!Array.isArray(appState.lockedMonths)) appState.lockedMonths = [];
    if (isMonthLocked(ym)) { appState.lockedMonths = appState.lockedMonths.filter(m => m !== ym); showToast(`已解锁 ${formatMonthCN(ym)}`); }
    else { appState.lockedMonths.push(ym); showToast(`已锁定 ${formatMonthCN(ym)} 对账`); }
    await saveState(); renderAll();
  });

  // Clickable Avatar Replacement & Reset
  document.getElementById('avatarUploadInput').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      appState.customAvatar = await compressImageFile(f, 360);
      await saveState();
      applyThemeAndBackground();
      showToast('头像已更换');
    } catch (_) { showToast('读取头像失败'); }
    e.target.value = '';
  });
  document.getElementById('resetAvatarBtn').addEventListener('click', async () => {
    appState.customAvatar = '';
    await saveState();
    applyThemeAndBackground();
    showToast('已恢复默认小猫头像');
  });

  // Twin Square Cards: Budget & Mood Quote Editors
  document.getElementById('editBudgetBtn').addEventListener('click', () => openGenericDialog({
    title: '调整月度预算', subtitle: '设置每月的舒适消费上限',
    inputsHtml: `<input id="dlgBudgetInp" type="number" min="100" step="100" value="${appState.monthlyBudget}" class="w-full px-3 py-2 text-sm rounded-2xl ins-input" />`,
    onConfirm: async () => { const v = parseFloat(document.getElementById('dlgBudgetInp').value); if (!v || v <= 0) return false; appState.monthlyBudget = v; await saveState(); renderLedgerView(); }
  }));

  document.getElementById('editMoodQuoteBtn').addEventListener('click', () => openGenericDialog({
    title: '自定义首页寄语', subtitle: '写一句想每天看到的话',
    inputsHtml: `<input id="dlgMoodInp" type="text" value="${escapeHtml(appState.moodQuote || '')}" class="w-full px-3 py-2 text-xs rounded-2xl ins-input" />`,
    onConfirm: async () => { appState.moodQuote = document.getElementById('dlgMoodInp').value.trim() || '把每一笔日常收好'; await saveState(); renderLedgerView(); }
  }));

  // Search, Sort & Calendar/List
  document.getElementById('ledgerSearchInput').addEventListener('input', (e) => { searchKeyword = e.target.value; renderLedgerView(); if (window.lucide) lucide.createIcons(); });
  document.getElementById('toggleSortBtn').addEventListener('click', () => { ledgerSortBy = ledgerSortBy === 'time' ? 'amount' : 'time'; renderLedgerView(); if (window.lucide) lucide.createIcons(); });
  document.getElementById('viewModeCalBtn').addEventListener('click', () => { ledgerViewMode = 'calendar'; renderLedgerView(); if (window.lucide) lucide.createIcons(); });
  document.getElementById('viewModeListBtn').addEventListener('click', () => { ledgerViewMode = 'list'; renderLedgerView(); if (window.lucide) lucide.createIcons(); });

  // Add / Edit Transaction Modal
  document.getElementById('openAddTxBtn').addEventListener('click', () => openAddTxModal());
  document.getElementById('closeAddTxBtn').addEventListener('click', () => document.getElementById('addTxModal').classList.add('hidden'));
  document.getElementById('typeExpenseBtn').addEventListener('click', () => { addTxType = 'expense'; updateAddTxTypeUI(); });
  document.getElementById('typeIncomeBtn').addEventListener('click', () => { addTxType = 'income'; updateAddTxTypeUI(); });
  document.getElementById('txMerchantInput').addEventListener('input', (e) => {
    if (addTxType !== 'expense') return;
    const m = matchCategorySmart(e.target.value);
    const hint = document.getElementById('autoRuleHint');
    if (m.matchedRule) {
      addTxSelectedCat = m.category;
      if (m.category === '兴趣') addTxSubTag = m.subTag || addTxSubTag || '书';
      renderAddTxCategories();
      hint.textContent = `命中规则 → ${m.category}${m.subTag ? ' · ' + m.subTag : ''}`;
      hint.classList.remove('hidden');
    } else hint.classList.add('hidden');
  });
  document.getElementById('deleteEditingTxBtn').addEventListener('click', async () => {
    if (!editingTxId) return;
    const res = softDeleteTransaction(editingTxId);
    if (!res.ok) { showToast(res.reason); return; }
    editingTxId = null; await saveState(); document.getElementById('addTxModal').classList.add('hidden'); showToast('已移入回收站'); renderAll();
  });
  document.getElementById('saveTxBtn').addEventListener('click', async () => {
    const amt = parseFloat(document.getElementById('txAmountInput').value);
    if (!amt || amt <= 0) { showToast('请输入金额'); return; }
    const merchant = document.getElementById('txMerchantInput').value.trim();
    const date = document.getElementById('txDateInput').value || `${appState.currentMonth}-01`;
    const time = document.getElementById('txTimeInput').value || '12:00';
    const platform = document.getElementById('txPlatformInput').value;
    const finalSubTag = (addTxType === 'expense' && addTxSelectedCat === '兴趣') ? (addTxSubTag || '书') : '';
    if (editingTxId) {
      const tx = appState.transactions.find(t => t.id === editingTxId);
      if (tx) {
        const newName = merchant || (addTxType === 'income' ? '日常收入' : addTxSelectedCat);
        if (!tx.rawMerchant && tx.merchant !== newName) tx.rawMerchant = tx.merchant;
        tx.type = addTxType; tx.amount = +amt.toFixed(2); tx.merchant = newName;
        tx.category = addTxType === 'income' ? '收入' : addTxSelectedCat;
        tx.subTag = finalSubTag;
        tx.date = date; tx.time = time; tx.platform = platform; tx.catSource = '手动修改';
        const saveAlias = document.getElementById('saveAliasCheckbox').checked;
        const aliasKw = document.getElementById('aliasKeywordInput').value.trim();
        if (saveAlias && aliasKw && !isGenericEcommerce(aliasKw)) {
          if (!Array.isArray(appState.aliases)) appState.aliases = [];
          const ex = appState.aliases.find(a => a.keyword.toLowerCase() === aliasKw.toLowerCase());
          if (ex) ex.alias = newName; else appState.aliases.unshift({ id: 'al_' + Date.now(), keyword: aliasKw, alias: newName });
          appState.transactions.forEach(item => { if (item.id !== tx.id && (item.rawMerchant || item.merchant || '').toLowerCase().includes(aliasKw.toLowerCase())) { if (!item.rawMerchant) item.rawMerchant = item.merchant; item.merchant = newName; } });
        }
      }
      editingTxId = null; appState.currentMonth = date.slice(0, 7); await saveState(); document.getElementById('addTxModal').classList.add('hidden'); showToast('已更新'); renderAll(); return;
    }
    appState.transactions.unshift({
      id: 'tx_' + Date.now(), date, time, type: addTxType, amount: +amt.toFixed(2), originalAmount: +amt.toFixed(2), refundOffset: 0,
      merchant: merchant || (addTxType === 'income' ? '日常收入' : addTxSelectedCat),
      category: addTxType === 'income' ? '收入' : addTxSelectedCat,
      subTag: finalSubTag,
      catSource: '手动记账', platform, status: 'active'
    });
    appState.currentMonth = date.slice(0, 7); await saveState(); document.getElementById('addTxModal').classList.add('hidden'); showToast('已保存'); renderAll();
  });

  // Recat Modal
  document.getElementById('closeRecatBtn').addEventListener('click', () => document.getElementById('recatModal').classList.add('hidden'));
  document.getElementById('switchToFullEditBtn').addEventListener('click', () => { const id = recatTxId; document.getElementById('recatModal').classList.add('hidden'); if (id) openEditTxModal(id); });
  document.getElementById('deleteTxFromModalBtn').addEventListener('click', async () => {
    const res = softDeleteTransaction(recatTxId); if (!res.ok) { showToast(res.reason); return; }
    await saveState(); document.getElementById('recatModal').classList.add('hidden'); showToast('已移入回收站'); renderAll();
  });
  document.getElementById('confirmRecatBtn').addEventListener('click', async () => {
    const tx = appState.transactions.find(t => t.id === recatTxId); if (!tx) return;
    tx.category = recatSelectedCat;
    tx.subTag = recatSelectedCat === '兴趣' ? (recatSubTag || '书') : '';
    tx.catSource = '手动修改';
    const kw = document.getElementById('ruleKeywordInput').value.trim();
    if (document.getElementById('rememberRuleCheckbox').checked && kw && !isGenericEcommerce(kw)) {
      const ex = appState.rules.find(r => r.keyword.toLowerCase() === kw.toLowerCase());
      if (ex) { ex.category = recatSelectedCat; ex.source = 'user'; }
      else appState.rules.unshift({ id: 'ru_' + Date.now(), keyword: kw, category: recatSelectedCat, source: 'user' });
      appState.transactions.forEach(item => {
        if (item.id !== tx.id && item.status === 'active' && item.type === 'expense' && item.merchant.toLowerCase().includes(kw.toLowerCase())) {
          item.category = recatSelectedCat;
          if (recatSelectedCat === '兴趣') item.subTag = recatSubTag || detectInterestSubTag(item.merchant);
          item.catSource = '用户规则';
        }
      });
    }
    await saveState(); document.getElementById('recatModal').classList.add('hidden'); showToast(`已归入「${recatSelectedCat}${tx.subTag ? '·' + tx.subTag : ''}」`); renderAll();
  });

  // Import / Rules / Triage / AI
  document.getElementById('billFileInput').addEventListener('change', (e) => { if (e.target.files?.[0]) handleBillFile(e.target.files[0]); e.target.value = ''; });
  document.getElementById('rescanPendingBtn').addEventListener('click', async () => { const n = rescanPendingTransactions(); await saveState(); showToast(n > 0 ? `自动归类/清洗 ${n} 笔` : '无可自动处理项'); renderAll(); });
  document.getElementById('runCrossDedupeBtn').addEventListener('click', async () => { const n = runRetroactiveCrossDedupe(); await saveState(); showToast(n > 0 ? `拦截 ${n} 笔重复/互转` : '未发现重复流水'); renderAll(); });
  document.getElementById('toggleFilteredListBtn').addEventListener('click', () => { document.getElementById('filteredItemsList').classList.toggle('hidden'); document.getElementById('filteredChevron').classList.toggle('rotate-180'); });
  document.getElementById('addRuleBtn').addEventListener('click', async () => {
    const kw = document.getElementById('newRuleKeyword').value.trim(); const cat = document.getElementById('newRuleCategory').value;
    if (!kw) return;
    appState.rules.unshift({ id: 'ru_' + Date.now(), keyword: kw, category: cat, source: 'user' });
    document.getElementById('newRuleKeyword').value = ''; await saveState(); renderImportView(); showToast(`已添加「${kw}」`);
  });
  document.getElementById('toggleTriageAccordionBtn').addEventListener('click', () => { document.getElementById('triageAccordionBody').classList.toggle('hidden'); document.getElementById('triageChevron').classList.toggle('rotate-180'); });
  document.getElementById('bulkSmallDailyBtn').addEventListener('click', async () => {
    let c = 0; appState.transactions.forEach(t => { if (t.date?.startsWith(appState.currentMonth) && t.status === 'active' && t.type === 'expense' && t.category === '待确认' && t.amount <= 50) { t.category = '日用'; t.catSource = '小额兜底'; c++; } });
    if (c > 0) { await saveState(); showToast(`已归类 ${c} 笔至「日用」`); renderAll(); }
  });
  document.getElementById('runOrderMatchBtn').addEventListener('click', runOrderTextMatch);
  document.getElementById('orderXlsxInput').addEventListener('change', (e) => { if (e.target.files?.[0]) handleOrderXlsxFile(e.target.files[0]); e.target.value = ''; });
  document.getElementById('orderScreenshotInput').addEventListener('change', (e) => { if (e.target.files?.length) runOrderScreenshotAiMatch(e.target.files); e.target.value = ''; });
  document.getElementById('runAiHeaderMapBtn').addEventListener('click', runAiAdaptiveHeaderImport);

  document.getElementById('toggleApiKeyVisBtn').addEventListener('click', () => { const i = document.getElementById('aiApiKeyInput'); i.type = i.type === 'password' ? 'text' : 'password'; });
  document.getElementById('fetchAiModelsBtn').addEventListener('click', fetchAiModelList);
  document.getElementById('aiModelSelect').addEventListener('change', async (e) => { if (e.target.value) { const id = e.target.value.replace(/^models\//i, ''); document.getElementById('aiModelInput').value = id; appState.aiConfig.model = id; await saveState(); showToast(`已切换：${id}`); } });
  document.getElementById('saveAiConfigBtn').addEventListener('click', async () => {
    appState.aiConfig = { baseUrl: document.getElementById('aiBaseUrlInput').value.trim(), apiKey: document.getElementById('aiApiKeyInput').value.trim(), model: (document.getElementById('aiModelInput').value.trim() || 'gemini-2.5-flash').replace(/^models\//i, ''), desensitize: document.getElementById('aiDesensitizeToggle').checked };
    appState.privacyKeywords = (document.getElementById('privacyKeywordsInput').value || '').split(/[,，、\n]/).map(w => w.trim()).filter(Boolean);
    await saveState(); showToast('配置已保存'); renderImportView();
  });
  document.getElementById('aiSmartOrganizeBtn').addEventListener('click', runAiSmartOrganizeMonth);
  document.getElementById('toggleManualLlmBtn').addEventListener('click', () => { document.getElementById('manualLlmPanel').classList.toggle('hidden'); document.getElementById('manualLlmChevron').classList.toggle('rotate-180'); });
  document.getElementById('copyDesensitizedPromptBtn').addEventListener('click', () => {
    const pending = getMonthSummary(appState.currentMonth).expenses.filter(t => t.category === '待确认');
    if (!pending.length) { showToast('无待确认项'); return; }
    copyToClipboard(`归类到 [${VALID_CATS.join(',')}]，只返回 JSON {"1":"分类"}：\n\n` + pending.map((t, i) => `${i + 1}. ${desensitizeMerchant(t.merchant)} | ¥${t.amount.toFixed(2)}`).join('\n'));
  });
  document.getElementById('applyLlmResultBtn').addEventListener('click', async () => {
    try {
      const m = document.getElementById('llmJsonInput').value.match(/\{[\s\S]*\}/);
      const parsed = JSON.parse(m ? m[0] : document.getElementById('llmJsonInput').value);
      const pending = getMonthSummary(appState.currentMonth).expenses.filter(t => t.category === '待确认');
      let c = 0; pending.forEach((t, i) => {
        const cat = parsed[String(i + 1)];
        if (VALID_CATS.includes(cat)) {
          t.category = cat;
          t.subTag = cat === '兴趣' ? detectInterestSubTag(t.merchant) : '';
          t.catSource = 'AI回填';
          c++;
        }
      });
      await saveState(); document.getElementById('llmJsonInput').value = ''; showToast(`回填 ${c} 笔`); renderAll();
    } catch (_) { showToast('JSON 格式错误'); }
  });

  // Reports (Period + Expense/Income Switch)
  document.getElementById('trendCategorySelect').addEventListener('change', renderReportsView);
  document.getElementById('reportModeMonthBtn').addEventListener('click', () => { reportMode = 'month'; renderReportsView(); if (window.lucide) lucide.createIcons(); });
  document.getElementById('reportModeYearBtn').addEventListener('click', () => { reportMode = 'year'; reportYear = Number(appState.currentMonth.slice(0, 4)) || new Date().getFullYear(); renderReportsView(); if (window.lucide) lucide.createIcons(); });
  document.getElementById('reportFlowExpenseBtn').addEventListener('click', () => { reportFlow = 'expense'; renderReportsView(); if (window.lucide) lucide.createIcons(); });
  document.getElementById('reportFlowIncomeBtn').addEventListener('click', () => { reportFlow = 'income'; renderReportsView(); if (window.lucide) lucide.createIcons(); });
  document.getElementById('prevYearBtn').addEventListener('click', () => { reportYear--; renderReportsView(); });
  document.getElementById('nextYearBtn').addEventListener('click', () => { reportYear++; renderReportsView(); });

  // Settings: Theme Studio (Import / Save / Export theme.css)
  document.getElementById('importThemeCssInput').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const cssText = await f.text();
      if (!cssText.trim()) { showToast('CSS 文件为空'); return; }
      const baseName = f.name.replace(/\.(css|txt)$/i, '').slice(0, 20) || '自定义主题';
      const id = 'th_' + Date.now();
      if (!Array.isArray(appState.savedThemes)) appState.savedThemes = [];
      appState.savedThemes.unshift({ id, name: baseName, css: cssText, updatedAt: new Date().toISOString() });
      appState.activeThemeId = id;
      appState.activeThemeCss = cssText;
      await saveState();
      applyThemeAndBackground();
      renderVaultView();
      showToast(`已导入并应用「${baseName}」`);
    } catch (_) { showToast('读取 CSS 失败'); }
    e.target.value = '';
  });

  document.getElementById('saveThemeVersionBtn').addEventListener('click', async () => {
    const nameInp = document.getElementById('saveThemeNameInput');
    const name = nameInp.value.trim() || `美化版本 ${(appState.savedThemes || []).length + 1}`;
    const cssText = await getExportableThemeCss();
    const id = 'th_' + Date.now();
    if (!Array.isArray(appState.savedThemes)) appState.savedThemes = [];
    appState.savedThemes.unshift({ id, name: name.slice(0, 24), css: cssText, updatedAt: new Date().toISOString() });
    appState.activeThemeId = id;
    appState.activeThemeCss = cssText;
    nameInp.value = '';
    await saveState();
    applyThemeAndBackground();
    renderVaultView();
    showToast(`已保存美化版本「${name}」`);
  });

  document.getElementById('exportCurrentCssBtn').addEventListener('click', async () => {
    const cssText = await getExportableThemeCss();
    const url = URL.createObjectURL(new Blob([cssText], { type: 'text/css;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'theme.css'; a.click();
    URL.revokeObjectURL(url);
    showToast('已导出 theme.css');
  });

  // Receipt Printer
  document.getElementById('printReceiptBtn').addEventListener('click', () => {
    const paper = document.getElementById('receiptPaper');
    paper.classList.remove('printing'); void paper.offsetWidth; paper.classList.add('printing');
  });
  document.getElementById('editPrinterLcdBtn').addEventListener('click', () => openGenericDialog({
    title: '自定义小票机标语', subtitle: '显示在小票出纸口上方',
    inputsHtml: `<input id="dlgLcdInp" type="text" value="${escapeHtml(appState.printerLcd || '')}" class="w-full px-3 py-2 text-xs rounded-2xl ins-input" />`,
    onConfirm: async () => { appState.printerLcd = document.getElementById('dlgLcdInp').value.trim() || '点击 OPEN 打印本月小票 ✦'; await saveState(); renderVaultView(); }
  }));
  document.getElementById('editReceiptFooterBtn').addEventListener('click', () => openGenericDialog({
    title: '自定义小票底部寄语', subtitle: '同步生效于导出的小票图片',
    inputsHtml: `<input id="dlgFooterInp" type="text" value="${escapeHtml(appState.receiptFooter || '')}" class="w-full px-3 py-2 text-xs rounded-2xl ins-input" />`,
    onConfirm: async () => { appState.receiptFooter = document.getElementById('dlgFooterInp').value.trim() || '每一笔日常，都有地方安放 ♥'; await saveState(); renderVaultView(); }
  }));
  document.getElementById('downloadReceiptPngBtn').addEventListener('click', downloadReceiptPng);
  document.getElementById('copyReceiptTextBtn').addEventListener('click', () => {
    const ym = appState.currentMonth, sum = getMonthSummary(ym);
    const lines = [`月度手账小票 (${ym})`, '----------------', ...CATEGORIES.filter(c => sum.byCategory[c.id] > 0).sort((a, b) => sum.byCategory[b.id] - sum.byCategory[a.id]).map(c => `· ${c.label}: ¥${fmtMoney(sum.byCategory[c.id])}`), '----------------', `本月净支出: ¥${fmtMoney(sum.netExpense)}`, appState.receiptFooter || ''];
    copyToClipboard(lines.join('\n'));
  });

  // Savings, Backup, GitHub Sync, Trash, BG, ZIP Modal
  document.getElementById('addGoalBtn').addEventListener('click', () => openGenericDialog({
    title: '新建存钱心愿', subtitle: '',
    inputsHtml: `<input id="dlgGoalName" type="text" placeholder="心愿名称" class="w-full px-3 py-2 text-xs rounded-2xl ins-input" /><input id="dlgGoalTarget" type="number" min="100" placeholder="目标金额 (元)" class="w-full px-3 py-2 text-xs rounded-2xl ins-input" />`,
    onConfirm: async () => { const n = document.getElementById('dlgGoalName').value.trim(), t = parseFloat(document.getElementById('dlgGoalTarget').value); if (!n || !t) return false; appState.savingsGoals.push({ id: 'g_' + Date.now(), name: n, current: 0, target: t }); await saveState(); renderAll(); }
  }));
  document.getElementById('exportJsonBtn').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(appState, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `yike-ledger_${appState.currentMonth}.json`; a.click(); URL.revokeObjectURL(url); showToast('JSON 已导出');
  });
  document.getElementById('importJsonInput').addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!Array.isArray(d.transactions)) throw 0;
      appState = { ...createCleanState(), ...d };
      migrateLegacyState(appState);
      await saveState(); showToast('备份已恢复'); renderAll();
    } catch (_) { showToast('备份格式无效'); }
    e.target.value = '';
  });
  document.getElementById('toggleGhSyncBtn').addEventListener('click', () => { document.getElementById('ghSyncPanel').classList.toggle('hidden'); document.getElementById('ghSyncChevron').classList.toggle('rotate-180'); });
  document.getElementById('ghPushBtn').addEventListener('click', () => syncWithGithub('push'));
  document.getElementById('ghPullBtn').addEventListener('click', () => syncWithGithub('pull'));
  document.getElementById('toggleTrashBtn').addEventListener('click', () => { document.getElementById('trashListBox').classList.toggle('hidden'); document.getElementById('trashChevron').classList.toggle('rotate-180'); });
  document.getElementById('clearAllDataBtn').addEventListener('click', () => openGenericDialog({
    title: '清空所有账单流水？', subtitle: '保留规则库、别名与配置',
    onConfirm: async () => { appState.transactions = []; await saveState(); showToast('已清空'); renderAll(); }
  }));

  document.getElementById('cancelZipPwdBtn').addEventListener('click', () => { document.getElementById('zipPwdModal').classList.add('hidden'); pendingEncryptedFile = null; });
  document.getElementById('submitZipPwdBtn').addEventListener('click', async () => {
    const pwd = document.getElementById('zipPwdInput').value.trim(); if (!pendingEncryptedFile) return;
    if (pendingEncryptedType === 'pdf') {
      try { const res = await parseBankPdfToTransactions(new Uint8Array(await pendingEncryptedFile.arrayBuffer()), pwd); document.getElementById('zipPwdModal').classList.add('hidden'); pendingEncryptedFile = null; await finishImportedBundle(res); }
      catch (_) { const e = document.getElementById('zipPwdError'); e.textContent = 'PDF 密码错误'; e.classList.remove('hidden'); }
    } else extractZipAndImport(pendingEncryptedFile, pwd);
  });

  document.getElementById('openBgModalBtn').addEventListener('click', () => {
    const op = Number(appState.bgOverlayOpacity ?? 25), cop = Number(appState.cardOpacity ?? 84);
    document.getElementById('bgOpacitySlider').value = op; document.getElementById('bgOpacityLabel').textContent = `${op}%`;
    document.getElementById('cardOpacitySlider').value = cop; document.getElementById('cardOpacityLabel').textContent = `${cop}%`;
    document.getElementById('bgModal').classList.remove('hidden');
  });
  document.getElementById('closeBgModalBtn').addEventListener('click', () => document.getElementById('bgModal').classList.add('hidden'));
  document.getElementById('doneBgBtn').addEventListener('click', () => document.getElementById('bgModal').classList.add('hidden'));
  document.getElementById('bgOpacitySlider').addEventListener('input', async (e) => { appState.bgOverlayOpacity = Number(e.target.value); document.getElementById('bgOpacityLabel').textContent = `${appState.bgOverlayOpacity}%`; applyThemeAndBackground(); await saveState(); });
  document.getElementById('cardOpacitySlider').addEventListener('input', async (e) => { appState.cardOpacity = Number(e.target.value); document.getElementById('cardOpacityLabel').textContent = `${appState.cardOpacity}%`; applyThemeAndBackground(); await saveState(); });
  document.getElementById('bgImageInput').addEventListener('change', async (e) => { const f = e.target.files?.[0]; if (!f) return; try { appState.bgImage = await compressImageFile(f); applyThemeAndBackground(); await saveState(); showToast('背景已更新'); } catch (_) { showToast('读取图片失败'); } e.target.value = ''; });
  document.getElementById('resetBgBtn').addEventListener('click', async () => { appState.bgImage = ''; applyThemeAndBackground(); await saveState(); showToast('已恢复灰白格子'); });
  document.getElementById('dialogCancelBtn').addEventListener('click', () => document.getElementById('genericDialogModal').classList.add('hidden'));
}

(async function init() {
  const now = new Date();
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  document.getElementById('headerDateLabel').textContent = `${now.getMonth() + 1}月${now.getDate()}日 · ${weekdays[now.getDay()]}`;
  try { if (navigator.storage?.persist) storagePersisted = await navigator.storage.persist(); } catch (_) {}
  try { if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('./sw.js').catch(() => {}); } catch (_) {}
  await loadState();
  bindEvents();
  renderAll();
})();
