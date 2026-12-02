/* 复利计算器
 * 面积图把「投进去的钱」和「钱自己长出来的部分」叠在一起，
 * 两者的分界线就是复利效果的可视化。
 */
import { investmentGrowth } from '../logic/finance.js';
import { readUI, money, compact, pct, num, onInput, copyText, flashLabel, svgEl } from './ui.js';

const t = readUI('fin-ui-compound');
const lang = document.documentElement.dataset.lang === 'en' ? 'en' : 'zh';
const el = (role) => document.querySelector(`[data-role="${role}"]`);

function init() {
  onInput([el('initial'), el('monthly'), el('rate'), el('years')], update);
  el('perYear')?.addEventListener('change', update);
  el('reset')?.addEventListener('click', reset);
  el('copy')?.addEventListener('click', copy);
  update();
}

function current() {
  return investmentGrowth({
    initial: num(el('initial')) || 0,
    monthly: num(el('monthly')) || 0,
    annualRatePct: num(el('rate')),
    years: num(el('years')),
    perYear: Number(el('perYear')?.value || 12),
  });
}

function update() {
  const r = current();
  const err = el('error');
  if (!r.valid) {
    err.textContent = t.errorInput;
    err.hidden = false;
    return;
  }
  err.hidden = true;

  el('hero-value').textContent = money(r.finalAmount, lang);
  el('hero-sub').textContent = lang === 'zh'
    ? `其中收益 ${money(r.earnings, lang)} 元，占 ${pct(r.earnings / r.finalAmount * 100, 1)}`
    : `Of which ${money(r.earnings, lang)} is growth (${pct(r.earnings / r.finalAmount * 100, 1)})`;

  el('kv-invested').textContent = money(r.totalInvested, lang);
  el('kv-earnings').textContent = money(r.earnings, lang);
  el('kv-final').textContent = money(r.finalAmount, lang);
  el('kv-multiple').textContent = `${r.multiple.toFixed(2)}×`;
  el('kv-ratio').textContent = pct(r.earnings / r.finalAmount * 100, 1);

  drawChart(r);
  renderMilestones(r);
}

/* ---------- 面积图 ---------- */
function drawChart(r) {
  const box = el('chart');
  if (!box) return;
  box.innerHTML = '';

  const pts = r.series;
  const maxMonth = pts[pts.length - 1].month || 1;
  const maxVal = Math.max(...pts.map((p) => p.amount)) || 1;
  const maxY = maxVal * 1.06;

  const W = 640, H = 240, pl = 56, pr = 10, pt = 12, pb = 28;
  const iw = W - pl - pr, ih = H - pt - pb;
  const px = (m) => pl + (iw * m) / maxMonth;
  const py = (v) => pt + ih - (ih * v) / maxY;

  const svg = svgEl('svg', {
    class: 'fin-chart', viewBox: `0 0 ${W} ${H}`,
    preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': t.chartTitle,
  });

  /* 网格与 y 轴 */
  for (let i = 0; i <= 4; i++) {
    const y = pt + ih - (ih * i) / 4;
    svg.appendChild(svgEl('line', { x1: pl, y1: y, x2: W - pr, y2: y, class: i === 0 ? 'axis' : 'grid-line' }));
    const label = svgEl('text', { x: pl - 8, y: y + 3.5, 'text-anchor': 'end' });
    label.textContent = compact(maxY * i / 4, lang);
    svg.appendChild(label);
  }

  const line = (key) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${px(p.month).toFixed(1)},${py(p[key]).toFixed(1)}`).join(' ');

  /* 本金区：0 → invested */
  const investArea = `${line('invested')} L${px(maxMonth).toFixed(1)},${py(0).toFixed(1)} L${px(0).toFixed(1)},${py(0).toFixed(1)} Z`;
  /* 收益区：invested → amount 反向闭合 */
  const backInvested = pts.slice().reverse()
    .map((p) => `L${px(p.month).toFixed(1)},${py(p.invested).toFixed(1)}`).join(' ');
  const earnArea = `${line('amount')} ${backInvested} Z`;

  svg.appendChild(svgEl('path', { d: investArea, fill: 'var(--blue)', 'fill-opacity': '0.85' }));
  svg.appendChild(svgEl('path', { d: earnArea, fill: 'var(--green, #16a34a)', 'fill-opacity': '0.85' }));
  svg.appendChild(svgEl('path', { d: line('invested'), fill: 'none', stroke: 'var(--blue)', 'stroke-width': 1.5 }));
  svg.appendChild(svgEl('path', { d: line('amount'), fill: 'none', stroke: 'var(--green, #16a34a)', 'stroke-width': 2 }));

  /* x 轴：按年份均匀放 4-6 个刻度 */
  const years = Math.max(1, Math.round(maxMonth / 12));
  const tickEvery = years <= 6 ? 1 : Math.ceil(years / 5);
  for (let y = 0; y <= years; y += tickEvery) {
    const tx = svgEl('text', { x: px(y * 12), y: H - 8, 'text-anchor': 'middle' });
    tx.textContent = lang === 'zh' ? `${y}年` : `Y${y}`;
    svg.appendChild(tx);
  }

  box.appendChild(svg);
}

/* ---------- 关键节点表 ---------- */
function renderMilestones(r) {
  const body = el('milestone-body');
  body.innerHTML = '';
  const ms = r.milestones || [];
  if (!ms.length) return;

  /* 年限长时隔几年摆一行，避免 40 行的表格 */
  const step = ms.length <= 12 ? 1 : Math.ceil(ms.length / 10);
  const picked = ms.filter((m, i) => i % step === step - 1 || i === ms.length - 1);

  const frag = document.createDocumentFragment();
  for (const m of picked) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${m.year}</td>`
      + `<td>${money(m.invested, lang)}</td>`
      + `<td>${money(m.amount, lang)}</td>`
      + `<td>${money(m.earnings, lang)}</td>`;
    frag.appendChild(tr);
  }
  body.appendChild(frag);
}

/* ---------- 重置 / 复制 ---------- */
const DEFAULTS = { initial: '50000', monthly: '2000', rate: '7', years: '20' };

function reset() {
  for (const [k, v] of Object.entries(DEFAULTS)) {
    const node = el(k);
    if (node) node.value = v;
  }
  if (el('perYear')) el('perYear').value = '12';
  update();
}

async function copy() {
  const r = current();
  if (!r.valid) return;
  const L = lang === 'zh'
    ? { title: '复利投资收益测算', invested: '总投入', earnings: '预计收益', final: '最终资产', note: '数学模型，不构成投资建议' }
    : { title: 'Compound growth projection', invested: 'Total invested', earnings: 'Projected growth', final: 'Final balance', note: 'Mathematical model, not investment advice' };

  const lines = [
    L.title,
    `${L.invested}: ${money(r.totalInvested, lang)}`,
    `${L.earnings}: ${money(r.earnings, lang)}`,
    `${L.final}: ${money(r.finalAmount, lang)}`,
    `— ToolWild (${L.note})`,
  ];
  const ok = await copyText(lines.join('\n'));
  flashLabel(el('copy-label'), ok ? (t.copied || 'OK') : (t.errorInput || 'Error'));
}

/* 入口放在文件末尾，避免 init 访问尚未初始化的常量 */
if (el('form')) init();
