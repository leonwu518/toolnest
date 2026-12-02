/* 免费软件目录：分类 / 系统 / 标签 / 名称搜索，纯前端筛选，无网络请求 */
import { role, roles, on } from './utils.js';

const grid = role('sw-grid');
if (grid) {
  const cards = Array.from(grid.querySelectorAll('.sw-card[data-slug]'));
  const count = role('sw-count');
  const empty = role('sw-empty');
  const search = role('sw-search');
  const osSelect = role('sw-os');
  const freeBtn = role('sw-free');
  const ossBtn = role('sw-oss');
  const catBtns = roles('sw-cat');
  const resetBtn = role('sw-reset');
  const tpl = count?.dataset.template || '{n}';

  const state = { cat: 'all', os: 'all', free: false, oss: false, q: '' };

  const render = () => {
    let shown = 0;
    for (const card of cards) {
      const okCat = state.cat === 'all' || card.dataset.category === state.cat;
      const okOs = state.os === 'all' || (card.dataset.os || '').split(' ').includes(state.os);
      const okFree = !state.free || card.dataset.free === '1';
      const okOss = !state.oss || card.dataset.oss === '1';
      const okQuery = !state.q || (card.dataset.search || '').includes(state.q);
      const visible = okCat && okOs && okFree && okOss && okQuery;
      card.hidden = !visible;
      if (visible) shown++;
    }
    if (count) count.textContent = tpl.replace(/\{n\}/g, String(shown));
    if (empty) empty.hidden = shown > 0;
    for (const b of catBtns) b.classList.toggle('active', (b.dataset.cat || 'all') === state.cat);
    if (freeBtn) freeBtn.setAttribute('aria-pressed', String(state.free));
    if (ossBtn) ossBtn.setAttribute('aria-pressed', String(state.oss));
  };

  const syncUrl = () => {
    try {
      const url = new URL(location.href);
      if (state.cat === 'all') url.searchParams.delete('cat');
      else url.searchParams.set('cat', state.cat);
      history.replaceState(null, '', url);
    } catch { /* 忽略：file:// 等环境下不影响筛选 */ }
  };

  for (const btn of catBtns) {
    on(btn, 'click', () => {
      state.cat = btn.dataset.cat || 'all';
      syncUrl();
      render();
    });
  }

  on(osSelect, 'change', () => { state.os = osSelect.value || 'all'; render(); });

  on(freeBtn, 'click', () => { state.free = !state.free; render(); });
  on(ossBtn, 'click', () => { state.oss = !state.oss; render(); });

  /* 输入防抖，避免每次按键都重排整页卡片 */
  let timer = 0;
  on(search, 'input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.q = (search.value || '').trim().toLowerCase();
      render();
    }, 120);
  });

  on(resetBtn, 'click', () => {
    state.cat = 'all';
    state.os = 'all';
    state.free = false;
    state.oss = false;
    state.q = '';
    if (search) search.value = '';
    if (osSelect) osSelect.value = 'all';
    syncUrl();
    render();
  });

  /* 带 ?cat= 进来时先应用一次，方便从分类页/外部链接直达 */
  try {
    const cat = new URL(location.href).searchParams.get('cat');
    if (cat && catBtns.some((b) => b.dataset.cat === cat)) state.cat = cat;
  } catch { /* 忽略 */ }

  render();
}
