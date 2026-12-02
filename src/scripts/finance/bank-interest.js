/* 银行存款利息计算器
 * 单利 / 复利 / 活期按日，三种计息方式分别对应 logic 里的三个函数。
 */
import { simpleInterest, compoundInterest, demandDeposit, compareDeposits, toYears } from '../logic/finance.js';
import { readUI, money, pct, num, onInput, segValue, copyText, flashLabel } from './ui.js';

const t = readUI('fin-ui-bank');
const lang = document.documentElement.dataset.lang === 'en' ? 'en' : 'zh';
const el = (role) => document.querySelector(`[data-role="${role}"]`);

function init() {
  onInput([el('principal'), el('rate'), el('term'), el('days')], update);
  ['type-seg', 'itype-seg'].forEach((r) => el(r)?.addEventListener('change', () => { toggleFields(); update(); }));
  el('term-unit-select')?.addEventListener('change', update);
  el('perYear')?.addEventListener('change', update);
  el('dayBasis')?.addEventListener('change', update);
  el('quarterly')?.addEventListener('change', update);

  el('reset')?.addEventListener('click', reset);
  el('copy')?.addEventListener('click', copy);
  el('add-plan')?.addEventListener('click', () => { addPlan(); });

  toggleFields();
  buildCompare();
  update();
}

function toggleFields() {
  const isDemand = segValue(el('type-seg'), 'deptype') === 'demand';
  el('term-fixed').hidden = isDemand;
  el('term-demand').hidden = !isDemand;
  el('compound-fields').hidden = isDemand;
  el('quarterly-field').hidden = !isDemand;
  el('quarterly-hint').hidden = !isDemand;
  /* 复利频率只在选复利时出现 */
  const isCompound = segValue(el('itype-seg'), 'itype') === 'compound';
  el('peryear-field').hidden = isDemand || !isCompound;
}

function current() {
  const isDemand = segValue(el('type-seg'), 'deptype') === 'demand';
  const principal = num(el('principal'));
  const rate = num(el('rate'));
  const dayBasis = Number(el('dayBasis')?.value || 360);

  if (isDemand) {
    const days = Math.round(num(el('days')));
    const quarterly = !!el('quarterly')?.checked;
    const r = demandDeposit({ principal, annualRatePct: rate, days, dayBasis, quarterly });
    return { ...r, years: days / dayBasis, kind: 'demand' };
  }

  const unit = el('term-unit-select')?.value || 'year';
  const value = num(el('term'));
  const isCompound = segValue(el('itype-seg'), 'itype') === 'compound';
  const perYear = Number(el('perYear')?.value || 1);
  const r = isCompound
    ? compoundInterest({ principal, annualRatePct: rate, value, unit, perYear, dayBasis })
    : simpleInterest({ principal, annualRatePct: rate, value, unit, dayBasis });
  return { ...r, kind: isCompound ? 'compound' : 'simple' };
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

  el('hero-value').textContent = money(r.interest, lang);
  el('hero-sub').textContent = lang === 'zh'
    ? `到期金额 ${money(r.total, lang)} 元`
    : `Closing balance ${money(r.total, lang)}`;

  el('kv-principal').textContent = money(r.principal, lang);
  el('kv-interest').textContent = money(r.interest, lang);
  el('kv-total').textContent = money(r.total, lang);

  const years = r.years || 0;
  const ear = r.kind === 'compound' && r.effectiveAnnualRate !== undefined
    ? r.effectiveAnnualRate
    : (years > 0 ? (r.interest / r.principal / years) * 100 : 0);
  el('kv-ear').textContent = pct(ear, 3);
  el('kv-peryear').textContent = years > 0 ? money(r.interest / years, lang) : '—';

  updateCompare();
}

/* ---------- 方案对比 ---------- */
/* 三行都是 3 年、同一本金，只变「利率 × 计息方式」，对比才干净。
 * 复利频率跟随上方表单，避免表里表外两个口径。 */
const PLAN_DEFAULTS = [
  { label: lang === 'zh' ? '1.5% 复利' : '1.5% compound', principal: 100000, rate: 1.5, term: 3, type: 'compound' },
  { label: lang === 'zh' ? '2.1% 单利' : '2.1% simple', principal: 100000, rate: 2.1, term: 3, type: 'simple' },
  { label: lang === 'zh' ? '2.1% 复利' : '2.1% compound', principal: 100000, rate: 2.1, term: 3, type: 'compound' },
];

function buildCompare() {
  const body = el('compare-body');
  body.innerHTML = '';
  PLAN_DEFAULTS.forEach((p) => addPlan(p));
}

function addPlan(p = {}) {
  const body = el('compare-body');
  const tr = document.createElement('tr');
  const d = { label: '', principal: 100000, rate: 2, term: 1, type: 'simple', ...p };

  tr.innerHTML = `
    <td><input class="input" data-col="label" value="${escapeAttr(d.label)}" placeholder="${escapeAttr(t.planLabelPlaceholder)}" /></td>
    <td><input class="input" type="number" inputmode="decimal" data-col="principal" value="${d.principal}" /></td>
    <td><input class="input" type="number" inputmode="decimal" data-col="rate" value="${d.rate}" step="0.01" /></td>
    <td><input class="input" type="number" inputmode="decimal" data-col="term" value="${d.term}" /></td>
    <td><select class="select" data-col="type">
      <option value="simple"${d.type === 'simple' ? ' selected' : ''}>${t.typeSimple}</option>
      <option value="compound"${d.type === 'compound' ? ' selected' : ''}>${t.typeCompound}</option>
    </select></td>
    <td data-out="interest">—</td>
    <td data-out="total">—</td>
    <td data-out="diff">—</td>
    <td><button type="button" class="btn btn-ghost btn-sm" data-role="row-remove" title="${escapeAttr(t.removePlan)}">×</button></td>
  `;
  body.appendChild(tr);

  tr.querySelector('[data-role="row-remove"]')?.addEventListener('click', () => {
    if (body.children.length > 1) tr.remove();
    updateCompare();
  });
  tr.querySelectorAll('input, select').forEach((node) => node.addEventListener('input', updateCompare));
  updateCompare();
}

function escapeAttr(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function readPlans() {
  return Array.from(el('compare-body').children).map((tr) => ({
    label: tr.querySelector('[data-col="label"]')?.value || '',
    principal: num(tr.querySelector('[data-col="principal"]')),
    rate: num(tr.querySelector('[data-col="rate"]')),
    term: num(tr.querySelector('[data-col="term"]')),
    type: tr.querySelector('[data-col="type"]')?.value || 'simple',
  }));
}

function updateCompare() {
  const perYear = Number(el('perYear')?.value || 1);
  const rows = readPlans();
  const results = compareDeposits(rows.map((p) => ({
    label: p.label,
    principal: p.principal,
    annualRatePct: p.rate,
    value: p.term,
    unit: 'year',
    type: p.type,
    perYear,
  })));

  const first = results[0];
  Array.from(el('compare-body').children).forEach((tr, i) => {
    const r = results[i];
    const cells = {
      interest: tr.querySelector('[data-out="interest"]'),
      total: tr.querySelector('[data-out="total"]'),
      diff: tr.querySelector('[data-out="diff"]'),
    };
    if (!r || !r.valid) {
      cells.interest.textContent = '—';
      cells.total.textContent = '—';
      cells.diff.textContent = '—';
      return;
    }
    cells.interest.textContent = money(r.interest, lang);
    cells.total.textContent = money(r.total, lang);
    cells.diff.textContent = i === 0 || !first?.valid
      ? '—'
      : `${r.interest - first.interest >= 0 ? '+' : ''}${money(r.interest - first.interest, lang)}`;
  });
}

/* ---------- 重置 / 复制 ---------- */
function reset() {
  el('principal').value = '100000';
  el('rate').value = '2.1';
  el('term').value = '3';
  el('days').value = '365';
  el('term-unit-select').value = 'year';
  el('perYear').value = '12';
  el('dayBasis').value = '360';
  if (el('quarterly')) el('quarterly').checked = true;
  document.querySelectorAll('input[name="deptype"]')[0]?.click();
  document.querySelectorAll('input[name="itype"]')[0]?.click();
  toggleFields();
  buildCompare();
  update();
}

async function copy() {
  const r = current();
  if (!r.valid) return;
  const L = lang === 'zh'
    ? { title: '存款利息计算结果', principal: '本金', rate: '年利率', interest: '利息', total: '到期金额', note: '按输入利率静态测算' }
    : { title: 'Deposit interest result', principal: 'Principal', rate: 'Rate', interest: 'Interest', total: 'Closing balance', note: 'Static projection from the rate entered' };

  const lines = [
    L.title,
    `${L.principal}: ${money(r.principal, lang)}`,
    `${L.interest}: ${money(r.interest, lang)}`,
    `${L.total}: ${money(r.total, lang)}`,
    `— ToolWild (${L.note})`,
  ];
  const ok = await copyText(lines.join('\n'));
  flashLabel(el('copy-label'), ok ? (t.copied || 'OK') : (t.errorInput || 'Error'));
}

/* 入口放在文件末尾：init 会用到下面的 const 表，先调用会触发 TDZ */
if (el('form')) init();
