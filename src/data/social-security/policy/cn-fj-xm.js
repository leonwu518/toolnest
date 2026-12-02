/**
 * 厦门市（CN-FJ-XM）社保政策参数
 *
 * 厦门的医保退休年限是**市级特例**：全省通用口径是累计 25 年，
 * 厦门按性别区分（男 25 / 女 20）。这正是「不得把一个地区的参数套用到全国」
 * 的典型场景——所以这些参数必须标 CN-FJ-XM，不能挂到 CN-FJ 上。
 *
 * 主要来源：《厦门市职工医疗保险实施细则》（厦府规〔2022〕12号），
 * 第三十四至三十八条逐条对应下面的参数。
 */

const SOURCE_XM_MEDICAL = {
  title: '《厦门市职工医疗保险实施细则》（厦府规〔2022〕12号）第三十五条',
  url: 'https://www.xm.gov.cn/zfgb/99833450',
  quoted:
    '具备申报本市职工医保退休待遇资格的人员，达到法定退休年龄时，应当同时符合下列两个条件，方可享受本市职工医保退休待遇：（一）实际缴纳本市职工基本医疗保险费的年限满10年；（二）缴纳职工基本医疗保险费的累计年限（含实际缴费和视同缴费年限）男满25年、女满20年。',
};

const SOURCE_XM_SHORTFALL = {
  title: '《厦门市职工医疗保险实施细则》（厦府规〔2022〕12号）第三十六条',
  url: 'https://www.xm.gov.cn/zfgb/99833450',
  quoted:
    '参保人员在申报职工医保退休待遇时，本市实际缴费年限或累计缴费年限不足的，应当一次性补足。补缴标准以办理补缴时上年度省平均工资的60%为缴费基数。',
};

const SOURCE_XM_EARLY = {
  title: '《厦门市职工医疗保险实施细则》（厦府规〔2022〕12号）第三十八条',
  url: 'https://www.xm.gov.cn/zfgb/99833450',
  quoted: '按规定递减计算职工医保退休缴费年限标准，但递减后的累计缴费年限标准不得低于15年。',
};

const SOURCE_XM_SETTLE = {
  title: '《厦门市人民政府关于完善优化落户条件的通知》（厦府规〔2025〕13号）',
  url: 'https://www.xm.gov.cn/zfxxgk/xxgkznml/szfgz/sgfxwj/szf/202509/P020250930636506618882.pdf',
  quoted:
    '在思明区、湖里区连续缴纳社会保险满2年且申请时在保；在集美区、海沧区、同安区、翔安区连续缴纳社会保险满半年且申请时在保。',
};

const VERIFIED_AT = '2026-12-02';

function p({ region = 'CN-FJ-XM', type, name, value, unit, appliesTo = {}, note = '', source, status = 'official', effective = '2022-01-01', expiry = null }) {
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

export const XM_POLICY = [
  p({
    type: 'medical_insurance', name: 'retire_min_years.total_male', value: 25, unit: 'year',
    appliesTo: { gender: 'male', insurance: 'employee' }, source: SOURCE_XM_MEDICAL,
    note: '职工医保累计缴费年限（含实际缴费与视同缴费）需满 25 年',
  }),
  p({
    type: 'medical_insurance', name: 'retire_min_years.total_female', value: 20, unit: 'year',
    appliesTo: { gender: 'female', insurance: 'employee' }, source: SOURCE_XM_MEDICAL,
    note: '职工医保累计缴费年限（含实际缴费与视同缴费）需满 20 年',
  }),
  p({
    type: 'medical_insurance', name: 'retire_min_years.local_actual', value: 10, unit: 'year',
    appliesTo: { insurance: 'employee' }, source: SOURCE_XM_MEDICAL,
    note: '在本市实际缴纳职工医保的年限需满 10 年。这一条与累计年限是「同时满足」关系，不是二选一',
  }),
  p({
    type: 'medical_insurance', name: 'shortfall.handling', value: 'lump_sum', unit: 'enum',
    appliesTo: { insurance: 'employee' }, source: SOURCE_XM_SHORTFALL,
    note: '年限不足的应当一次性补足，补缴费用全部进入统筹基金、不划入个人账户',
  }),
  p({
    type: 'medical_insurance', name: 'shortfall.base_rule', value: 'prior_year_province_avg_wage_60', unit: 'enum',
    appliesTo: { insurance: 'employee' }, source: SOURCE_XM_SHORTFALL,
    note: '补缴基数为办理补缴时上年度省平均工资的 60%，乘以单位与个人缴费比例之和',
  }),
  p({
    type: 'medical_insurance', name: 'early_retire.reduced_floor', value: 15, unit: 'year',
    appliesTo: { insurance: 'employee' }, source: SOURCE_XM_EARLY,
    note: '按规定提前退休的，医保退休缴费年限标准递减计算，但递减后不得低于 15 年。递减的具体公式未见公开，本站不代为计算',
  }),
  p({
    type: 'settlement', name: 'continuous_insurance.island_in_years', value: 2, unit: 'year',
    appliesTo: { city: 'XM', area: 'island_in' }, source: SOURCE_XM_SETTLE,
    note: '思明区、湖里区落户要求连续缴纳社会保险满 2 年且申请时在保——这里认的是「连续」，断缴会打断',
    effective: '2025-11-01',
  }),
  p({
    type: 'settlement', name: 'continuous_insurance.island_out_months', value: 6, unit: 'month',
    appliesTo: { city: 'XM', area: 'island_out' }, source: SOURCE_XM_SETTLE,
    note: '集美、海沧、同安、翔安落户要求连续缴纳社会保险满 6 个月（另有满 3 个月加租赁备案居住登记的路径），同样认「连续」',
    effective: '2025-11-01',
  }),
];
