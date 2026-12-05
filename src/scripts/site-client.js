/* 全站客户端交互：主题、菜单、语言偏好、搜索、收藏、最近使用、首页个人区块 */
import { $, $$, on, escapeHtml, msg, toast } from './utils.js';
import { trackSearchTool } from './analytics.js';
import { getFavorites, toggleFavorite, isFavorite, pushRecent, sortByUsage, getRecent, setLang, setTheme } from './storage.js';
import { watchDateFields } from './date-field.js';

const html = document.documentElement;
const lang = html.dataset.lang || ((html.lang || '').startsWith('zh') ? 'zh' : 'en');
/* 默认语言 en 已在根目录，zh 才需要 /zh 前缀 */
const base = lang === 'zh' ? '/zh' : '';

/* ---------- 深色模式 ---------- */
function applyThemeIcon() {
  const dark = html.dataset.theme === 'dark';
  $$('[data-action="theme-toggle"]').forEach((btn) => {
    btn.setAttribute('aria-label', dark ? msg('light') : msg('dark'));
    btn.title = dark ? msg('light') : msg('dark');
  });
}
$$('[data-action="theme-toggle"]').forEach((btn) => on(btn, 'click', () => {
  const next = html.dataset.theme === 'dark' ? 'light' : 'dark';
  html.dataset.theme = next;
  setTheme(next);
  applyThemeIcon();
}));
applyThemeIcon();

/* ---------- 日期输入框占位 ---------- *
 * 原生日历占位跟随浏览器语言，会冒出「年/月/日」，这里统一换成 YYYY-MM-DD */
watchDateFields();

/* ---------- 移动端菜单 ---------- */
const navToggle = $('[data-action="nav-toggle"]');
const nav = $('#main-nav');
if (navToggle && nav) {
  on(navToggle, 'click', () => {
    const open = nav.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', String(open));
  });
  on(document, 'click', (e) => {
    if (!nav.contains(e.target) && !navToggle.contains(e.target)) {
      nav.classList.remove('open');
      navToggle.setAttribute('aria-expanded', 'false');
    }
  });
}

/* ---------- 语言偏好 ---------- */
setLang(lang);
$$('[data-lang-link]').forEach((a) => on(a, 'click', () => {
  setLang(a.dataset.langLink || '');
}));

/* ---------- 工具索引 ---------- */
let index = [];
try { index = JSON.parse($('#tool-index')?.textContent || '[]'); } catch { index = []; }
const bySlug = Object.fromEntries(index.map((t) => [t.s, t]));
const toolUrl = (slug) => `${base}/tools/${slug}/`;
const iconSvg = (t) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${bySlug[t]?.v || t.v || ''}</svg>`;

/* ---------- 搜索 ---------- */
function renderSearchResults(host, list) {
  if (!list.length) {
    const cats = [...new Set(index.map((t) => t.c))].slice(0, 6);
    const popular = sortByUsage(index.map((t) => t.s)).slice(0, 4);
    host.innerHTML = `<div class="search-empty">
      <strong>${escapeHtml(msg('noResult'))}</strong>
      <div>${escapeHtml(msg('noResultHint'))}</div>
      <div style="margin-top:10px"><small>${escapeHtml(msg('emptyCategories', 'Categories'))}</small><div class="search-fallback-row">${cats.map((c) => `<a href="${base}/category/${escapeHtml(c)}/">${escapeHtml((lang === 'zh' ? index.find((t) => t.c === c)?.zh.c : index.find((t) => t.c === c)?.en.c) || c)}</a>`).join('')}</div></div>
      <div style="margin-top:10px"><small>${escapeHtml(msg('emptyPopular', 'Popular tools'))}</small><div class="search-fallback-row">${popular.map((s) => `<a href="${toolUrl(s)}">${escapeHtml(lang === 'zh' ? bySlug[s]?.zh.n : bySlug[s]?.en.n)}</a>`).join('')}</div></div>
      <div style="margin-top:12px"><a class="btn btn-outline btn-sm" href="${base}/tools/">${escapeHtml(msg('allTools', 'All tools'))}</a></div>
    </div>`;
  } else {
    host.innerHTML = `<div class="search-result-group">${escapeHtml(msg('resultsCount', 'Results').replace('{n}', String(list.length)))}</div>` +
      list.slice(0, 8).map((t) => {
        const l = lang === 'zh' ? t.zh : t.en;
        return `<a class="search-result-item" href="${toolUrl(t.s)}" data-search-slug="${escapeHtml(t.s)}">
          <span class="sr-icon">${iconSvg(t)}</span>
          <span><strong>${escapeHtml(l.n)}</strong><small>${escapeHtml(l.d)}</small></span>
        </a>`;
      }).join('');
  }
  host.hidden = false;
}

$$('[data-role="site-search"]').forEach((input) => {
  const wrap = input.closest('.search-wrap') || input.parentElement;
  const host = wrap.querySelector('[data-role="search-results"]');
  const clearBtn = wrap.querySelector('[data-role="search-clear"]');
  if (!host) return;
  const doSearch = () => {
    const q = input.value.trim().toLowerCase();
    clearBtn?.classList.toggle('show', q.length > 0);
    if (!q) { host.hidden = true; host.innerHTML = ''; return; }
    const matched = index.filter((t) => {
      const hay = `${t.zh.k} ${t.en.k} ${t.zh.n} ${t.en.n} ${t.zh.d} ${t.en.d} ${t.s} ${t.c}`.toLowerCase();
      return hay.includes(q);
    });
    renderSearchResults(host, matched);
  };
  on(input, 'input', doSearch);
  on(input, 'focus', () => { if (input.value.trim()) doSearch(); });
  on(input, 'keydown', (e) => {
    if (e.key === 'Escape') { host.hidden = true; input.blur(); }
    if (e.key === 'Enter') {
      const first = host.querySelector('a.search-result-item');
      if (first) {
        trackSearchTool(first.dataset.searchSlug || '');
        window.location.href = first.href;
      }
    }
  });
  /* 用户点击搜索结果进入工具：先发事件（不阻止默认跳转） */
  on(document, 'click', (e) => {
    const item = e.target.closest && e.target.closest('a.search-result-item');
    if (item && input.value.trim()) trackSearchTool(item.dataset.searchSlug || '');
  }, true);
  on(clearBtn, 'click', () => { input.value = ''; host.hidden = true; host.innerHTML = ''; clearBtn.classList.remove('show'); input.focus(); });
  on(document, 'click', (e) => { if (!wrap.contains(e.target)) host.hidden = true; });
  /* 支持 WebSite SearchAction：?q=关键词 预填并展示结果 */
  try {
    const initialQuery = new URL(location.href).searchParams.get('q');
    if (initialQuery) { input.value = initialQuery; doSearch(); }
  } catch (e) { /* 忽略无效 URL */ }
});

/* ---------- 工具页：收藏按钮 + 最近使用 ---------- */
const currentTool = html.dataset.tool;
if (currentTool) {
  pushRecent(currentTool);
  $$('[data-action="favorite"]').forEach((btn) => {
    const sync = () => {
      const active = isFavorite(currentTool);
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
      const label = btn.querySelector('[data-role="favorite-label"]');
      if (label) label.textContent = active ? msg('unfavorite') : msg('favorite');
      const star = btn.querySelector('[data-icon="star"]');
      if (star) star.setAttribute('fill', active ? 'currentColor' : 'none');
    };
    sync();
    on(btn, 'click', () => {
      const active = toggleFavorite(currentTool);
      toast(active ? msg('favoriteAdded') : msg('favoriteRemoved'), active ? 'success' : '');
      sync();
      window.dispatchEvent(new CustomEvent('toolwild:favorites'));
    });
  });
}

/* ---------- 首页：我的收藏 / 最近使用 ---------- */
function cardHtml(t) {
  if (!t) return '';
  const l = lang === 'zh' ? t.zh : t.en;
  return `<a class="tool-card" href="${toolUrl(t.s)}">
    <div class="tool-card-top"><span class="tool-icon accent-${escapeHtml(t.a || 'blue')}">${iconSvg(t)}</span></div>
    <h3>${escapeHtml(l.n)}</h3><p>${escapeHtml(l.d)}</p>
    <div class="tool-card-foot"><span class="cat">${escapeHtml(l.c || '')}</span><span class="arrow">→</span></div>
  </a>`;
}
/* 首页「大家都在用」：按本机使用次数重排服务端兜底卡片，无网络请求 */
function sortPopular() {
  const host = $('[data-role="popular-grid"]');
  if (!host) return;
  const cards = Array.from(host.querySelectorAll('.tool-card[data-slug]'));
  const order = sortByUsage(cards.map((c) => c.dataset.slug));
  order.forEach((slug) => {
    const card = cards.find((c) => c.dataset.slug === slug);
    if (card) host.appendChild(card);
  });
}
sortPopular();

function renderPersonal() {
  const favHost = $('[data-role="favorites-grid"]');
  const recentHost = $('[data-role="recent-grid"]');
  const favEmpty = $('[data-role="favorites-empty"]');
  const recentEmpty = $('[data-role="recent-empty"]');
  const recentTitle = $('[data-role="recent-title"]');
  const personalTitle = $('[data-role="personal-title"]');
  /* 收藏是用户主动标记，必须完整展示。
     早期这里按首页热门/最新区去重，但那些正是最常被收藏的工具，
     结果收藏项被自己页面的去重逻辑全部过滤，区块恒为空态。 */
  const favs = sortByUsage(getFavorites()).filter((s) => bySlug[s]).slice(0, 8);
  if (favHost) {
    favHost.innerHTML = favs.map((s) => cardHtml(bySlug[s])).join('');
    if (favEmpty) favEmpty.hidden = favs.length > 0;
  }
  if (recentHost) {
    const favSet = new Set(favs);
    let recent = getRecent().filter((s) => bySlug[s] && !favSet.has(s));
    /* 最近使用全部被收藏区占用时，该子区块提供不了新信息，整块隐藏，
       避免"刚用过却显示还没有使用记录"这种错误提示 */
    if (!recent.length) recent = getRecent().filter((s) => bySlug[s]);
    const redundant = recent.length > 0 && recent.every((s) => favSet.has(s));
    recent = recent.slice(0, 8);
    recentHost.innerHTML = recent.map((s) => cardHtml(bySlug[s])).join('');
    if (recentEmpty) recentEmpty.hidden = recent.length > 0;
    if (recentTitle) recentTitle.hidden = redundant;
    recentHost.hidden = redundant;
    if (recentEmpty && redundant) recentEmpty.hidden = true;
    /* 区块标题跟着走：最近使用整块隐藏时，标题不再挂着它 */
    if (personalTitle) {
      const both = personalTitle.dataset.both || personalTitle.textContent;
      personalTitle.textContent = redundant ? (personalTitle.dataset.favOnly || both) : both;
    }
  }
}
renderPersonal();
window.addEventListener('toolwild:favorites', renderPersonal);
