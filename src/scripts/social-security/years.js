/* 缴费年限计算器：渲染与交互 */

import { legalRetireAge, minYearsFor, minMonthsFor, formatYM } from '../logic/retirement.js';
import { toYM, ymToLabel, splitMonths, analyzeContribution, comparePlans } from '../logic/contribution.js';
import { readUI, segValue, onInput, copyText, flashLabel } from '../finance/ui.js';

const ui = readUI('ss-ui-contribution-years');
const lang = document.documentElement.dataset.lang === 'zh' ? 'zh' : 'en';
const $ = (sel, root = document) => root.querySelector(sel);

const form = $('[data-role="form"]');
if (form) init();

function init() {
  const el = (role) => $(`[data-role="${role}"]`, form);
  const errorBox = el('error');
  const statusCard = $('[data-role="status-card"]');

  function category() {
    if (segValue(form, 'gender') === 'male') return 'male';
    return segValue(form, 'orig') === '50' ? 'female50' : 'female55';
  }

  function months(yearEl, monthEl) {
    const y = Number(yearEl.value);
    const m = Number(monthEl.value);
    if (!Number.isFinite(y) || !Number.isFinite(m)) return 0;
    return Math.max(0, y * 12 + m);
  }

  function render() {
    const origBlock = el('original-block');
    origBlock.hidden = segValue(form, 'gender') !== 'female';

    const by = Number(el('birthYear').value);
    const bm = Number(el('birthMonth').value);
    const cat = category();
    const r = legalRetireAge({ birthYear: by, birthMonth: bm, category: cat });

    if (!r.valid) {
      errorBox.hidden = false;
      errorBox.textContent = ui.errBirth;
      ['kv-retire', 'kv-min', 'kv-gap', 'kv-reach', 'kv-actual', 'kv-deemed', 'kv-total'].forEach((k) => {
        $(`[data-role="${k}"]`).textContent = '—';
      });
      $('[data-role="hero-value"]').textContent = '—';
      statusCard.hidden = true;
      return;
    }
    errorBox.hidden = true;

    const actual = months(el('actualYear'), el('actualMonth'));
    const deemed = months(el('deemedYear'), el('deemedMonth'));
    const resume = toYM(Number(el('resumeYear').value), Number(el('resumeMonth').value));
    const retireYM = toYM(r.retireYear, r.retireMonth);
    const minMonths = minMonthsFor(r.retireYear);

    const a = analyzeContribution({ actualMonths: actual, deemedMonths: deemed, resumeYM: resume, retireYM });

    $('[data-role="hero-value"]').textContent = fmtYM(a.total);
    $('[data-role="hero-sub"]').textContent = a.total % 12 ? `${Math.floor(a.total / 12)} yr ${a.total % 12} mo` : '';
    $('[data-role="kv-retire"]').textContent = formatYM(r.retireYear, r.retireMonth, lang);
    $('[data-role="kv-min"]').textContent = minMonths === null ? '—' : `${minMonths / 12} ${ui.unitYear}`;
    $('[data-role="kv-actual"]').textContent = fmtYM(actual);
    $('[data-role="kv-deemed"]').textContent = fmtYM(deemed);
    $('[data-role="kv-total"]').textContent = fmtYM(a.total);

    statusCard.hidden = false;
    if (a.satisfied) {
      $('[data-role="kv-gap"]').textContent = lang === 'zh' ? '已满足' : 'Met';
      $('[data-role="kv-reach"]').textContent = '—';
      $('[data-role="status-title"]').textContent = ui.satisfied;
      $('[data-role="status-text"]').textContent = ui.satisfiedNote;
      statusCard.classList.remove('is-warn');
    } else {
      $('[data-role="kv-gap"]').textContent = fmtYM(a.gapMonths);
      $('[data-role="kv-reach"]').textContent = a.reachYM ? ymToLabel(a.reachYM, lang) : '—';
      if (a.reachBeforeRetire === false) {
        $('[data-role="status-title"]').textContent = ui.notEnoughAtRetire;
        $('[data-role="status-text"]').textContent = ui.notEnoughNote;
        statusCard.classList.add('is-warn');
      } else {
        $('[data-role="status-title"]').textContent = `${ui.kReach}: ${a.reachYM ? ymToLabel(a.reachYM, lang) : '—'}`;
        $('[data-role="status-text"]').textContent = lang === 'zh'
          ? `距离退休（${formatYM(r.retireYear, r.retireMonth, 'zh')}）还有 ${monthsBetweenLabel(a.reachYM, retireYM)}，时间上是够的。`
          : `That is ${monthsBetweenLabel(a.reachYM, retireYM)} before your expected retirement in ${formatYM(r.retireYear, r.retireMonth, 'en')}.`;
        statusCard.classList.remove('is-warn');
      }
    }

    renderPlans(a, actual, deemed, retireYM);
    highlightYear(r.retireYear);
  }

  function monthsBetweenLabel(a, b) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return '—';
    const n = Math.abs(b - a);
    const s = splitMonths(n);
    return lang === 'zh' ? `${s.years} 年 ${s.months} 个月` : `${s.years} yr ${s.months} mo`;
  }

  function fmtYM(total) {
    if (!Number.isFinite(total)) return '—';
    const s = splitMonths(total);
    return lang === 'zh' ? `${s.years} 年 ${s.months} 个月` : `${s.years} yr ${s.months} mo`;
  }

  const planBody = $('[data-role="plan-body"]');
  function renderPlans(a, actual, deemed, retireYM) {
    if (!planBody) return;
    const resume = toYM(Number(el('resumeYear').value), Number(el('resumeMonth').value));
    const plans = comparePlans({
      actualMonths: actual, deemedMonths: deemed, retireYM,
      planYMs: [resume, resume + 12, resume + 36],
    });
    const names = [ui.planA, ui.planB, ui.planC];
    planBody.innerHTML = plans.map((p, i) => {
      const reach = p.valid && p.reachYM ? ymToLabel(p.reachYM, lang) : (p.valid ? (lang === 'zh' ? '已满足' : 'Met') : '—');
      const delta = p.deltaMonths > 0
        ? (lang === 'zh' ? `晚 ${p.deltaMonths} 个月` : `${p.deltaMonths} months`)
        : '—';
      return `<tr><td>${names[i]}</td><td>${ymToLabel(p.startYM, lang)}</td><td>${reach}</td><td>${delta}</td></tr>`;
    }).join('');
  }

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
    for (const tr of body.querySelectorAll('tr')) tr.classList.toggle('is-accent-row', Number(tr.dataset.year) === year);
  }

  onInput([
    el('birthYear'), el('birthMonth'), el('actualYear'), el('actualMonth'),
    el('deemedYear'), el('deemedMonth'), el('resumeYear'), el('resumeMonth'),
  ], render);
  form.querySelectorAll('input[type="radio"]').forEach((x) => x.addEventListener('change', render));

  el('reset').addEventListener('click', () => {
    el('birthYear').value = '1985';
    el('birthMonth').value = '6';
    form.querySelector('input[name="gender"][value="male"]').checked = true;
    form.querySelector('input[name="cat"][value="employee"]').checked = true;
    form.querySelector('input[name="orig"][value="55"]').checked = true;
    el('actualYear').value = '8';
    el('actualMonth').value = '0';
    el('deemedYear').value = '0';
    el('deemedMonth').value = '0';
    el('resumeYear').value = '2026';
    el('resumeMonth').value = '1';
    render();
  });

  el('copy').addEventListener('click', async () => {
    const text = lang === 'zh'
      ? [
        `当前累计缴费：${$('[data-role="kv-total"]').textContent}`,
        `预计退休年月：${$('[data-role="kv-retire"]').textContent}`,
        `最低缴费年限：${$('[data-role="kv-min"]').textContent}`,
        `还差：${$('[data-role="kv-gap"]').textContent}`,
        `预计达标月份：${$('[data-role="kv-reach"]').textContent}`,
        '（按公开政策条文推算，仅供参考，以社保经办机构核定为准）',
      ].join('\n')
      : [
        `Contribution total: ${$('[data-role="kv-total"]').textContent}`,
        `Expected retirement: ${$('[data-role="kv-retire"]').textContent}`,
        `Minimum required: ${$('[data-role="kv-min"]').textContent}`,
        `Still needed: ${$('[data-role="kv-gap"]').textContent}`,
        `Reaches threshold: ${$('[data-role="kv-reach"]').textContent}`,
        '(Estimated from published policy; the social insurance office determines the official figure)',
      ].join('\n');
    const ok = await copyText(text);
    flashLabel($('[data-role="copy-label"]', form), ok ? ui.copied : ui.copyFail);
  });

  render();
}
