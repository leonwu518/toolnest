/* 医保退休年限：渲染与交互
 *
 * 关键行为：选到没有参数支撑的地区时，清空全部结果并显示「待核实」——
 * 不允许拿厦门的 25/20 去算福州的人。这个分支是页面存在的前提。
 */

import { medicalGap, medicalReady, splitMonths } from '../logic/contribution.js';
import { readUI, segValue, onInput, copyText, flashLabel } from '../finance/ui.js';

const ui = readUI('ss-ui-medical-insurance');
const lang = document.documentElement.dataset.lang === 'zh' ? 'zh' : 'en';
const $ = (sel, root = document) => root.querySelector(sel);

const form = $('[data-role="form"]');
if (form) init();

function init() {
  const el = (role) => $(`[data-role="${role}"]`, form);
  const missing = $('[data-role="missing"]');
  const earlyNote = $('[data-role="early-note"]');

  const yrs = (yEl, mEl) => Math.max(0, Math.round((Number(yEl.value) || 0) * 12 + (Number(mEl.value) || 0)));

  function fmtM(months) {
    const s = splitMonths(months);
    return lang === 'zh' ? `${s.years} 年 ${s.months} 个月` : `${s.years} yr ${s.months} mo`;
  }

  function clearAll() {
    ['kv-req-local', 'kv-req-total', 'kv-local', 'kv-total', 'kv-blocker'].forEach((k) => {
      $(`[data-role="${k}"]`).textContent = '—';
    });
    $('[data-role="hero-value"]').textContent = '—';
    $('[data-role="hero-sub"]').textContent = '';
  }

  function render() {
    const region = segValue(form, 'region') || el('region').value;
    const gender = segValue(form, 'gender');
    const early = segValue(form, 'early') === 'yes';

    earlyNote.hidden = !early;

    if (!medicalReady(region)) {
      clearAll();
      missing.hidden = false;
      $('[data-role="missing-title"]').textContent = ui.regionTodo;
      $('[data-role="missing-text"]').textContent = ui.regionMissing;
      missing.classList.add('is-warn');
      return;
    }

    const local = yrs(el('localYear'), el('localMonth'));
    const total = yrs(el('totalYear'), el('totalMonth'));
    const m = medicalGap({ region, gender, localActualMonths: local, totalMonths: total, earlyRetire: early });
    if (!m.valid) {
      clearAll();
      missing.hidden = false;
      $('[data-role="missing-title"]').textContent = ui.regionTodo;
      $('[data-role="missing-text"]').textContent = ui.regionMissing;
      return;
    }

    missing.hidden = false;
    if (m.satisfied) {
      missing.classList.remove('is-warn');
      $('[data-role="missing-title"]').textContent = ui.satisfied;
      $('[data-role="missing-text"]').textContent = ui.satisfiedNote;
    } else {
      missing.classList.add('is-warn');
      /* 下面 h2 已经完整讲过「年限不足怎么办」，这里只留一句，避免同一段话在屏上出现两次 */
      $('[data-role="missing-title"]').textContent = early
        ? ui.earlyTitle
        : (lang === 'zh' ? `还差 ${fmtM(m.gap)}` : `${fmtM(m.gap)} short`);
      $('[data-role="missing-text"]').textContent = early ? ui.earlyText : ui.shortfallNote;
    }

    $('[data-role="kv-req-local"]').textContent = `${m.requiredLocalYears} ${lang === 'zh' ? '年' : 'years'}`;
    $('[data-role="kv-req-total"]').textContent = `${m.requiredTotalYears} ${lang === 'zh' ? '年' : 'years'}`;
    $('[data-role="kv-local"]').textContent = fmtM(m.local);
    $('[data-role="kv-total"]').textContent = fmtM(m.total);
    $('[data-role="kv-blocker"]').textContent = m.blocker === 'none'
      ? ui.blockerNone
      : (m.blocker === 'total' ? ui.blockerTotal : ui.blockerLocal);

    if (early) {
      /* 递减公式未公开，不给缺口数字，避免用户拿一个不知道打了几折的数去做决定 */
      $('[data-role="hero-value"]').textContent = '—';
      $('[data-role="hero-sub"]').textContent = ui.earlyText;
    } else if (m.satisfied) {
      $('[data-role="hero-value"]').textContent = lang === 'zh' ? '已满足' : 'Met';
      $('[data-role="hero-sub"]').textContent = '';
    } else {
      $('[data-role="hero-value"]').textContent = fmtM(m.gap);
      $('[data-role="hero-sub"]').textContent = `${ui.kBlocker}: ${m.blocker === 'total' ? ui.blockerTotal : ui.blockerLocal}`;
    }
  }

  onInput([el('localYear'), el('localMonth'), el('totalYear'), el('totalMonth')], render);
  form.querySelectorAll('input[type="radio"]').forEach((x) => x.addEventListener('change', render));
  el('region').addEventListener('change', render);

  el('reset').addEventListener('click', () => {
    el('region').value = 'CN-FJ-XM';
    form.querySelector('input[name="gender"][value="male"]').checked = true;
    form.querySelector('input[name="early"][value="no"]').checked = true;
    el('localYear').value = '6';
    el('localMonth').value = '0';
    el('totalYear').value = '15';
    el('totalMonth').value = '0';
    render();
  });

  el('copy').addEventListener('click', async () => {
    const lines = lang === 'zh'
      ? [
        `要求：本市实际 ${$('[data-role="kv-req-local"]').textContent} + 累计 ${$('[data-role="kv-req-total"]').textContent}`,
        `已缴：本市实际 ${$('[data-role="kv-local"]').textContent}，累计 ${$('[data-role="kv-total"]').textContent}`,
        `缺口：${$('[data-role="hero-value"]').textContent}`,
        `卡在：${$('[data-role="kv-blocker"]').textContent}`,
        '（按厦门市职工医疗保险实施细则推算，以医保经办机构核定为准）',
      ].join('\n')
      : [
        `Required: ${$('[data-role="kv-req-local"]').textContent} local + ${$('[data-role="kv-req-total"]').textContent} total`,
        `Paid: ${$('[data-role="kv-local"]').textContent} local, ${$('[data-role="kv-total"]').textContent} total`,
        `Shortfall: ${$('[data-role="hero-value"]').textContent}`,
        `Binding condition: ${$('[data-role="kv-blocker"]').textContent}`,
        '(Estimated from the Xiamen employee medical insurance rules; the local office determines the official figure)',
      ].join('\n');
    const ok = await copyText(lines);
    flashLabel($('[data-role="copy-label"]', form), ok ? ui.copied : ui.copyFail);
  });

  render();
}
