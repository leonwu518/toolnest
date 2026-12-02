/* 法定退休年龄计算器：渲染与交互 */

import { legalRetireAge, flexibleWindow, minYearsFor, formatAge, formatYM } from '../logic/retirement.js';
import { readUI, segValue, onInput, copyText, flashLabel } from '../finance/ui.js';

const ui = readUI('ss-ui-retirement-age');
const lang = document.documentElement.dataset.lang === 'zh' ? 'zh' : 'en';
const $ = (sel, root = document) => root.querySelector(sel);

const form = $('[data-role="form"]');
if (form) init();

function init() {
  const el = (role) => $(`[data-role="${role}"]`, form);
  const birthYear = el('birthYear');
  const birthMonth = el('birthMonth');
  const catHint = el('cat-hint');
  const origBlock = el('original-block');
  const errorBox = el('error');

  let last = null;

  function category() {
    const cat = segValue(form, 'cat');
    if (cat === 'resident') return 'resident';
    if (segValue(form, 'gender') === 'male') return 'male';
    return segValue(form, 'orig') === '50' ? 'female50' : 'female55';
  }

  function syncVisibility() {
    const cat = segValue(form, 'cat');
    const gender = segValue(form, 'gender');
    catHint.hidden = cat !== 'resident';
    /* 女性职工与女性灵活就业都要选原法定年龄类别；男性与城乡居民不用 */
    origBlock.hidden = !(gender === 'female' && cat !== 'resident');
  }

  function render() {
    syncVisibility();
    const y = Number(birthYear.value);
    const m = Number(birthMonth.value);
    const cat = category();

    const r = legalRetireAge({ birthYear: y, birthMonth: m, category: cat });
    if (!r.valid) {
      errorBox.hidden = false;
      errorBox.textContent = ui.errBirth;
      $('[data-role="hero-value"]').textContent = '—';
      $('[data-role="hero-sub"]').textContent = '';
      ['kv-date', 'kv-delay', 'kv-original', 'kv-min'].forEach((k) => { $(`[data-role="${k}"]`).textContent = '—'; });
      $('[data-role="flex-early"]').textContent = '—';
      $('[data-role="flex-late"]').textContent = '—';
      last = null;
      return;
    }
    errorBox.hidden = true;

    $('[data-role="hero-value"]').textContent = formatAge(r.ageMonths, lang);
    /* 副标题原来显示「756 / 12」这种月数换算，除了写代码的人没人看得懂。
     * 改成一句话说清「从多少岁延到多少岁」，这才是用户想知道的信息。 */
    $('[data-role="hero-sub"]').textContent = r.noDelay
      ? ''
      : (lang === 'zh'
        ? `原法定 ${formatAge(r.originalAgeMonths, 'zh')}，延迟 ${r.delayMonths} 个月`
        : `from ${formatAge(r.originalAgeMonths, 'en')}, delayed ${r.delayMonths} months`);
    $('[data-role="kv-date"]').textContent = formatYM(r.retireYear, r.retireMonth, lang);
    $('[data-role="kv-delay"]').textContent = r.delayMonths === 0
      ? (lang === 'zh' ? '无延迟' : 'No delay')
      : (lang === 'zh' ? `${r.delayMonths} 个月` : `${r.delayMonths} months`);
    $('[data-role="kv-original"]').textContent = formatAge(r.originalAgeMonths, lang);

    const minYears = minYearsFor(r.retireYear);
    $('[data-role="kv-min"]').textContent = minYears === null
      ? '—'
      : (lang === 'zh' ? `${minYears} 年` : `${minYears} years`);

    const w = flexibleWindow({ ageMonths: r.ageMonths, category: cat, originalAgeMonths: r.originalAgeMonths });
    if (!w) {
      $('[data-role="flex-early"]').textContent = '—';
      $('[data-role="flex-late"]').textContent = '—';
      $('[data-role="flex-note"]').textContent = ui.flexNone;
    } else {
      const early = addMonths(y, m, w.earliestMonths);
      const late = addMonths(y, m, w.latestMonths);
      $('[data-role="flex-early"]').textContent = `${formatAge(w.earliestMonths, lang)} · ${formatYM(early.year, early.month, lang)}`;
      $('[data-role="flex-late"]').textContent = `${formatAge(w.latestMonths, lang)} · ${formatYM(late.year, late.month, lang)}`;
      $('[data-role="flex-note"]').textContent = `${ui.flexEarlyNote}；${ui.flexLateNote}`;
    }

    highlightYear(r.retireYear);
    last = { r, minYears, y, m, cat };
  }

  /* 逐年表：2028–2045，覆盖从「还有缓冲期」到「已封顶」的完整过程 */
  const body = $('[data-role="year-body"]');
  if (body) {
    const rows = [];
    for (let year = 2028; year <= 2045; year += 1) {
      const v = minYearsFor(year);
      if (v === null) continue;
      rows.push(`<tr data-year="${year}"><td>${year}</td><td>${lang === 'zh' ? `${v} 年` : `${v} years`}</td></tr>`);
    }
    body.innerHTML = rows.join('');
  }

  function highlightYear(year) {
    if (!body) return;
    for (const tr of body.querySelectorAll('tr')) {
      tr.classList.toggle('is-accent-row', Number(tr.dataset.year) === year);
    }
    const active = body.querySelector('tr.is-accent-row');
    if (active && active.scrollIntoView) {
      /* 表格在可滚动容器里，只滚容器不滚页面 */
      const wrap = active.closest('.fin-table-wrap');
      if (wrap) wrap.scrollTop = Math.max(0, active.offsetTop - wrap.clientHeight / 2);
    }
  }

  function addMonths(y, m, add) {
    const t = y * 12 + (m - 1) + add;
    return { year: Math.floor(t / 12), month: (t % 12) + 1 };
  }

  onInput([birthYear, birthMonth], render);
  form.querySelectorAll('input[type="radio"]').forEach((r) => r.addEventListener('change', render));

  el('reset').addEventListener('click', () => {
    birthYear.value = '1985';
    birthMonth.value = '6';
    form.querySelector('input[name="gender"][value="male"]').checked = true;
    form.querySelector('input[name="cat"][value="employee"]').checked = true;
    form.querySelector('input[name="orig"][value="55"]').checked = true;
    render();
  });

  el('copy').addEventListener('click', async () => {
    if (!last) return;
    const { r, minYears, y, m, cat } = last;
    const lines = lang === 'zh'
      ? [
        `出生年月：${y} 年 ${m} 月（${r.categoryLabel}）`,
        `改革后法定退休年龄：${formatAge(r.ageMonths, 'zh')}`,
        `预计退休年月：${formatYM(r.retireYear, r.retireMonth, 'zh')}`,
        `比改革前延迟：${r.delayMonths} 个月`,
        `退休当年最低缴费年限：${minYears} 年`,
        '（按 2025 年起实施的渐进式延迟退休办法推算，仅供参考）',
      ]
      : [
        `Born: ${y}-${String(m).padStart(2, '0')} (${r.categoryLabel})`,
        `Statutory retirement age: ${formatAge(r.ageMonths, 'en')}`,
        `Expected retirement: ${formatYM(r.retireYear, r.retireMonth, 'en')}`,
        `Delayed by: ${r.delayMonths} months`,
        `Minimum contribution years: ${minYears}`,
        '(Estimated under the phased increase from 2025; for reference only)',
      ];
    const ok = await copyText(lines.join('\n'));
    flashLabel($('[data-role="copy-label"]', form), ok ? ui.copied : ui.copyFail);
  });

  render();
}
