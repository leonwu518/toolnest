/* Coding 资源库：按类别 / 年龄 / 难度纯前端筛选，无网络请求。
 * 与 software-directory.js 同一套交互约定（chip + 计数 + 空状态 + 重置）。 */
import { role, roles, on } from './utils.js';

const grid = role('code-res-grid');
if (grid) {
  const cards = Array.from(grid.querySelectorAll('.code-res[data-id]'));
  const count = role('code-res-count');
  const empty = role('code-res-empty');
  const resetBtn = role('code-res-reset');
  const catBtns = roles('code-res-cat');
  const audBtns = roles('code-res-aud');
  const diffBtns = roles('code-res-diff');
  const tpl = count?.dataset.template || '{n}';

  const state = { cat: 'all', aud: 'all', diff: 'all' };

  const render = () => {
    let shown = 0;
    for (const card of cards) {
      const okCat = state.cat === 'all' || card.dataset.category === state.cat;
      const okAud = state.aud === 'all' || (card.dataset.audience || '').split(' ').includes(state.aud);
      const okDiff = state.diff === 'all' || card.dataset.difficulty === state.diff;
      const visible = okCat && okAud && okDiff;
      card.hidden = !visible;
      if (visible) shown++;
    }
    if (count) count.textContent = tpl.replace(/\{n\}/g, String(shown));
    if (empty) empty.hidden = shown > 0;
    for (const b of catBtns) b.classList.toggle('active', (b.dataset.cat || 'all') === state.cat);
    for (const b of audBtns) b.classList.toggle('active', (b.dataset.aud || 'all') === state.aud);
    for (const b of diffBtns) b.classList.toggle('active', (b.dataset.diff || 'all') === state.diff);
  };

  const group = (btns, key, attr) => {
    for (const btn of btns) {
      on(btn, 'click', () => {
        state[key] = btn.dataset[attr] || 'all';
        render();
      });
    }
  };
  group(catBtns, 'cat', 'cat');
  group(audBtns, 'aud', 'aud');
  group(diffBtns, 'diff', 'diff');

  on(resetBtn, 'click', () => {
    state.cat = 'all';
    state.aud = 'all';
    state.diff = 'all';
    render();
  });

  render();
}
