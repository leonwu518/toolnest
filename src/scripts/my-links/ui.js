/**
 * My Links 客户端界面
 * 阶段 2：布局 / 阶段 3：CRUD / 阶段 4：搜索筛选 / 阶段 5：备份 /
 * 阶段 6：公开候选导出 —— 全部在浏览器本地完成，无服务器请求。
 */
import {
  $, on, ui, msg, escapeHtml, debounce, toast, copyText,
  downloadText, readAsText, safeFileName,
} from '../utils.js';
import {
  isSupported, openDB, ensureDefaults, loadAll, putOne, removeOne,
  resetAll, bulkPut, createLink, recordVisit,
} from './db.js';
import { dedupeKey, isValidUrl } from './normalize-url.js';
import { parseBookmarksHtml, mapFolderToCategory } from './bookmarks.js';
import { inferCategoryFromUrl } from './domain-categories.js';
import { iconChain, iconTargetPixels, ICON_CSS_SIZE } from './favicon.js';
import { SORTS, filterLinks, sortLinks, computeStats, countByCategory } from './search.js';
import { createBackup, parseBackup, previewImport, mergeBackup, linksToCSV, publicExportJson } from './backup.js';

const M = (key, fallback) => msg(key, fallback || key);
const fmt = (key, values = {}, fallback) => {
  let s = M(key, fallback);
  for (const [k, v] of Object.entries(values)) s = s.split(`{${k}}`).join(String(v));
  return s;
};

const SETTINGS_KEY = 'toolwild:my-links:settings';
const VIEWS = [
  { id: 'dashboard', key: 'navDashboard', icon: 'layers', group: 'navGroupLibrary' },
  { id: 'all', key: 'navAll', icon: 'list', group: 'navGroupLibrary' },
  { id: 'favorites', key: 'navFavorites', icon: 'star', group: 'navGroupLibrary' },
  { id: 'recent', key: 'navRecent', icon: 'clock', group: 'navGroupLibrary' },
  { id: 'visited', key: 'navVisited', icon: 'eye', group: 'navGroupLibrary' },
  { id: 'review', key: 'navReview', icon: 'hourglass', group: 'navGroupLibrary' },
  { id: 'categories', key: 'navCategories', icon: 'grid', group: 'navGroupManage' },
  { id: 'tags', key: 'navTags', icon: 'hash', group: 'navGroupManage' },
  { id: 'importExport', key: 'navImportExport', icon: 'database', group: 'navGroupManage' },
  { id: 'settings', key: 'navSettings', icon: 'settings', group: 'navGroupManage' },
];

const state = {
  db: null,
  links: [], categories: [], tags: [],
  view: 'dashboard',
  query: '',
  filters: {
    categoryId: '', subCategoryId: '', tagId: '', minRating: 0, dateFrom: 0,
    favoritesOnly: false, visitedOnly: false, frequentOnly: false, freeOnly: false,
    chineseOnly: false, noRegistrationOnly: false,
  },
  sort: 'recent',
  viewMode: 'grid',
  lastBackupAt: 0,
  selected: new Set(),
  preview: null,
  confirmAction: null,
  promptAction: null,
  importMode: 'merge',
};

/* ---------- 设置（localStorage 只放轻量偏好） ---------- */
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    state.viewMode = s.viewMode === 'list' ? 'list' : 'grid';
    state.sort = SORTS.some((x) => x.id === s.sort) ? s.sort : 'recent';
    state.lastBackupAt = Number(s.lastBackupAt) || 0;
  } catch { /* 坏数据用默认值，不阻断页面 */ }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      viewMode: state.viewMode, sort: state.sort, lastBackupAt: state.lastBackupAt,
    }));
  } catch { /* 无痕模式下 localStorage 可能不可写 */ }
}

/* ---------- 通用渲染工具 ---------- */
const attr = (v) => escapeHtml(v ?? '');
const categoryName = (id, lang) => {
  const c = state.categories.find((x) => x.id === id);
  if (!c) return M('uncategorized');
  return lang === 'zh' ? (c.nameZh || c.name) : c.name;
};
const tagName = (id, lang) => {
  const t = state.tags.find((x) => x.id === id);
  if (!t) return id;
  return lang === 'zh' ? (t.nameZh || t.name) : t.name;
};
const lang = () => document.documentElement.dataset.lang || 'en';

function colorFor(text) {
  let h = 0;
  for (const ch of String(text || '')) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 58% 42%)`;
}

/* 卡片图标：容器固定 34px，里面的 img 由 bindIcons() 按实际分辨率决定显示多大。
 * 不直接把 34px 写死在 img 上——书签导出的图标多为 16×16，铺满就是放大 4 倍多。
 * 图标链来自目标站自身与本地 data，不经任何第三方服务（见 favicon.js）。 */
function avatar(link) {
  const letter = escapeHtml((link.name || link.domain || '?').trim().charAt(0).toUpperCase());
  const chain = iconChain(link);
  const fallback = `<span class="ml-avatar" style="background:${colorFor(link.domain)}"${chain.length ? ' hidden' : ''}>${letter}</span>`;
  if (!chain.length) return `<span class="ml-icon">${fallback}</span>`;
  return `<span class="ml-icon" data-icon-id="${attr(link.id)}">`
    + `<img class="ml-favicon" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
    + `${fallback}</span>`;
}

/**
 * 按真实分辨率决定图标显示尺寸。
 * 够 34px（按设备像素比换算）就铺满；不够就等比缩小，宁可小一点也不要糊。
 */
function fitIcon(img) {
  const natural = Number(img.naturalWidth) || 0;
  if (!natural) return;
  const dpr = window.devicePixelRatio || 1;
  /* 下限 22px：16×16 的图标显示成 8px 就认不出了，保留最低辨识度 */
  const css = Math.min(ICON_CSS_SIZE, Math.max(22, Math.round(natural / dpr)));
  img.style.width = `${css}px`;
  img.style.height = `${css}px`;
  img.style.borderRadius = `${Math.round(css * 0.26)}px`;
}

/**
 * 给渲染出来的图标挂上候选链：依次尝试 favicon.ico → apple-touch-icon → data 图标，
 * 一旦分辨率达到所需物理像素就停；全都不行则回退字母头像。
 * 用 img 自身的 load/error 事件驱动，因此不破坏 loading="lazy"。
 */
function bindIcons() {
  const need = iconTargetPixels(window.devicePixelRatio || 1);
  for (const box of document.querySelectorAll('.ml-icon[data-icon-id]')) {
    const img = box.querySelector('.ml-favicon');
    if (!img || img.dataset.bound === '1') continue;
    img.dataset.bound = '1';
    const link = state.links.find((l) => l.id === box.dataset.iconId);
    const chain = iconChain(link || {});
    if (!chain.length) { showAvatar(box); continue; }
    let i = 0;
    let timer = 0;
    /* 有些站点会挂起而不是快速失败（连不通的裸域、只挂 IPv6 的源）。
       不设上限的话卡片会一直留着空框，所以 4 秒没动静就换下一个候选。 */
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!img.complete || !img.naturalWidth) next();
      }, 4000);
    };
    const next = () => {
      i += 1;
      if (i >= chain.length) { clearTimeout(timer); showAvatar(box); return; }
      img.src = chain[i];
      arm();
    };
    const onLoad = () => {
      if (!img.naturalWidth) return;
      clearTimeout(timer);
      if (img.naturalWidth < need && i + 1 < chain.length) { next(); return; }
      fitIcon(img);
    };
    img.addEventListener('load', onLoad);
    img.addEventListener('error', next);
    img.src = chain[0];
    arm();
    /* 命中浏览器缓存时 load 不会再触发，这里补一次 */
    if (img.complete && img.naturalWidth) onLoad();
  }
}

function showAvatar(box) {
  const img = box.querySelector('.ml-favicon');
  if (img) img.remove();
  const fb = box.querySelector('.ml-avatar');
  if (fb) fb.hidden = false;
}

/* ---------- 侧边栏 ---------- */
function renderNav() {
  const nav = $('[data-role="nav"]');
  if (!nav) return;
  const stats = computeStats(state.links);
  const counts = { all: stats.total, favorites: stats.favorite, visited: stats.visited, review: stats.review };
  const groups = [...new Set(VIEWS.map((v) => v.group))];
  nav.innerHTML = groups.map((g) => `
    <div class="ml-nav-group">
      <p class="ml-nav-label">${M(g)}</p>
      ${VIEWS.filter((v) => v.group === g).map((v) => `
        <button type="button" class="ml-nav-item" data-view="${v.id}" aria-label="${M(v.key)}">
          <span class="ml-nav-dot" aria-hidden="true"></span>
          <span>${M(v.key)}</span>
          ${counts[v.id] !== undefined ? `<span class="ml-nav-count">${counts[v.id]}</span>` : ''}
        </button>`).join('')}
    </div>`).join('');
}

function syncNav() {
  for (const btn of document.querySelectorAll('[data-view]')) {
    const active = btn.dataset.view === state.view;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  }
}

/* ---------- 顶部工具栏 ---------- */
function renderToolbar() {
  const bar = $('[data-role="toolbar"]');
  const search = $('[data-role="search"]');
  const add = $('[data-role="add-btn"]');
  if (search) search.placeholder = M('searchPlaceholder');
  if (add) add.textContent = M('addWebsite');
  if (!bar) return;
  const cats = state.categories;
  const catOpts = [`<option value="">${M('allCategories')}</option>`]
    .concat(cats.map((c) => `<option value="${attr(c.id)}">${attr(lang() === 'zh' ? (c.nameZh || c.name) : c.name)}</option>`)).join('');
  const tagOpts = [`<option value="">${M('allTags')}</option>`]
    .concat(state.tags.map((t) => `<option value="${attr(t.id)}">${attr(lang() === 'zh' ? (t.nameZh || t.name) : t.name)}</option>`)).join('');
  const ratingOpts = [`<option value="0">${M('anyRating')}</option>`]
    .concat([1, 2, 3, 4, 5].map((n) => `<option value="${n}">${n}+</option>`)).join('');
  const sortOpts = SORTS.map((s) => `<option value="${s.id}">${M(s.labelKey)}</option>`).join('');
  const f = state.filters;
  const chk = (id, key, on) => `<label class="ml-check"><input type="checkbox" data-filter="${id}" ${on ? 'checked' : ''}/><span>${M(key)}</span></label>`;

  bar.innerHTML = `
    <div class="ml-toolbar-row">
      <label class="ml-field"><span>${M('filterCategory')}</span><select data-role="filter-category">${catOpts}</select></label>
      <label class="ml-field"><span>${M('filterSubcategory')}</span><select data-role="filter-subcategory"><option value="">${M('allSubcategories')}</option></select></label>
      <label class="ml-field"><span>${M('filterTag')}</span><select data-role="filter-tag">${tagOpts}</select></label>
      <label class="ml-field"><span>${M('filterRating')}</span><select data-role="filter-rating">${ratingOpts}</select></label>
      <label class="ml-field ml-field-date"><span>${M('filterFrom')}</span><input type="date" data-role="filter-date" value="${f.dateFrom ? new Date(f.dateFrom).toISOString().slice(0, 10) : ''}"/></label>
      <label class="ml-field"><span>${M('sortLabel')}</span><select data-role="sort">${sortOpts}</select></label>
    </div>
    <div class="ml-selection" data-role="selection" hidden></div>
    <div class="ml-toolbar-row ml-toolbar-checks">
      ${chk('favoritesOnly', 'favoritesOnly', f.favoritesOnly)}
      ${chk('visitedOnly', 'visitedOnly', f.visitedOnly)}
      ${chk('frequentOnly', 'frequentOnly', f.frequentOnly)}
      ${chk('freeOnly', 'freeOnly', f.freeOnly)}
      ${chk('chineseOnly', 'chineseOnly', f.chineseOnly)}
      ${chk('noRegistrationOnly', 'noRegistrationOnly', f.noRegistrationOnly)}
      <span class="ml-spacer"></span>
      <button type="button" class="btn btn-ghost ml-view-btn" data-action="view-mode" data-mode="grid" title="${M('gridView')}" aria-label="${M('gridView')}">▦</button>
      <button type="button" class="btn btn-ghost ml-view-btn" data-action="view-mode" data-mode="list" title="${M('listView')}" aria-label="${M('listView')}">☰</button>
      <button type="button" class="btn btn-ghost" data-action="clear-filters">${M('clearFilters')}</button>
    </div>`;

  $('[data-role="filter-category"]').value = f.categoryId;
  $('[data-role="filter-tag"]').value = f.tagId;
  $('[data-role="filter-rating"]').value = String(f.minRating);
  $('[data-role="sort"]').value = state.sort;
  updateSubcategoryOptions();
  syncViewButtons();
  syncSelection();
}

function updateSubcategoryOptions() {
  const sel = $('[data-role="filter-subcategory"]');
  if (!sel) return;
  const cat = state.categories.find((c) => c.id === state.filters.categoryId);
  const subs = cat?.subcategories || [];
  sel.innerHTML = [`<option value="">${M('allSubcategories')}</option>`]
    .concat(subs.map((s) => `<option value="${attr(s.id)}">${attr(lang() === 'zh' ? (s.nameZh || s.name) : s.name)}</option>`)).join('');
  sel.value = state.filters.subCategoryId;
}

function syncSelection() {
  const bar = $('[data-role="selection"]');
  if (!bar) return;
  const n = state.selected.size;
  bar.hidden = n === 0;
  bar.innerHTML = n
    ? `<span>${fmt('selectedCount', { n })}</span><button type="button" class="btn btn-ghost btn-sm" data-action="clear-selection">${M('clearFilters')}</button>`
    : '';
}

function syncViewButtons() {
  for (const b of document.querySelectorAll('[data-action="view-mode"]')) {
    b.classList.toggle('is-active', b.dataset.mode === state.viewMode);
  }
}

/* ---------- 列表与卡片 ---------- */
function visibleLinks(view = state.view) {
  const f = { ...state.filters };
  if (view === 'favorites') f.favoritesOnly = true;
  if (view === 'visited') f.visitedOnly = true;
  if (view === 'review') f.tagId = 'to-review';
  if (view === 'recent') f.dateFrom = 0;
  const list = filterLinks(state.links, f);
  return sortLinks(list, state.sort);
}

function linkCard(link) {
  const count = Number(link.visitCount) || 0;
  const tagHtml = (link.tags || []).slice(0, 4)
    .map((id) => `<span class="ml-tag">${escapeHtml(tagName(id, lang()))}</span>`).join('');
  return `<article class="ml-card ${state.viewMode === 'list' ? 'is-list' : ''}" data-id="${attr(link.id)}">
    <div class="ml-card-head">
      <label class="ml-select" title="${M('exportSelected')}"><input type="checkbox" data-action="select" data-id="${attr(link.id)}" ${state.selected.has(link.id) ? 'checked' : ''}/></label>
      ${avatar(link)}
      <div class="ml-card-title">
        <h3>${escapeHtml(link.name)}</h3>
        <p>${escapeHtml(link.domain || link.url)}</p>
      </div>
      <button type="button" class="ml-star ${link.isFavorite ? 'is-on' : ''}" data-action="favorite" data-id="${attr(link.id)}" aria-label="${M(link.isFavorite ? 'unmarkFavorite' : 'markFavorite')}">${link.isFavorite ? '★' : '☆'}</button>
    </div>
    ${link.description ? `<p class="ml-desc">${escapeHtml(link.description)}</p>` : ''}
    <div class="ml-meta">
      <span class="ml-cat">${escapeHtml(categoryName(link.categoryId, lang()))}</span>
      ${tagHtml}
    </div>
    <div class="ml-card-foot">
      <span class="ml-visits">${count ? fmt('visitCount', { n: count }) : M('neverVisited')}</span>
      <span class="ml-actions">
        <a class="btn btn-ghost btn-sm" href="${attr(link.url)}" target="_blank" rel="noopener noreferrer" data-action="visit" data-id="${attr(link.id)}">${M('openSite')} ↗</a>
        <button type="button" class="btn btn-ghost btn-sm" data-action="copy" data-id="${attr(link.id)}">${M('copyUrl')}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-id="${attr(link.id)}">${M('edit')}</button>
        <button type="button" class="btn btn-ghost btn-sm btn-danger" data-action="delete" data-id="${attr(link.id)}">${M('remove')}</button>
      </span>
    </div>
  </article>`;
}

function emptyState(withFilters = false) {
  return `<div class="ml-empty">
    <h3>${M(withFilters ? 'noMatchTitle' : 'emptyTitle')}</h3>
    <p>${M(withFilters ? 'noMatchHint' : 'emptyHint')}</p>
  </div>`;
}

function renderList() {
  const list = visibleLinks();
  const filtersActive = Object.values(state.filters).some((v) => (typeof v === 'boolean' ? v : Boolean(v))) || Boolean(state.query);
  return `<div class="ml-section-head">
      <h2>${M(VIEWS.find((v) => v.id === state.view)?.key || 'navAll')}</h2>
      <span class="ml-count">${fmt('resultCount', { n: list.length })}</span>
    </div>
    ${list.length ? `<div class="ml-grid ${state.viewMode === 'list' ? 'is-list' : ''}">${list.map(linkCard).join('')}</div>` : emptyState(filtersActive)}`;
}

function renderDashboard() {
  const all = state.links;
  const stats = computeStats(all);
  const byCat = countByCategory(all);
  const recent = [...all].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 6);
  const frequent = [...all].sort((a, b) => (b.visitCount || 0) - (a.visitCount || 0)).filter((l) => (l.visitCount || 0) > 0).slice(0, 6);
  const review = all.filter((l) => (l.tags || []).includes('to-review')).slice(0, 6);
  const stat = (key, n) => `<div class="ml-stat"><strong>${n}</strong><span>${M(key)}</span></div>`;
  const block = (title, items) => `<section class="ml-section">
      <h2>${M(title)}</h2>
      ${items.length ? `<div class="ml-grid">${items.map(linkCard).join('')}</div>` : emptyState(false)}
    </section>`;
  const cats = state.categories.slice(0, 8).map((c) => `
    <button type="button" class="ml-cat-card" data-action="filter-category" data-id="${attr(c.id)}">
      <strong>${escapeHtml(lang() === 'zh' ? (c.nameZh || c.name) : c.name)}</strong>
      <span>${fmt('linksCount', { n: byCat[c.id] || 0 })}</span>
    </button>`).join('');
  return `${backupStaleBanner()}
    <div class="ml-stats">
      ${stat('statTotal', stats.total)}${stat('statFavorites', stats.favorite)}
      ${stat('statVisited', stats.visited)}${stat('statReview', stats.review)}
    </div>
    <section class="ml-section">
      <h2>${M('sectionCategories')}</h2>
      <div class="ml-cat-grid">${cats || emptyState(false)}</div>
    </section>
    ${block('sectionRecent', recent)}
    ${block('sectionFrequent', frequent)}
    ${block('sectionReview', review)}`;
}

/* ---------- 分类 / 标签管理 ---------- */
function renderCategoryManager() {
  const byCat = countByCategory(state.links);
  return `<div class="ml-section-head"><h2>${M('categoryTitle')}</h2><button type="button" class="btn btn-primary btn-sm" data-action="add-category">${M('addCategory')}</button></div>
    <p class="ml-hint">${M('categoryHint')}</p>
    <div class="ml-manager-list">${state.categories.map((c, i) => `
      <div class="ml-manager-item" data-id="${attr(c.id)}">
        <div class="ml-manager-main">
          <input type="text" data-cat-name="${attr(c.id)}" value="${attr(lang() === 'zh' ? (c.nameZh || c.name) : c.name)}" aria-label="${M('categoryName')}" />
          <span class="ml-count">${fmt('linksCount', { n: byCat[c.id] || 0 })}</span>
          <button type="button" class="btn btn-ghost btn-sm" data-action="cat-up" data-id="${attr(c.id)}" ${i === 0 ? 'disabled' : ''} aria-label="${M('moveUp')}">↑</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="cat-down" data-id="${attr(c.id)}" ${i === state.categories.length - 1 ? 'disabled' : ''} aria-label="${M('moveDown')}">↓</button>
          <button type="button" class="btn btn-ghost btn-sm btn-danger" data-action="cat-delete" data-id="${attr(c.id)}">${M('remove')}</button>
        </div>
        <div class="ml-subs">
          ${(c.subcategories || []).map((s) => `<span class="ml-sub">${escapeHtml(lang() === 'zh' ? (s.nameZh || s.name) : s.name)}<button type="button" data-action="sub-delete" data-id="${attr(c.id)}" data-sub="${attr(s.id)}" aria-label="${M('remove')}">×</button></span>`).join('')}
          <button type="button" class="btn btn-ghost btn-sm" data-action="add-subcategory" data-id="${attr(c.id)}">+ ${M('addSubcategory')}</button>
        </div>
      </div>`).join('')}</div>`;
}

function renderTagManager() {
  const counts = {};
  for (const l of state.links) for (const id of l.tags || []) counts[id] = (counts[id] || 0) + 1;
  return `<div class="ml-section-head"><h2>${M('tagTitle')}</h2><button type="button" class="btn btn-primary btn-sm" data-action="add-tag">${M('addTag')}</button></div>
    <p class="ml-hint">${M('tagHint')}</p>
    <div class="ml-manager-list">${state.tags.map((t) => `
      <div class="ml-manager-item">
        <div class="ml-manager-main">
          <input type="text" data-tag-name="${attr(t.id)}" value="${attr(lang() === 'zh' ? (t.nameZh || t.name) : t.name)}" aria-label="${M('tagName')}" />
          <span class="ml-count">${fmt('linksCount', { n: counts[t.id] || 0 })}</span>
          <button type="button" class="btn btn-ghost btn-sm btn-danger" data-action="tag-delete" data-id="${attr(t.id)}">${M('remove')}</button>
        </div>
      </div>`).join('')}</div>`;
}

/* 备份过期提醒：超过 30 天未导出（或从未导出但已有收藏）时显示，点击直达备份页 */
function backupStaleBanner() {
  const staleDays = 30 * 86400000;
  const stale = state.lastBackupAt
    ? Date.now() - state.lastBackupAt > staleDays
    : state.links.length > 0; // 从未备份但已有收藏，也应提醒
  if (!stale) return '';
  return `<button type="button" class="ml-warn ml-backup-banner" data-view="importExport">${M('backupReminder')}</button>`;
}

/* ---------- 备份面板 ---------- */
function renderBackupPanel() {
  const last = state.lastBackupAt ? fmt('lastBackup', { date: new Date(state.lastBackupAt).toISOString().slice(0, 10) }) : M('neverBackedUp');
  const stale = state.lastBackupAt && Date.now() - state.lastBackupAt > 30 * 86400000;
  const catOpts = state.categories.map((c) => `<option value="${attr(c.id)}">${attr(lang() === 'zh' ? (c.nameZh || c.name) : c.name)}</option>`).join('');
  return `<div class="ml-section-head"><h2>${M('backupTitle')}</h2></div>
    <p class="ml-hint">${M('backupHint')}</p>
    ${stale ? `<p class="ml-warn">${M('backupReminder')}</p>` : ''}
    <p class="ml-backup-date">${last}</p>
    <div class="ml-backup-grid">
      <section class="ml-backup-card">
        <h3>${M('exportJson')}</h3>
        <button type="button" class="btn btn-primary btn-sm" data-action="export-json">${M('exportJson')}</button>
        <label class="ml-field"><span>${M('exportCategory')}</span><select data-role="export-category"><option value="">${M('allCategories')}</option>${catOpts}</select></label>
        <button type="button" class="btn btn-ghost btn-sm" data-action="export-category">${M('exportCategory')}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="export-selected">${M('exportSelected')}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="export-csv">${M('exportCsv')}</button>
      </section>
      <section class="ml-backup-card">
        <h3>${M('importJson')}</h3>
        <div class="ml-field">
          <span>${M('importJson')}</span>
          <div class="ml-file-field">
            <label class="ml-file-btn">
              <input type="file" data-role="import-json" accept=".json,application/json" data-default-label="${attr(M('noFileChosen'))}" />
              <span>${M('chooseFile')}</span>
            </label>
            <i class="ml-file-name" data-file-name="import-json">${M('noFileChosen')}</i>
          </div>
        </div>
        <div class="ml-field">
          <span>${M('importBookmarks')}</span>
          <div class="ml-file-field">
            <label class="ml-file-btn">
              <input type="file" data-role="import-bookmarks" accept=".html,.htm,text/html" data-default-label="${attr(M('noFileChosen'))}" />
              <span>${M('chooseFile')}</span>
            </label>
            <i class="ml-file-name" data-file-name="import-bookmarks">${M('noFileChosen')}</i>
          </div>
        </div>
        <p class="ml-hint">${M('bookmarkAutoCategory')}</p>
        <p class="ml-hint">${M('bookmarkFaviconHint')}</p>
        <div class="ml-mode">
          <label class="ml-check"><input type="radio" name="import-mode" value="merge" checked /><span>${M('mergeMode')}</span></label>
          <label class="ml-check"><input type="radio" name="import-mode" value="replace" /><span>${M('replaceMode')}</span></label>
        </div>
      </section>
      <section class="ml-backup-card">
        <h3>${M('exportPublic')}</h3>
        <p class="ml-hint">${M('publicExportHint')}</p>
        <button type="button" class="btn btn-primary btn-sm" data-action="export-public">${M('exportPublic')}</button>
      </section>
    </div>`;
}

function renderSettings() {
  return `<div class="ml-section-head"><h2>${M('settingsTitle')}</h2></div>
    <p class="ml-hint">${M('settingsHint')}</p>
    <div class="ml-settings">
      <label class="ml-field"><span>${M('viewModeLabel')}</span>
        <select data-role="setting-view"><option value="grid" ${state.viewMode === 'grid' ? 'selected' : ''}>${M('gridView')}</option><option value="list" ${state.viewMode === 'list' ? 'selected' : ''}>${M('listView')}</option></select>
      </label>
      <label class="ml-field"><span>${M('sortLabel')}</span><select data-role="setting-sort">${SORTS.map((s) => `<option value="${s.id}" ${state.sort === s.id ? 'selected' : ''}>${M(s.labelKey)}</option>`).join('')}</select></label>
      <p class="ml-hint">${M('themeLabel')}: ${document.documentElement.dataset.theme || 'light'} — ${M('themeAuto')}</p>
      <div class="ml-privacy-box"><h3>${M('privacyTitle')}</h3><p>${M('privacyText')}</p></div>
    </div>`;
}

function render() {
  syncNav();
  const host = $('[data-role="content"]');
  if (!host) return;
  switch (state.view) {
    case 'dashboard': host.innerHTML = renderDashboard(); break;
    case 'categories': host.innerHTML = renderCategoryManager(); break;
    case 'tags': host.innerHTML = renderTagManager(); break;
    case 'importExport': host.innerHTML = renderBackupPanel(); break;
    case 'settings': host.innerHTML = renderSettings(); break;
    default: host.innerHTML = renderList();
  }
  bindIcons();
}

/* ---------- 弹窗 ---------- */
function dialog() { return $('[data-role="dialog"]'); }

function openDialog(html, onMount) {
  const d = dialog();
  if (!d) return;
  d.innerHTML = html;
  if (typeof d.showModal === 'function') d.showModal();
  else d.setAttribute('open', '');
  onMount?.();
}

function closeDialog() {
  const d = dialog();
  if (!d) return;
  if (typeof d.close === 'function') d.close();
  else d.removeAttribute('open');
}

function dialogShell(title, body, actions) {
  return `<div class="ml-dialog-head"><h2>${escapeHtml(title)}</h2><button type="button" class="btn btn-ghost" data-action="close-dialog" aria-label="${M('btnClose')}">×</button></div>
    <div class="ml-dialog-body">${body}</div>
    <div class="ml-dialog-foot">${actions}</div>`;
}

function confirmDialog(message, action) {
  state.confirmAction = action;
  openDialog(dialogShell(M('btnDelete'), `<p>${escapeHtml(message)}</p>`, `
    <button type="button" class="btn btn-ghost" data-action="close-dialog">${M('btnCancel')}</button>
    <button type="button" class="btn btn-danger" data-action="confirm-yes">${M('btnDelete')}</button>`));
}

function promptDialog(title, value, action) {
  state.promptAction = action;
  openDialog(dialogShell(title, `<label class="ml-field"><span>${escapeHtml(title)}</span><input type="text" data-role="prompt-value" value="${attr(value || '')}" /></label>`, `
    <button type="button" class="btn btn-ghost" data-action="close-dialog">${M('btnCancel')}</button>
    <button type="button" class="btn btn-primary" data-action="prompt-yes">${M('btnSave')}</button>`), () => {
    const input = $('[data-role="prompt-value"]');
    input?.focus();
  });
}

function editorDialog(link) {
  const editing = Boolean(link);
  const catOptions = state.categories.map((c) => `<option value="${attr(c.id)}" ${link?.categoryId === c.id ? 'selected' : ''}>${attr(lang() === 'zh' ? (c.nameZh || c.name) : c.name)}</option>`).join('');
  const tagChecks = state.tags.map((t) => {
    const checked = link?.tags?.includes(t.id);
    return `<label class="ml-check"><input type="checkbox" name="tags" value="${attr(t.id)}" ${checked ? 'checked' : ''}/><span>${attr(lang() === 'zh' ? (t.nameZh || t.name) : t.name)}</span></label>`;
  }).join('');
  const body = `<form data-form="editor" class="ml-form" data-id="${attr(link?.id || '')}">
      <label class="ml-field"><span>${M('fieldName')}</span><input name="name" required value="${attr(link?.name || '')}" /></label>
      <label class="ml-field"><span>${M('fieldUrl')}</span><input name="url" type="text" inputmode="url" autocomplete="url" spellcheck="false" required placeholder="${M('fieldUrlHint')}" value="${attr(link?.url || '')}" /></label>
      <label class="ml-field"><span>${M('fieldDescription')}</span><textarea name="description" rows="2">${escapeHtml(link?.description || '')}</textarea></label>
      <div class="ml-form-row">
        <label class="ml-field"><span>${M('fieldCategory')}</span><select name="categoryId" data-role="edit-category"><option value="">${M('noSubcategory')}</option>${catOptions}</select></label>
        <label class="ml-field"><span>${M('fieldSubcategory')}</span><select name="subCategoryId" data-role="edit-subcategory"><option value="">${M('noSubcategory')}</option></select></label>
      </div>
      <fieldset class="ml-fieldset"><legend>${M('fieldTags')}</legend><div class="ml-check-grid">${tagChecks}</div></fieldset>
      <div class="ml-form-row">
        <label class="ml-field"><span>${M('fieldRating')}</span><select name="rating">${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${(link?.rating || 0) === n ? 'selected' : ''}>${n === 0 ? M('anyRating') : `${n} / 5`}</option>`).join('')}</select></label>
        <label class="ml-field"><span>${M('fieldFavicon')}</span><input name="favicon" value="${attr(link?.favicon || '')}" /></label>
      </div>
      <label class="ml-field"><span>${M('fieldNotes')}</span><textarea name="personalNotes" rows="3" placeholder="${M('fieldNotesHint')}">${escapeHtml(link?.personalNotes || '')}</textarea></label>
      <details class="ml-public-details">
        <summary>${M('fieldPublicCandidate')}</summary>
        <label class="ml-check"><input type="checkbox" name="isPublicCandidate" ${link?.isPublicCandidate ? 'checked' : ''}/><span>${M('fieldPublicCandidate')}</span></label>
        <div class="ml-form-row">
          <label class="ml-field"><span>Pricing</span><input name="pricing" value="${attr(link?.pricing || '')}" /></label>
          <label class="ml-field"><span>Registration</span><input name="registration" value="${attr(link?.registration || '')}" /></label>
        </div>
        <label class="ml-field"><span>Last verified</span><input name="lastVerified" type="date" value="${attr(link?.lastVerified || '')}" /></label>
      </details>
      <div class="ml-form-actions">
        ${editing ? `<button type="button" class="btn btn-danger" data-action="delete" data-id="${attr(link.id)}">${M('btnDelete')}</button>` : ''}
        <span class="ml-spacer"></span>
        <button type="button" class="btn btn-ghost" data-action="close-dialog">${M('btnCancel')}</button>
        <button type="submit" class="btn btn-primary">${editing ? M('btnSave') : M('btnAdd')}</button>
      </div>
    </form>`;
  openDialog(dialogShell(editing ? M('edit') : M('addWebsite'), body, ''), () => {
    const catSel = $('[data-role="edit-category"]');
    const syncSubs = (preserve) => {
      const cat = state.categories.find((c) => c.id === catSel?.value);
      const sel = $('[data-role="edit-subcategory"]');
      if (!sel) return;
      sel.innerHTML = [`<option value="">${M('noSubcategory')}</option>`]
        .concat((cat?.subcategories || []).map((s) => `<option value="${attr(s.id)}">${attr(lang() === 'zh' ? (s.nameZh || s.name) : s.name)}</option>`)).join('');
      if (preserve) sel.value = preserve;
    };
    syncSubs(link?.subCategoryId || '');
    on(catSel, 'change', () => syncSubs(''));
  });
}

function previewDialog(preview, mode) {
  state.importMode = mode;
  const body = `<p class="ml-hint">${M('previewHint')}</p>
    <ul class="ml-preview-list">
      <li>${fmt('previewLinks', { n: preview.links.length })}</li>
      <li>${fmt('previewDuplicates', { n: preview.duplicates })}</li>
      <li>${fmt('previewErrors', { n: preview.errors.length })}</li>
      ${preview.truncated ? `<li class="ml-warn">${fmt('previewTruncated', { n: preview.links.length })}</li>` : ''}
    </ul>
    ${preview.links.length ? `<div class="ml-preview-sample">${preview.links.slice(0, 8).map((l) => `<div><strong>${escapeHtml(l.name)}</strong><span>${escapeHtml(l.domain)}</span></div>`).join('')}</div>` : ''}`;
  openDialog(dialogShell(M('previewTitle'), body, `
    <label class="ml-check"><input type="radio" name="preview-mode" value="merge" ${mode === 'merge' ? 'checked' : ''}/><span>${M('mergeMode')}</span></label>
    <label class="ml-check"><input type="radio" name="preview-mode" value="replace" ${mode === 'replace' ? 'checked' : ''}/><span>${M('replaceMode')}</span></label>
    <span class="ml-spacer"></span>
    <button type="button" class="btn btn-ghost" data-action="close-dialog">${M('btnCancel')}</button>
    <button type="button" class="btn btn-primary" data-action="confirm-import">${M('btnImport')}</button>`));
}

/* ---------- 数据操作 ---------- */
async function refresh() {
  if (!state.db) return;
  const data = await loadAll(state.db);
  state.links = data.links;
  state.categories = data.categories;
  state.tags = data.tags;
  renderNav();
  renderToolbar();
  render();
}

async function saveEditor(form) {
  const fd = new FormData(form);
  const rawUrl = String(fd.get('url') || '').trim();
  if (!isValidUrl(rawUrl)) { toast(M('toastInvalidUrl'), 'error'); return; }
  const oldId = form.dataset.id || '';
  const original = state.links.find((l) => l.id === oldId);
  const dup = state.links.find((l) => l.id !== oldId && dedupeKey(l.url) === dedupeKey(rawUrl));
  if (dup) { toast(M('toastDuplicate'), 'error'); return; }
  const tags = fd.getAll('tags').map(String);
  const link = createLink({
    ...(original || {}),
    name: fd.get('name'), url: rawUrl, description: fd.get('description'),
    categoryId: fd.get('categoryId'), subCategoryId: fd.get('subCategoryId'),
    tags, personalNotes: fd.get('personalNotes'), rating: fd.get('rating'),
    favicon: fd.get('favicon'), isPublicCandidate: fd.has('isPublicCandidate'),
    pricing: fd.get('pricing'), registration: fd.get('registration'),
    lastVerified: fd.get('lastVerified'),
  });
  await putOne(state.db, 'links', link);
  closeDialog();
  await refresh();
  toast(M(original ? 'toastUpdated' : 'toastAdded'), 'success');
}

async function doImport() {
  const checked = $('input[name="preview-mode"]:checked');
  const mode = checked?.value || 'merge';
  const preview = state.preview;
  if (!preview) return;

  const perform = async () => {
    if (mode === 'replace') await resetAll(state.db);
    const base = mode === 'replace' ? { links: [], categories: [], tags: [] } : state;
    const merged = mergeBackup(base, preview);
    await bulkPut(state.db, 'links', merged.links);
    await bulkPut(state.db, 'categories', merged.categories);
    await bulkPut(state.db, 'tags', merged.tags);
    state.preview = null;
    closeDialog();
    await refresh();
    toast(fmt('toastImported', { n: preview.links.length }), 'success');
  };

  /* 覆盖模式会清空现有全部数据，必须再确认一次（confirmReplace 文案此前定义却未使用） */
  if (mode === 'replace') {
    confirmDialog(M('confirmReplace'), perform);
    return;
  }
  await perform();
}

/* 文件名回显：原生 file input 自带的「未选择任何文件」由浏览器语言决定，
 * 改不了，所以把原生控件藏起来，用它自己的按钮 + 这段回显代替。 */
function showFileName(input) {
  const slot = document.querySelector(`[data-file-name="${input.dataset.role}"]`);
  if (!slot) return;
  const files = input.files ? [...input.files] : [];
  slot.textContent = files.length ? files.map((f) => f.name).join(', ') : (input.dataset.defaultLabel || '');
  slot.classList.toggle('has-file', files.length > 0);
}

async function handleImportFile(input, kind) {
  const file = input?.files?.[0];
  if (!file) { toast(M('toastNoFile'), 'error'); return; }
  try {
    const text = await readAsText(file);
    let incoming;
    if (kind === 'json') {
      incoming = parseBackup(text);
    } else {
      const bookmarks = parseBookmarksHtml(text);
      incoming = {
        links: bookmarks.map((b) => {
          /* 分类两步走：先用书签文件夹名匹配，匹配不到再按域名推断。
           * 两者都不命中则留空，用户导入后可手动归类。 */
          const byFolder = mapFolderToCategory(b.folder, state.categories);
          const guessed = byFolder ? null : inferCategoryFromUrl(b.url, state.categories);
          return {
            name: b.name, url: b.url, createdAt: b.addedAt || undefined,
            favicon: b.favicon || '',
            categoryId: byFolder || guessed?.categoryId || '',
            subCategoryId: guessed?.subCategoryId || '',
          };
        }),
        categories: [], tags: [],
      };
    }
    state.preview = previewImport(state.links, incoming);
    const mode = $('input[name="import-mode"]:checked')?.value || 'merge';
    previewDialog(state.preview, mode);
  } catch (err) {
    toast(M('toastBadFile'), 'error');
    console.warn('[my-links] import failed', err);
  }
}

function selectedLinks() {
  if (!state.selected.size) return state.links;
  return state.links.filter((l) => state.selected.has(l.id));
}

/* ---------- 事件 ---------- */
function bindEvents() {
  const search = $('[data-role="search"]');
  on(search, 'input', debounce((e) => { state.query = e.target.value; render(); }, 160));

  document.addEventListener('change', (e) => {
    const el = e.target;
    const roleName = el.dataset?.role;
    if (roleName === 'filter-category') {
      state.filters.categoryId = el.value;
      state.filters.subCategoryId = '';
      updateSubcategoryOptions();
      render();
    } else if (roleName === 'filter-subcategory') {
      state.filters.subCategoryId = el.value; render();
    } else if (roleName === 'filter-tag') {
      state.filters.tagId = el.value; render();
    } else if (roleName === 'filter-rating') {
      state.filters.minRating = Number(el.value) || 0; render();
    } else if (roleName === 'filter-date') {
      state.filters.dateFrom = el.value ? new Date(`${el.value}T00:00:00`).getTime() : 0; render();
    } else if (roleName === 'sort') {
      state.sort = el.value; saveSettings(); render();
    } else if (roleName === 'setting-view') {
      state.viewMode = el.value; saveSettings(); syncViewButtons(); render();
    } else if (roleName === 'setting-sort') {
      state.sort = el.value; saveSettings(); renderToolbar(); render();
    } else if (el.dataset?.filter) {
      state.filters[el.dataset.filter] = el.checked; render();
    } else if (roleName === 'import-json') {
      showFileName(el);
      handleImportFile(el, 'json');
    } else if (roleName === 'import-bookmarks') {
      showFileName(el);
      handleImportFile(el, 'bookmarks');
    } else if (el.dataset?.catName !== undefined) {
      const cat = state.categories.find((c) => c.id === el.dataset.catName);
      if (cat) { cat[lang() === 'zh' ? 'nameZh' : 'name'] = el.value.trim() || cat.name; putOne(state.db, 'categories', cat); }
    } else if (el.dataset?.tagName !== undefined) {
      const tag = state.tags.find((t) => t.id === el.dataset.tagName);
      if (tag) { tag[lang() === 'zh' ? 'nameZh' : 'name'] = el.value.trim() || tag.name; putOne(state.db, 'tags', tag); }
    }
  });

  document.addEventListener('submit', (e) => {
    const form = e.target.closest?.('form[data-form="editor"]');
    if (!form) return;
    e.preventDefault();
    saveEditor(form);
  });

  document.addEventListener('click', async (e) => {
    const viewBtn = e.target.closest('[data-view]');
    if (viewBtn) {
      state.view = viewBtn.dataset.view;
      /* 选择状态跨视图保留：用户可在「全部收藏」勾选后到「导入与导出」导出 */
      closeSidebar();
      render();
      return;
    }
    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    const { action, id } = actionEl.dataset;
    switch (action) {
      case 'toggle-sidebar':
        document.querySelector('[data-role="app"]')?.classList.toggle('is-sidebar-open');
        break;
      case 'add':
        editorDialog(null);
        break;
      case 'close-dialog':
        closeDialog();
        break;
      case 'view-mode':
        state.viewMode = actionEl.dataset.mode;
        saveSettings(); syncViewButtons(); render();
        break;
      case 'select': {
        if (actionEl.checked) state.selected.add(id);
        else state.selected.delete(id);
        syncSelection();
        break;
      }
      case 'clear-selection':
        state.selected.clear();
        render();
        break;
      case 'clear-filters':
        state.query = '';
        if (search) search.value = '';
        state.filters = { categoryId: '', subCategoryId: '', tagId: '', minRating: 0, dateFrom: 0, favoritesOnly: false, visitedOnly: false, frequentOnly: false, freeOnly: false, chineseOnly: false, noRegistrationOnly: false };
        renderToolbar(); render();
        break;
      case 'filter-category':
        state.filters.categoryId = id;
        state.filters.subCategoryId = '';
        state.view = 'all';
        renderToolbar(); render();
        break;
      case 'edit': {
        const link = state.links.find((l) => l.id === id);
        if (link) editorDialog(link);
        break;
      }
      case 'delete': {
        const link = state.links.find((l) => l.id === id);
        if (!link) break;
        confirmDialog(fmt('confirmDelete', { name: link.name }), async () => {
          await removeOne(state.db, 'links', id);
          await refresh();
          toast(M('toastDeleted'), 'success');
        });
        break;
      }
      case 'favorite': {
        const link = state.links.find((l) => l.id === id);
        if (!link) break;
        await putOne(state.db, 'links', { ...link, isFavorite: !link.isFavorite, updatedAt: Date.now() });
        await refresh();
        break;
      }
      case 'visit': {
        const link = state.links.find((l) => l.id === id);
        if (!link) break;
        const updated = await recordVisit(state.db, link);
        state.links = state.links.map((l) => (l.id === id ? updated : l));
        renderNav();
        toast(M('toastVisitRecorded'));
        break;
      }
      case 'copy': {
        const link = state.links.find((l) => l.id === id);
        if (link) await copyText(link.url);
        break;
      }
      case 'confirm-yes': {
        const fn = state.confirmAction;
        state.confirmAction = null;
        closeDialog();
        await fn?.();
        break;
      }
      case 'prompt-yes': {
        const value = $('[data-role="prompt-value"]')?.value?.trim() || '';
        const fn = state.promptAction;
        state.promptAction = null;
        closeDialog();
        if (value && fn) await fn(value);
        break;
      }
      case 'confirm-import':
        await doImport();
        break;
      case 'add-category':
        promptDialog(M('addCategory'), '', async (name) => {
          await putOne(state.db, 'categories', {
            id: `cat-${Date.now().toString(36)}`, name, nameZh: name,
            icon: 'circle-dot', order: state.categories.length + 1, subcategories: [],
          });
          await refresh(); toast(M('toastCategorySaved'), 'success');
        });
        break;
      case 'add-subcategory':
        promptDialog(M('addSubcategory'), '', async (name) => {
          const cat = state.categories.find((c) => c.id === id);
          if (!cat) return;
          cat.subcategories = [...(cat.subcategories || []), { id: `sub-${Date.now().toString(36)}`, name, nameZh: name }];
          await putOne(state.db, 'categories', cat);
          await refresh(); toast(M('toastCategorySaved'), 'success');
        });
        break;
      case 'add-tag':
        promptDialog(M('addTag'), '', async (name) => {
          await putOne(state.db, 'tags', { id: `tag-${Date.now().toString(36)}`, name, nameZh: name, tone: 'slate' });
          await refresh(); toast(M('toastTagSaved'), 'success');
        });
        break;
      case 'cat-delete': {
        const cat = state.categories.find((c) => c.id === id);
        if (!cat) break;
        confirmDialog(fmt('confirmDeleteCategory', { name: cat.name }), async () => {
          await removeOne(state.db, 'categories', id);
          for (const l of state.links.filter((x) => x.categoryId === id)) {
            await putOne(state.db, 'links', { ...l, categoryId: '', subCategoryId: '' });
          }
          await refresh(); toast(M('toastDeleted'), 'success');
        });
        break;
      }
      case 'sub-delete': {
        const cat = state.categories.find((c) => c.id === id);
        if (!cat) break;
        const subId = actionEl.dataset.sub;
        const sub = (cat.subcategories || []).find((s) => s.id === subId);
        if (!sub) break;
        confirmDialog(fmt('confirmDeleteSubcategory', { name: lang() === 'zh' ? (sub.nameZh || sub.name) : sub.name }), async () => {
          cat.subcategories = (cat.subcategories || []).filter((s) => s.id !== subId);
          await putOne(state.db, 'categories', cat);
          /* 清理关联收藏的二级分类引用，避免编辑时选择落空的孤儿引用 */
          for (const l of state.links.filter((x) => x.subCategoryId === subId)) {
            await putOne(state.db, 'links', { ...l, subCategoryId: '' });
          }
          await refresh(); toast(M('toastDeleted'), 'success');
        });
        break;
      }
      case 'tag-delete': {
        const tag = state.tags.find((t) => t.id === id);
        if (!tag) break;
        confirmDialog(fmt('confirmDeleteTag', { name: tag.name }), async () => {
          await removeOne(state.db, 'tags', id);
          for (const l of state.links.filter((x) => (x.tags || []).includes(id))) {
            await putOne(state.db, 'links', { ...l, tags: l.tags.filter((t) => t !== id) });
          }
          await refresh(); toast(M('toastDeleted'), 'success');
        });
        break;
      }
      case 'cat-up':
      case 'cat-down': {
        const i = state.categories.findIndex((c) => c.id === id);
        const j = action === 'cat-up' ? i - 1 : i + 1;
        if (i < 0 || j < 0 || j >= state.categories.length) break;
        const list = [...state.categories];
        [list[i], list[j]] = [list[j], list[i]];
        list.forEach((c, k) => { c.order = k + 1; });
        await bulkPut(state.db, 'categories', list);
        await refresh();
        break;
      }
      case 'export-json':
        exportJson(state.links);
        break;
      case 'export-category': {
        const catId = $('[data-role="export-category"]')?.value || '';
        exportJson(catId ? state.links.filter((l) => l.categoryId === catId) : state.links);
        break;
      }
      case 'export-selected':
        if (!state.selected.size) { toast(M('selectFirst'), 'error'); break; }
        exportJson(selectedLinks());
        break;
      case 'export-csv': {
        if (!state.selected.size) { toast(M('selectFirst'), 'error'); break; }
        const csv = linksToCSV(selectedLinks(), state.categories, state.tags);
        downloadText(csv, `toolwild-links-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
        markBackup();
        toast(M('toastExported'), 'success');
        break;
      }
      case 'export-public': {
        const json = publicExportJson(state.links, state.categories);
        if (!state.links.some((l) => l.isPublicCandidate)) { toast(M('noPublicCandidates'), 'error'); break; }
        downloadText(json, `toolwild-public-resources-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
        break;
      }
      default:
        break;
    }
  });

  on(dialog(), 'click', (e) => {
    if (e.target === dialog()) closeDialog();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dialog()?.open) closeDialog();
  });
  /* 图标加载失败的回退改由 bindIcons() 逐个处理（含分辨率升级），
     不再用全局 error 捕获——那样只能一次性放弃，没法换更高清的源。 */
}

function closeSidebar() {
  document.querySelector('[data-role="app"]')?.classList.remove('is-sidebar-open');
}

function markBackup() {
  state.lastBackupAt = Date.now();
  saveSettings();
  if (state.view === 'importExport') render();
}

function exportJson(links) {
  const data = createBackup({ links, categories: state.categories, tags: state.tags });
  downloadText(JSON.stringify(data, null, 2), `toolwild-links-${data.exportedAt.slice(0, 10)}.json`, 'application/json');
  markBackup();
  toast(M('toastExported'), 'success');
}

/* ---------- 启动 ---------- */
async function boot() {
  const host = $('[data-role="content"]');
  if (!host) return;
  if (!isSupported()) {
    host.innerHTML = `<div class="ml-empty"><h3>${M('errorStorage')}</h3></div>`;
    return;
  }
  loadSettings();
  try {
    state.db = await openDB();
    await ensureDefaults(state.db);
    const data = await loadAll(state.db);
    state.links = data.links;
    state.categories = data.categories;
    state.tags = data.tags;
  } catch (err) {
    host.innerHTML = `<div class="ml-empty"><h3>${M('errorStorage')}</h3></div>`;
    console.warn('[my-links] database unavailable', err);
    return;
  }
  renderNav();
  renderToolbar();
  bindEvents();
  render();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();

/* 供浏览器冒烟测试驱动真实操作，不暴露任何服务端能力 */
window.__myLinks = {
  state,
  async add(input) {
    const link = createLink(input);
    await putOne(state.db, 'links', link);
    await refresh();
    return link.id;
  },
  async clear() {
    await resetAll(state.db);
    await refresh();
  },
};
