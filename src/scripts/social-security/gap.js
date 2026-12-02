/* 断缴分析：渲染与交互
 *
 * 这个页面不预测、不补偿，只做两件事：
 *   1. 算出断缴让达标时间推迟了多久（可精确计算）
 *   2. 把需要用户自己去核实的事列出来（不可代替判断的部分）
 */

import { legalRetireAge, minMonthsFor, formatYM } from '../logic/retirement.js';
import { toYM, ymToLabel, splitMonths, analyzeContribution, normalizeGaps } from '../logic/contribution.js';
import { paramValue } from '../../data/social-security/policy/index.js';
import { readUI, segValue, onInput, copyText, flashLabel } from '../finance/ui.js';

const ui = readUI('ss-ui-contribution-gap');
const lang = document.documentElement.dataset.lang === 'zh' ? 'zh' : 'en';
const $ = (sel, root = document) => root.querySelector(sel);

const form = $('[data-role="form"]');
if (form) init();

function init() {
  const el = (role) => $(`[data-role="${role}"]`, form);
  const errorBox = el('error');

  function category() {
    if (segValue(form, 'gender') === 'male') return 'male';
    return segValue(form, 'orig') === '50' ? 'female50' : 'female55';
  }

  const ym = (yEl, mEl) => toYM(Number(yEl.value), Number(mEl.value));

  function fmt(total) {
    const s = splitMonths(total);
    return lang === 'zh' ? `${s.years} 年 ${s.months} 个月` : `${s.years} yr ${s.months} mo`;
  }

  function render() {
    el('original-block').hidden = segValue(form, 'gender') !== 'female';

    const by = Number(el('birthYear').value);
    const bm = Number(el('birthMonth').value);
    const r = legalRetireAge({ birthYear: by, birthMonth: bm, category: category() });
    if (!r.valid) {
      errorBox.hidden = false;
      errorBox.textContent = ui.errBirth;
      ['kv-gap-len', 'kv-total', 'kv-min', 'kv-base', 'kv-actual', 'kv-delay'].forEach((k) => {
        $(`[data-role="${k}"]`).textContent = '—';
      });
      $('[data-role="hero-value"]').textContent = '—';
      return;
    }
    errorBox.hidden = true;

    const paid = Math.max(0, Math.round(Number(el('paidMonths').value) || 0));
    const gapFrom = ym(el('gapFromYear'), el('gapFromMonth'));
    const gapTo = ym(el('gapToYear'), el('gapToMonth'));
    const resume = ym(el('resumeYear'), el('resumeMonth'));
    const retireYM = toYM(r.retireYear, r.retireMonth);

    const norm = normalizeGaps([{ fromYM: gapFrom, toYM: gapTo }]);
    if (!norm.valid) {
      errorBox.hidden = false;
      errorBox.textContent = lang === 'zh' ? '断缴结束月份不能早于开始月份' : 'The gap must end after it starts';
      return;
    }
    const gaps = norm.gaps;
    const gapLen = gaps.reduce((n, g) => n + (g.to - g.from + 1), 0);

    /* 两个情形放在同一条时间轴上比，只有「断缴期间缴没缴」这一个变量不同：
     *   有断缴：累计 paid 个月，从 resume 起继续缴
     *   没断缴：累计 paid + 断缴月数，同样从 resume 起继续缴
     * 如果改成「没断缴就从断缴起点开始缴」，等于同时改了起缴时间，
     * 算出来的推迟会是断缴月数的两倍，用户看不懂，也不是他问的问题。 */
    const withGap = analyzeContribution({ actualMonths: paid, deemedMonths: 0, resumeYM: resume, retireYM, gaps });
    const noGap = analyzeContribution({ actualMonths: paid + gapLen, deemedMonths: 0, resumeYM: resume, retireYM, gaps: [] });
    if (!withGap.valid) return;

    let delay = 0;
    if (noGap.satisfied) {
      /* 没断缴的话现在就已经够了，推迟量就是当前缺口 */
      delay = withGap.gapMonths;
    } else if (withGap.reachYM && noGap.reachYM) {
      delay = withGap.reachYM - noGap.reachYM;
    }

    $('[data-role="kv-gap-len"]').textContent = fmt(gapLen);
    $('[data-role="kv-total"]').textContent = fmt(withGap.total);
    $('[data-role="kv-min"]').textContent = `${minMonthsFor(r.retireYear) / 12} ${lang === 'zh' ? '年' : 'years'}`;
    $('[data-role="kv-base"]').textContent = noGap.reachYM
      ? ymToLabel(noGap.reachYM, lang)
      : (lang === 'zh' ? '本来已满足' : 'Already met');
    $('[data-role="kv-actual"]').textContent = withGap.reachYM ? ymToLabel(withGap.reachYM, lang) : (withGap.satisfied ? (lang === 'zh' ? '已满足' : 'Met') : '—');
    $('[data-role="kv-delay"]').textContent = delay > 0 ? fmt(delay) : ui.noGap;

    $('[data-role="hero-value"]').textContent = delay > 0 ? fmt(delay) : '0';
    $('[data-role="hero-sub"]').textContent = delay > 0
      ? (lang === 'zh' ? `达标注日期从 ${ymToLabel(noGap.reachYM, 'zh')} 推到 ${ymToLabel(withGap.reachYM, 'zh')}` : `from ${ymToLabel(noGap.reachYM, 'en')} to ${ymToLabel(withGap.reachYM, 'en')}`)
      : '';

    /* region 是 select，不是 radio 组，不能用 segValue（它只查 checked 的 input） */
    renderRegionNote(el('region').value);
  }

  /* 地区提示：厦门有核实过的「连续缴纳」要求，其他地区没有，明确说明不代答 */
  function renderRegionNote(region) {
    const box = $('[data-role="region-note"]');
    const title = $('[data-role="region-note-title"]');
    const text = $('[data-role="region-note-text"]');
    if (region !== 'CN-FJ-XM') {
      box.hidden = true;
      return;
    }
    const islandIn = paramValue({ region, policyType: 'settlement', name: 'continuous_insurance.island_in_years', asOf: '2026-12-02' });
    const islandOut = paramValue({ region, policyType: 'settlement', name: 'continuous_insurance.island_out_months', asOf: '2026-12-02' });
    box.hidden = false;
    title.textContent = lang === 'zh' ? '厦门的「连续缴纳」要求' : 'Continuous contribution rules in Xiamen';
    if (islandIn === null || islandOut === null) {
      text.textContent = lang === 'zh' ? '该地区的连续缴纳要求未核实到原文，请以当地公布为准。' : 'The continuous contribution rules for this region are not verified here.';
      return;
    }
    text.textContent = lang === 'zh'
      ? `落户方面：思明区、湖里区要求连续缴纳社会保险满 ${islandIn} 年且申请时在保；集美、海沧、同安、翔安要求连续满 ${islandOut} 个月（另有满 3 个月加租赁备案居住登记的路径）。断缴会打断「连续」，但对养老保险的「累计」没有影响。`
      : `For residence permits, Siming and Huli require ${islandIn} years of continuous contributions and cover at the time of application; Jimei, Haicang, Tong'an and Xiang'an require ${islandOut} months. A break interrupts continuity but does not reduce the pension total.`;
  }

  onInput([
    el('birthYear'), el('birthMonth'), el('paidMonths'),
    el('gapFromYear'), el('gapFromMonth'), el('gapToYear'), el('gapToMonth'),
    el('resumeYear'), el('resumeMonth'),
  ], render);
  form.querySelectorAll('input[type="radio"]').forEach((x) => x.addEventListener('change', render));
  el('region').addEventListener('change', render);

  el('reset').addEventListener('click', () => {
    el('birthYear').value = '1985';
    el('birthMonth').value = '6';
    form.querySelector('input[name="gender"][value="male"]').checked = true;
    form.querySelector('input[name="cat"][value="employee"]').checked = true;
    form.querySelector('input[name="orig"][value="55"]').checked = true;
    el('paidMonths').value = '96';
    el('gapFromYear').value = '2027';
    el('gapFromMonth').value = '1';
    el('gapToYear').value = '2028';
    el('gapToMonth').value = '6';
    el('resumeYear').value = '2028';
    el('resumeMonth').value = '7';
    el('region').value = 'CN';
    render();
  });

  el('copy').addEventListener('click', async () => {
    const lines = lang === 'zh'
      ? [
        `断缴月数：${$('[data-role="kv-gap-len"]').textContent}`,
        `当前累计缴费：${$('[data-role="kv-total"]').textContent}`,
        `不断缴的达标注月份：${$('[data-role="kv-base"]').textContent}`,
        `有断缴的达标注月份：${$('[data-role="kv-actual"]').textContent}`,
        `推迟：${$('[data-role="kv-delay"]').textContent}`,
        '（断缴不清零，年限累计计算；能否补缴需向参保地经办机构核实）',
      ].join('\n')
      : [
        `Gap: ${$('[data-role="kv-gap-len"]').textContent}`,
        `Contribution total: ${$('[data-role="kv-total"]').textContent}`,
        `Qualifying date without gap: ${$('[data-role="kv-base"]').textContent}`,
        `Qualifying date with gap: ${$('[data-role="kv-actual"]').textContent}`,
        `Delay: ${$('[data-role="kv-delay"]').textContent}`,
        '(A gap does not reset years; whether it can be back-paid must be confirmed locally)',
      ].join('\n');
    const ok = await copyText(lines);
    flashLabel($('[data-role="copy-label"]', form), ok ? ui.copied : ui.copyFail);
  });

  render();
}
