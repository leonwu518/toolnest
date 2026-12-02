/* 房贷计算器交互
 *
 * 所有数学在 ../logic/finance.js，这里只负责读数、校验、渲染。
 * 组合贷款的提前还款不提供测算：两部分本金各自摊还、剩额不同，
 * 冲减顺序会明显改变结果，宁可说"不支持"也不给一个看着像对的错数。
 */
import { loanSchedule, mergeSchedules, prepayment } from '../logic/finance.js';
import { readUI, money, compact, pct, num, onInput, segValue, copyText, flashLabel, svgEl } from './ui.js';

const t = readUI('fin-ui-mortgage');
const lang = document.documentElement.dataset.lang === 'en' ? 'en' : 'zh';
const el = (role) => document.querySelector(`[data-role="${role}"]`);

const form = el('form');

function init() {
  const typeSeg = el('type-seg');
  const methodSeg = el('method-seg');
  const prepayForm = el('prepay-form');

  /* 首付比例与首付款互算，但不要互相触发死循环：谁改的谁负责写另一个 */
  onInput([el('price')], () => { syncDown('price'); update(); });
  onInput([el('downPct')], () => { syncDown('pct'); update(); });
  onInput([el('downPayment')], () => { syncDown('dp'); update(); });
  onInput([el('years'), el('rate'), el('fundAmount'), el('fundRate'), el('commercialAmount'), el('commercialRate')], update);

  typeSeg?.addEventListener('change', () => { toggleType(); update(); });
  methodSeg?.addEventListener('change', update);

  onInput([el('paidPeriods'), el('prepayAmount')], renderPrepay, 180);
  el('prepay-option')?.addEventListener('change', renderPrepay);

  el('reset')?.addEventListener('click', reset);
  el('copy')?.addEventListener('click', copy);

  const toggle = el('schedule-toggle');
  toggle?.addEventListener('click', () => {
    /* 只数数据行：省略提示行（is-gap）在展开后也会被加上 is-hidden，
     * 若把它算进去，之后每次点击都判定为「还有隐藏行」，收起永远不生效 */
    const hidden = document.querySelectorAll('#fin-schedule tr.is-hidden:not(.is-gap)');
    if (hidden.length) {
      hidden.forEach((tr) => tr.classList.remove('is-hidden'));
      /* 全部展开时「省略 N 期」这一行就没意义了 */
      document.querySelectorAll('#fin-schedule tr.is-gap').forEach((tr) => tr.classList.add('is-hidden'));
      toggle.querySelector('[data-role="schedule-toggle-label"]').textContent = t.collapse || 'Collapse';
    } else {
      markScheduleRows();
      document.querySelectorAll('#fin-schedule tr.is-gap').forEach((tr) => tr.classList.remove('is-hidden'));
      toggle.querySelector('[data-role="schedule-toggle-label"]').textContent = t.expandAll || 'Show all';
    }
  });

  toggleType();
  update();
}

/* ---------- 首付联动 ---------- */
function syncDown(from) {
  const price = num(el('price'));
  if (!(price > 0)) return;
  if (from === 'pct') {
    const p = Math.min(100, Math.max(0, num(el('downPct')) || 0));
    el('downPayment').value = Math.round(price * p / 100);
  } else if (from === 'dp') {
    const d = Math.min(price, Math.max(0, num(el('downPayment')) || 0));
    el('downPct').value = Number((d / price * 100).toFixed(2));
  } else {
    const p = Math.min(100, Math.max(0, num(el('downPct')) || 0));
    el('downPayment').value = Math.round(price * p / 100);
  }
  updateLoanAmount();
}

function updateLoanAmount() {
  const price = num(el('price'));
  const down = num(el('downPayment'));
  const loan = Math.max(0, (price || 0) - (down || 0));
  el('loanAmount').value = loan ? money(loan, lang) : '0.00';
  return loan;
}

/* 切换贷款类型时显示不同的金额输入组 */
function toggleType() {
  const type = segValue(el('type-seg'), 'loantype');
  el('single-amounts').hidden = type === 'combined';
  el('combined-amounts').hidden = type !== 'combined';
  el('single-rate').hidden = type === 'combined';
  el('single-rate-hint').hidden = type === 'combined';
}

/* ---------- 计算 ---------- */
function readParts() {
  const type = segValue(el('type-seg'), 'loantype') || 'commercial';
  if (type === 'combined') {
    const parts = [];
    const f = num(el('fundAmount')), fr = num(el('fundRate'));
    const c = num(el('commercialAmount')), cr = num(el('commercialRate'));
    if (f > 0) parts.push({ principal: f, rate: fr });
    if (c > 0) parts.push({ principal: c, rate: cr });
    return { type, parts };
  }
  const loan = updateLoanAmount();
  return { type, parts: [{ principal: loan, rate: num(el('rate')) }] };
}

function validate({ parts, months }) {
  if (!parts.length) return t.errorInput;
  if (parts.some((p) => !(p.principal > 0))) return t.errorInput;
  if (parts.some((p) => !(p.rate >= 0) || p.rate > 24)) return t.errorInput;
  if (!(months >= 1 && months <= 480)) return t.errorInput;
  return '';
}

function update() {
  const { type, parts } = readParts();
  const years = num(el('years'));
  const months = Math.round((years || 0) * 12);
  const err = validate({ parts, months });

  const errBox = el('error');
  if (err) {
    errBox.textContent = err;
    errBox.hidden = false;
    return;
  }
  errBox.hidden = true;

  const method = segValue(el('method-seg'), 'method') || 'equal-payment';
  const ep = mergeSchedules(parts.map((p) => loanSchedule(p.principal, p.rate, months, 'equal-payment')));
  const pp = mergeSchedules(parts.map((p) => loanSchedule(p.principal, p.rate, months, 'equal-principal')));
  const cur = method === 'equal-payment' ? ep : pp;
  const principal = parts.reduce((a, b) => a + b.principal, 0);

  renderHead(cur, method, months, principal);
  renderCompare(ep, pp, principal);
  renderSchedule(cur);
  drawChart(cur);
  renderPrepay();
}

function renderHead(cur, method, months, principal) {
  const isEP = method === 'equal-payment';
  el('hero-label').textContent = isEP ? t.monthlyPayment : t.firstPayment;
  el('hero-value').textContent = money(cur.payment, lang);

  if (isEP) {
    el('hero-sub').textContent = lang === 'zh'
      ? `共 ${months} 期，每期相同`
      : `${months} periods, identical each month`;
  } else {
    const drop = cur.payment - cur.lastPayment;
    el('hero-sub').textContent = lang === 'zh'
      ? `末月 ${money(cur.lastPayment, lang)} 元，每月递减约 ${money(drop / Math.max(1, months - 1), lang)} 元`
      : `Final payment ${money(cur.lastPayment, lang)}, falling about ${money(drop / Math.max(1, months - 1), lang)} a month`;
  }

  el('total-interest').textContent = money(cur.totalInterest, lang);
  el('total-payment').textContent = money(cur.totalPayment, lang);
  el('loan-principal').textContent = money(principal, lang);
  el('interest-ratio').textContent = pct(cur.totalInterest / cur.totalPayment * 100, 1);
}

function renderCompare(ep, pp, principal) {
  el('cmp-ep-first').textContent = money(ep.payment, lang);
  el('cmp-pp-first').textContent = money(pp.payment, lang);
  el('cmp-ep-interest').textContent = money(ep.totalInterest, lang);
  el('cmp-pp-interest').textContent = money(pp.totalInterest, lang);
  el('cmp-ep-total').textContent = money(ep.totalPayment, lang);
  el('cmp-pp-total').textContent = money(pp.totalPayment, lang);

  const diff = ep.totalInterest - pp.totalInterest;
  el('cmp-diff').textContent = lang === 'zh'
    ? `${t.compareDiff} ${money(diff, lang)} 元（约 ${pct(diff / ep.totalInterest * 100, 1)}）。`
    : `${t.compareDiff}: ${money(diff, lang)} (about ${pct(diff / ep.totalInterest * 100, 1)}).`;
}

/* ---------- 明细表 ---------- */
let scheduleRows = [];

function renderSchedule(cur) {
  scheduleRows = cur.rows;
  const body = el('schedule-body');
  body.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (const r of cur.rows) {
    const tr = document.createElement('tr');
    tr.dataset.period = String(r.period);
    tr.innerHTML = `<td>${r.period}</td>`
      + `<td>${money(r.payment, lang)}</td>`
      + `<td>${money(r.principal, lang)}</td>`
      + `<td>${money(r.interest, lang)}</td>`
      + `<td>${money(r.balance, lang)}</td>`;
    frag.appendChild(tr);
  }
  body.appendChild(frag);
  body.id = 'fin-schedule';
  addGapRow(cur.rows.length);
  markScheduleRows();
  const toggle = el('schedule-toggle');
  if (toggle) toggle.querySelector('[data-role="schedule-toggle-label"]').textContent = t.expandAll || 'Show all';
}

/* 折叠时插一行「省略 N 期」，否则表里从 12 期直接跳到 358 期像个 bug */
function addGapRow(total) {
  document.querySelectorAll('#fin-schedule tr.is-gap').forEach((tr) => tr.remove());
  if (total <= 15) return;
  const rows = document.querySelectorAll('#fin-schedule tr');
  const gap = document.createElement('tr');
  gap.className = 'is-gap';
  gap.innerHTML = `<td colspan="5">${lang === 'zh'
    ? `⋯ 中间省略 ${total - 15} 期，点下方「展开全部」查看 ⋯`
    : `⋯ ${total - 15} periods hidden — use "Show all" below ⋯`}</td>`;
  rows[12]?.before(gap);
}

/* 默认只露前 12 期与最后 3 期，中间的折叠 */
function markScheduleRows() {
  /* 提示行不参与「前 12 / 后 3」的计数，否则折叠位置会偏一行 */
  const rows = Array.from(document.querySelectorAll('#fin-schedule tr:not(.is-gap)'));
  const n = rows.length;
  rows.forEach((tr, i) => {
    const keep = i < 12 || i >= n - 3;
    tr.classList.toggle('is-hidden', !keep);
    tr.classList.toggle('is-tail', i === n - 3);
  });
  if (n > 12) {
    const marker = rows[n - 3];
    if (marker) marker.classList.add('is-tail');
  }
}

/* ---------- 图表：本金 / 利息堆叠柱 ---------- */
function drawChart(cur) {
  const box = el('chart');
  if (!box) return;
  box.innerHTML = '';

  const groups = Math.min(12, cur.rows.length);
  const size = Math.ceil(cur.rows.length / groups);
  const buckets = [];
  for (let i = 0; i < cur.rows.length; i += size) {
    const slice = cur.rows.slice(i, i + size);
    buckets.push({
      label: `${slice[0].period}`,
      principal: slice.reduce((a, b) => a + b.principal, 0),
      interest: slice.reduce((a, b) => a + b.interest, 0),
    });
  }

  const W = 640, H = 210, pl = 54, pr = 8, pt = 12, pb = 26;
  const iw = W - pl - pr, ih = H - pt - pb;
  const maxVal = Math.max(...buckets.map((b) => b.principal + b.interest)) || 1;
  const maxY = maxVal * 1.08;

  const svg = svgEl('svg', {
    class: 'fin-chart', viewBox: `0 0 ${W} ${H}`,
    preserveAspectRatio: 'xMidYMid meet', role: 'img',
    'aria-label': t.chartTitle,
  });

  /* 横向网格 + y 轴刻度 */
  for (let i = 0; i <= 4; i++) {
    const y = pt + ih - (ih * i) / 4;
    svg.appendChild(svgEl('line', { x1: pl, y1: y, x2: W - pr, y2: y, class: i === 0 ? 'axis' : 'grid-line' }));
    const label = svgEl('text', { x: pl - 8, y: y + 3.5, 'text-anchor': 'end' });
    label.textContent = compact(maxY * i / 4, lang);
    svg.appendChild(label);
  }

  const slot = iw / buckets.length;
  const bw = Math.min(46, slot * 0.62);

  buckets.forEach((b, i) => {
    const x = pl + slot * i + (slot - bw) / 2;
    const hp = (b.principal / maxY) * ih;
    const hi = (b.interest / maxY) * ih;
    const yBase = pt + ih;

    /* 本金在下，利息在上 */
    svg.appendChild(svgEl('rect', {
      x, y: yBase - hp, width: bw, height: Math.max(0, hp),
      fill: 'var(--blue)', rx: 2,
    }));
    svg.appendChild(svgEl('rect', {
      x, y: yBase - hp - hi, width: bw, height: Math.max(0, hi),
      fill: 'var(--amber, #f59e0b)', rx: 2,
    }));

    const tx = svgEl('text', { x: x + bw / 2, y: H - 8, 'text-anchor': 'middle' });
    tx.textContent = b.label;
    svg.appendChild(tx);
  });

  box.appendChild(svg);
}

/* ---------- 提前还款 ---------- */
function renderPrepay() {
  const { type, parts } = readParts();
  const years = num(el('years'));
  const months = Math.round((years || 0) * 12);
  const method = segValue(el('method-seg'), 'method') || 'equal-payment';
  const errBox = el('prepay-error');
  const note = el('pp-unsupported');

  /* 组合贷款：明确不支持，并把按钮与结果收起来 */
  if (type === 'combined') {
    errBox.hidden = true;
    if (note) {
      note.hidden = false;
      note.textContent = lang === 'zh'
        ? '组合贷款需要分别冲减公积金与商业两部分本金，两部分利率与剩余本金都不同，冲减顺序会明显改变结果。为避免给出看似正确的错数，这里不提供组合贷款的提前还款测算，请用贷款银行的试算工具。'
        : 'A combined loan must be reduced across two portions with different rates and different outstanding balances, and the order changes the answer. Rather than show a plausible but wrong number, this calculator does not model early repayment on combined loans.';
    }
    ['pp-saved', 'pp-months', 'pp-payment', 'pp-shortened'].forEach((r) => { if (el(r)) el(r).textContent = '—'; });
    if (el('pp-settle')) el('pp-settle').hidden = true;
    return;
  }
  if (note) note.hidden = true;

  const paid = Math.round(num(el('paidPeriods')));
  const amount = num(el('prepayAmount'));
  const option = segValue(el('prepay-option'), 'prepayopt') || 'shorten';
  const p = parts[0];

  const r = prepayment({
    principal: p.principal,
    annualRatePct: p.rate,
    months,
    paidPeriods: paid,
    method,
    amount,
    option,
  });

  if (!r.valid) {
    const msg = r.reason === 'paid'
      ? (lang === 'zh' ? '已还期数不能大于等于总期数。' : 'Periods already paid cannot reach the full term.')
      : r.reason === 'amount'
        ? (lang === 'zh' ? '提前还款金额需大于 0。' : 'The lump sum must be greater than zero.')
        : (lang === 'zh' ? '请检查提前还款的输入。' : 'Check the early repayment inputs.');
    errBox.textContent = msg;
    errBox.hidden = false;
    return;
  }
  errBox.hidden = true;

  el('pp-saved').textContent = money(r.saved, lang);
  el('pp-months').textContent = r.settled
    ? (lang === 'zh' ? '已结清' : 'Settled')
    : (lang === 'zh' ? `${r.newMonths} 期` : `${r.newMonths} periods`);
  el('pp-payment').textContent = r.settled ? '0.00' : money(r.newPayment, lang);
  el('pp-shortened').textContent = r.settled
    ? (lang === 'zh' ? `${r.remainMonths} 期` : `${r.remainMonths} periods`)
    : (r.monthsShortened > 0 ? (lang === 'zh' ? `${r.monthsShortened} 期` : `${r.monthsShortened} periods`) : '—');

  const settle = el('pp-settle');
  if (settle) settle.hidden = !r.settled;
}

/* ---------- 重置 / 复制 ---------- */
const DEFAULTS = {
  price: '1000000', downPct: '30', downPayment: '300000', rate: '4.2',
  years: '30', fundAmount: '600000', fundRate: '2.85',
  commercialAmount: '400000', commercialRate: '4.2',
  paidPeriods: '60', prepayAmount: '200000',
};

function reset() {
  for (const [k, v] of Object.entries(DEFAULTS)) {
    const node = el(k);
    if (node) node.value = v;
  }
  document.querySelectorAll('input[name="loantype"]')[0]?.click();
  document.querySelectorAll('input[name="method"]')[0]?.click();
  document.querySelectorAll('input[name="prepayopt"]')[0]?.click();
  toggleType();
  update();
}

async function copy() {
  const { parts } = readParts();
  const years = num(el('years'));
  const method = segValue(el('method-seg'), 'method') === 'equal-principal' ? t.methodEqualPrincipal : t.methodEqualPayment;
  const principal = parts.reduce((a, b) => a + b.principal, 0);
  const label = lang === 'zh'
    ? {
        title: '房贷计算结果', loan: '贷款金额', rate: '年利率', years: '贷款期限',
        method: '还款方式', monthly: '每月月供', first: '首月月供', interest: '总利息',
        total: '还款总额', note: '理论估算，以银行合同为准',
      }
    : {
        title: 'Mortgage result', loan: 'Loan', rate: 'Rate', years: 'Term',
        method: 'Method', monthly: 'Monthly payment', first: 'First payment', interest: 'Total interest',
        total: 'Total repayment', note: 'Estimate only; the contract governs',
      };

  const cur = mergeSchedules(parts.map((p) => loanSchedule(p.principal, p.rate, Math.round(years * 12),
    segValue(el('method-seg'), 'method') || 'equal-payment')));

  const lines = [
    label.title,
    `${label.loan}: ${money(principal, lang)}`,
    `${label.rate}: ${parts.map((p) => pct(p.rate, 2)).join(' / ')}`,
    `${label.years}: ${years} ${lang === 'zh' ? '年' : 'years'}`,
    `${label.method}: ${method}`,
    `${segValue(el('method-seg'), 'method') === 'equal-principal' ? label.first : label.monthly}: ${money(cur.payment, lang)}`,
    `${label.interest}: ${money(cur.totalInterest, lang)}`,
    `${label.total}: ${money(cur.totalPayment, lang)}`,
    `— ToolWild ${label.note}`,
  ];

  const ok = await copyText(lines.join('\n'));
  const btn = el('copy');
  flashLabel(btn?.querySelector('[data-role="copy-label"]'), ok ? (t.copied || 'OK') : (t.errorInput || 'Error'));
}

/* 入口放在文件末尾，避免 init 访问尚未初始化的常量 */
if (form) init();
