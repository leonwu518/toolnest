/**
 * 福建省（CN-FJ）社保政策参数
 *
 * 目前只收企业职工基本养老保险的缴费基数与计发基数——这两项有省人社厅原文。
 *
 * 医保退休年限的省级通用口径（累计 25 年、当地实际 10 年）我只有省网上办事大厅的
 * 页面表述，没有省级法规原文，所以**不在省级建参数**：宁可让非厦门地区查不到、
 * 页面提示「该地区参数待核实」，也不拿二手表述冒充省级标准。
 */

const SOURCE_FJ_BASE_2025 = {
  title: '福建省人力资源和社会保障厅 福建省财政厅 国家税务总局福建省税务局关于调整2025年城镇职工基本养老保险缴费基数和计发基数的通知（闽人社文〔2025〕45号）',
  url: 'https://rst.fujian.gov.cn/zw/zfxxgk/zfxxgkml/zyywgz/ldgx/202509/P020250922637617093307.pdf',
  quoted: '2025年我省城镇职工基本养老保险计发基数为7932元/月。',
};

const VERIFIED_AT = '2026-12-02';

function p({ region = 'CN-FJ', type, name, value, unit, appliesTo = {}, note = '', source, status = 'official', effective = '2025-01-01', expiry = null }) {
  return {
    id: `${region}.${type}.${name}`,
    region,
    policy_type: type,
    parameter_name: name,
    value,
    unit,
    applies_to: appliesTo,
    note,
    effective_date: effective,
    expiry_date: expiry,
    official_source: source,
    verified_at: VERIFIED_AT,
    verification_status: status,
  };
}

export const FJ_POLICY = [
  p({
    type: 'pension', name: 'calc_base.2025', value: 7932, unit: 'cny_per_month',
    appliesTo: { insurance: 'employee' }, source: SOURCE_FJ_BASE_2025,
    note: '养老金计发基数，每年由省人社厅公布一次。这个数只用于「估算养老金水平」，不参与缴费年限与退休年龄的计算',
    effective: '2025-01-01', expiry: '2025-12-31',
  }),
  p({
    type: 'pension', name: 'contribution_base_upper.2025', value: 22607, unit: 'cny_per_month',
    appliesTo: { insurance: 'employee', employerType: 'enterprise' }, source: SOURCE_FJ_BASE_2025,
    note: '2025 年度全省企业职工基本养老保险缴费基数上限',
    effective: '2025-01-01', expiry: '2025-12-31',
  }),
  p({
    type: 'pension', name: 'contribution_base_lower.2025', value: 4043, unit: 'cny_per_month',
    appliesTo: { insurance: 'employee', employerType: 'enterprise' }, source: SOURCE_FJ_BASE_2025,
    note: '2025 年度全省企业职工基本养老保险缴费基数下限',
    effective: '2025-01-01', expiry: '2025-12-31',
  }),
];
