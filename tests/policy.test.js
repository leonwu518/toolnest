/**
 * 政策参数测试
 *
 * 三件事必须成立，否则整个模块的前提不成立：
 *   1. 每条参数都有 9 个必需字段，official 的必须有政府原文与摘录
 *   2. unverified 的必须没有值——不允许带着数字混进构建
 *   3. 地区之间不串味：查厦门特有的参数，福州必须查不到
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ALL_POLICY, REGIONS, regionChain, resolveParam, paramValue, resolveForPerson,
  regionReady, policyErrors, policyYears, effectiveLabel,
} from '../src/data/social-security/policy/index.js';
import { validatePolicyEntry, validatePolicySet, POLICY_TYPES } from '../src/data/social-security/policy/schema.js';

test('全部参数通过字段校验', () => {
  const errors = policyErrors();
  assert.deepEqual(errors, [], errors.join('\n'));
});

test('参数条数与类型分布符合预期', () => {
  assert.ok(ALL_POLICY.length >= 30, `只有 ${ALL_POLICY.length} 条`);
  const types = new Set(ALL_POLICY.map((e) => e.policy_type));
  for (const t of types) assert.ok(POLICY_TYPES.includes(t), `未知类型 ${t}`);
  assert.ok(types.has('retirement_age'));
  assert.ok(types.has('pension'));
  assert.ok(types.has('medical_insurance'));
});

test('每条参数都有 9 个必需字段且无 undefined', () => {
  const REQUIRED = ['region', 'policy_type', 'parameter_name', 'value', 'effective_date',
    'expiry_date', 'official_source', 'verified_at', 'verification_status'];
  for (const e of ALL_POLICY) {
    for (const k of REQUIRED) assert.ok(k in e, `${e.id} 缺 ${k}`);
    assert.notEqual(e.value, undefined, `${e.id} value 是 undefined`);
    assert.ok(e.official_source.title, `${e.id} 缺来源标题`);
    assert.ok(e.official_source.url, `${e.id} 缺来源链接`);
  }
});

test('official 参数必须指向政府域名并能摘出原文', () => {
  const official = ALL_POLICY.filter((e) => e.verification_status === 'official');
  assert.ok(official.length >= 20, `official 只有 ${official.length} 条`);
  for (const e of official) {
    assert.match(e.official_source.url, /^https:\/\/([a-z0-9-]+\.)+gov\.cn(\/|$)/i, `${e.id} 来源不是政府域名`);
    assert.ok(String(e.official_source.quoted || '').length >= 10, `${e.id} 没有摘录原文`);
  }
});

test('地区隔离：福州查不到厦门特有的医保年限', () => {
  for (const name of ['retire_min_years.total_male', 'retire_min_years.local_actual', 'shortfall.handling']) {
    const hit = resolveParam({ region: 'CN-FJ-FZ', policyType: 'medical_insurance', name });
    assert.equal(hit, null, `${name} 被福州查到了，说明参数挂错了层级`);
  }
});

test('地区隔离：厦门能查到自己的医保年限，且男女不同', () => {
  const male = paramValue({ region: 'CN-FJ-XM', policyType: 'medical_insurance', name: 'retire_min_years.total_male' });
  const female = paramValue({ region: 'CN-FJ-XM', policyType: 'medical_insurance', name: 'retire_min_years.total_female' });
  assert.equal(male, 25);
  assert.equal(female, 20);
  assert.notEqual(male, female, '厦门男女标准不同，合并成一个数就是错的');
});

test('地区隔离：全国层级查不到任何市级参数', () => {
  for (const e of ALL_POLICY.filter((x) => x.region === 'CN-FJ-XM')) {
    const hit = resolveParam({ region: 'CN', policyType: e.policy_type, name: e.parameter_name });
    if (hit) assert.notEqual(hit.region, 'CN-FJ-XM', `${e.parameter_name} 从全国层级取到了厦门值`);
  }
});

test('地域链正确', () => {
  assert.deepEqual(regionChain('CN-FJ-XM'), ['CN-FJ-XM', 'CN-FJ', 'CN']);
  assert.deepEqual(regionChain('CN'), ['CN']);
  assert.deepEqual(regionChain(''), []);
});

test('过期参数查不到：2025 年计发基数在 2026 年不再返回', () => {
  assert.equal(paramValue({ region: 'CN-FJ', policyType: 'pension', name: 'calc_base.2025', asOf: '2025-06-01' }), 7932);
  assert.equal(paramValue({ region: 'CN-FJ', policyType: 'pension', name: 'calc_base.2025', asOf: '2026-12-02' }), null);
});

test('未生效参数查不到：落户新规 2025-11-01 前不返回', () => {
  const name = 'continuous_insurance.island_in_years';
  assert.equal(paramValue({ region: 'CN-FJ-XM', policyType: 'settlement', name, asOf: '2025-06-01' }), null);
  assert.equal(paramValue({ region: 'CN-FJ-XM', policyType: 'settlement', name, asOf: '2026-12-02' }), 2);
});

test('按性别收窄：找不到对应性别时返回 null 而不是拿异性值', () => {
  const hit = resolveForPerson({
    region: 'CN-FJ-XM', policyType: 'medical_insurance',
    nameCandidates: ['retire_min_years.total_other'], gender: 'male',
  });
  assert.equal(hit, null);
});

test('地区就绪声明与实际参数一致：声明 medicalReady 的必须能取到全部必需项', () => {
  const NEEDED = ['retire_min_years.total_male', 'retire_min_years.total_female', 'retire_min_years.local_actual'];
  for (const r of REGIONS.filter((x) => x.medicalReady)) {
    for (const name of NEEDED) {
      const v = paramValue({ region: r.id, policyType: 'medical_insurance', name, asOf: '2026-12-02' });
      assert.notEqual(v, null, `${r.id} 声明医保可用，但取不到 ${name}`);
    }
  }
  for (const r of REGIONS.filter((x) => !x.medicalReady)) {
    const any = NEEDED.some((name) => paramValue({ region: r.id, policyType: 'medical_insurance', name, asOf: '2026-12-02' }) !== null);
    assert.equal(any, false, `${r.id} 声明医保不可用，却能取到参数——声明与数据不一致`);
  }
});

test('regionReady 对未注册地区返回 false', () => {
  assert.equal(regionReady('CN-FJ-FZ', 'medical'), false);
  assert.equal(regionReady('CN-FJ-XM', 'medical'), true);
  assert.equal(regionReady('XX', 'medical'), false);
});

test('校验器能拦下未核实却带数字的参数', () => {
  const errors = validatePolicyEntry({
    region: 'CN', policy_type: 'pension', parameter_name: 'x.y', value: 15, unit: 'year',
    effective_date: '2025-01-01', expiry_date: null,
    official_source: { title: '某文件', url: 'https://www.gov.cn/a' },
    verified_at: '2026-12-02', verification_status: 'unverified', applies_to: {},
  });
  assert.ok(errors.some((e) => e.includes('value 必须为 null')), errors.join(';'));
});

test('校验器能拦下非政府域名的 official', () => {
  const errors = validatePolicyEntry({
    region: 'CN', policy_type: 'pension', parameter_name: 'x.y', value: 15, unit: 'year',
    effective_date: '2025-01-01', expiry_date: null,
    official_source: { title: '某博客', url: 'https://blog.example.com/post', quoted: '这是一段足够长的所谓原文引用' },
    verified_at: '2026-12-02', verification_status: 'official', applies_to: {},
  });
  assert.ok(errors.some((e) => e.includes('政府域名')), errors.join(';'));
});

test('校验器能拦下缺 applies_to 的参数', () => {
  const errors = validatePolicyEntry({
    region: 'CN', policy_type: 'pension', parameter_name: 'x.y', value: 15, unit: 'year',
    effective_date: '2025-01-01', expiry_date: null,
    official_source: { title: '某文件', url: 'https://www.gov.cn/a', quoted: '这是一段足够长的原文引用内容' },
    verified_at: '2026-12-02', verification_status: 'official',
  });
  assert.ok(errors.some((e) => e.includes('applies_to')), errors.join(';'));
});

test('校验器能拦下 expiry 早于 effective', () => {
  const errors = validatePolicyEntry({
    region: 'CN', policy_type: 'pension', parameter_name: 'x.y', value: 15, unit: 'year',
    effective_date: '2025-01-01', expiry_date: '2024-01-01',
    official_source: { title: '某文件', url: 'https://www.gov.cn/a', quoted: '这是一段足够长的原文引用内容' },
    verified_at: '2026-12-02', verification_status: 'official', applies_to: {},
  });
  assert.ok(errors.some((e) => e.includes('expiry_date')), errors.join(';'));
});

test('批量校验能发现重复 id', () => {
  const e = ALL_POLICY[0];
  const errors = validatePolicySet([e, { ...e }], 'dup');
  assert.ok(errors.some((x) => x.includes('重复')), errors.join(';'));
});

test('生效年份只取到年，不显示到日', () => {
  const e = ALL_POLICY.find((x) => x.region === 'CN-FJ-XM' && x.policy_type === 'medical_insurance');
  assert.match(effectiveLabel(e), /^\d{4}$/);
});

test('参数年份覆盖 2016 至今（断缴规则回溯到 132 号文）', () => {
  const years = policyYears();
  assert.ok(years.includes('2016'), years.join(','));
  assert.ok(years.includes('2025'), years.join(','));
});
