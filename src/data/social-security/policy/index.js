/**
 * 政策参数查询层
 *
 * 查找顺序：市级 → 省级 → 全国 → 返回 null。
 *
 * 返回 null 是整个模块的安全阀。调用方拿到 null 必须走「提示用户查询当地经办机构」
 * 的分支，不允许 `?? 15` 这类兜底——一旦兜底，「不得把一个地区的参数套用到全国」
 * 就从一条硬规则退化成一句口号，而且出错时没有任何报错。
 *
 * 另一点：查询带 asOf（一般是预计退休年月）。已过期的参数查不到，
 * 而不是拿旧值凑合。福建 2025 年计发基数在 2026 年查不出来，是正确行为。
 */

import { CN_POLICY } from './cn.js';
import { FJ_POLICY } from './cn-fj.js';
import { XM_POLICY } from './cn-fj-xm.js';
import { validatePolicySet } from './schema.js';

export const ALL_POLICY = [...CN_POLICY, ...FJ_POLICY, ...XM_POLICY];

/** 地区注册表。ready 的判定由 tests/policy.test.js 反向校验：
 *  声明 ready 的地区必须能解析出该功能需要的全部参数，否则测试失败。 */
export const REGIONS = [
  { id: 'CN',      name: { zh: '全国',   en: 'China (national)' }, level: 0, medicalReady: false, pensionReady: false },
  { id: 'CN-FJ',   name: { zh: '福建省', en: 'Fujian' },           level: 1, medicalReady: false, pensionReady: false },
  { id: 'CN-FJ-XM', name: { zh: '厦门市', en: 'Xiamen' },          level: 2, medicalReady: true,  pensionReady: false },
];

/* 全站统一的「政策查询基准日」。
 * 政策会变，但一张页面在某个构建点上必须给出确定的答案，
 * 所以查询基准固定在构建日，页面上把这一天印出来给用户看。 */
export const POLICY_AS_OF = '2026-12-02';

export const REGION_IDS = REGIONS.map((r) => r.id);
export const regionById = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

/** 祖先链：CN-FJ-XM → ['CN-FJ-XM','CN-FJ','CN'] */
export function regionChain(regionId) {
  const id = String(regionId || '').trim();
  if (!id) return [];
  const parts = id.split('-');
  const out = [];
  for (let i = parts.length; i >= 1; i -= 1) out.push(parts.slice(0, i).join('-'));
  return out;
}

const DAY = (d) => String(d || '').slice(0, 10);

function isLive(entry, asOf) {
  const on = DAY(asOf);
  if (!on) return true;
  if (DAY(entry.effective_date) > on) return false;
  if (entry.expiry_date && DAY(entry.expiry_date) < on) return false;
  return true;
}

/**
 * 取一条参数
 * @returns {object|null} null 表示「这个地区没有这条已生效参数」，调用方必须自行处理
 */
export function resolveParam({ region, policyType, name, asOf = null }) {
  for (const r of regionChain(region)) {
    const hit = ALL_POLICY.find(
      (e) => e.region === r && e.policy_type === policyType && e.parameter_name === name && isLive(e, asOf),
    );
    if (hit) return hit;
  }
  return null;
}

/** 取参数值；查不到返回 null（保留 id 与来源信息的版本用 resolveParam） */
export function paramValue(opts) {
  const hit = resolveParam(opts);
  return hit ? hit.value : null;
}

/** 按 applies_to 收窄查询：例如先找 total_male，找不到再找不分性别的 total */
export function resolvePersonParam({ region, policyType, nameCandidates, gender, asOf = null }) {
  for (const name of nameCandidates) {
    const hit = resolveParam({ region, policyType, name, asOf });
    if (!hit) continue;
    const a = hit.applies_to || {};
    if (a.gender && gender && a.gender !== gender) continue;
    return hit;
  }
  return null;
}

/** 兼容旧名：语义更明确的 resolvePersonParam */
export const resolveForPerson = resolvePersonParam;

/** 该地区在某功能下是否可用；用于地区选择器置灰 */
export function regionReady(regionId, feature) {
  const r = regionById[regionId];
  if (!r) return false;
  return feature === 'medical' ? r.medicalReady === true : r.pensionReady === true;
}

/** 页面展示用：只显示到年份，避免「2022-01-01」这种精确到日、实际未核到日的虚假精确 */
export function effectiveLabel(entry) {
  if (!entry) return '';
  return String(entry.effective_date || '').slice(0, 4);
}

/** 参数集完整性校验，供 check:project 与单测调用 */
export function policyErrors() {
  return validatePolicySet(ALL_POLICY, 'social-security policy');
}

/** 数据文件里所有出现过的年份，用来在页面上列「参数版本」 */
export function policyYears() {
  return [...new Set(ALL_POLICY.map((e) => String(e.effective_date).slice(0, 4)))].sort();
}
