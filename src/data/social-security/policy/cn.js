/**
 * 全国（CN）社保政策参数
 *
 * 全部来自《全国人民代表大会常务委员会关于实施渐进式延迟法定退休年龄的决定》
 * （2024-09-13 通过，2025-01-01 施行）及其附件《国务院关于渐进式延迟法定退休年龄的办法》。
 * 原文：https://www.gov.cn/yaowen/liebiao/202409/content_6974294.htm
 *
 * 这里只放「全国统一、不因地区而异」的规则。
 * 计发基数、缴费基数上下限、医保年限要求一律不进这个文件——那些按省、按市公布。
 */

const SOURCE_DECISION = {
  title: '全国人民代表大会常务委员会关于实施渐进式延迟法定退休年龄的决定（2024-09-13）及《国务院关于渐进式延迟法定退休年龄的办法》',
  url: 'https://www.gov.cn/yaowen/liebiao/202409/content_6974294.htm',
  quoted:
    '从2025年1月1日起，男职工和原法定退休年龄为五十五周岁的女职工，法定退休年龄每四个月延迟一个月，分别逐步延迟至六十三周岁和五十八周岁；原法定退休年龄为五十周岁的女职工，法定退休年龄每二个月延迟一个月，逐步延迟至五十五周岁。',
};

const SOURCE_MIN_YEARS = {
  title: '《国务院关于渐进式延迟法定退休年龄的办法》第二条',
  url: 'https://www.gov.cn/yaowen/liebiao/202409/content_6974294.htm',
  quoted: '从2030年1月1日起，将职工按月领取基本养老金最低缴费年限由十五年逐步提高至二十年，每年提高六个月。',
};

const SOURCE_FLEXIBLE = {
  title: '《国务院关于渐进式延迟法定退休年龄的办法》第三条',
  url: 'https://www.gov.cn/yaowen/liebiao/202409/content_6974294.htm',
  quoted:
    '职工达到最低缴费年限，可以自愿选择弹性提前退休，提前时间最长不超过三年，且退休年龄不得低于女职工五十周岁、五十五周岁及男职工六十周岁的原法定退休年龄。职工达到法定退休年龄，所在单位与职工协商一致的，可以弹性延迟退休，延迟时间最长不超过三年。',
};

const SOURCE_132 = {
  title: '《人力资源社会保障部 财政部关于进一步加强企业职工基本养老保险基金收支管理的通知》（人社部发〔2016〕132号）',
  url: 'https://www.mohrss.gov.cn/SYrlzyhshbzb/zxhd/cjwd/201810/t20181016_302981.html',
  quoted: '对城镇个体工商户和灵活就业人员也不得以事后追补缴费方式增加缴费年限。',
};

const VERIFIED_AT = '2026-12-02';

/** 生成一条参数；id 由 region + 类型 + 名称拼成，稳定且可读 */
function p({ region = 'CN', type, name, value, unit, appliesTo = {}, note = '', source, status = 'official', effective = '2025-01-01', expiry = null }) {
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

/* 三个类别的延迟骨架。
 * 起点年月不是「出生年份」那么简单：起点是「第一批会被延迟的人」的出生月，
 * 即 2025 年 1 月首次达到原法定年龄的那批人。男 60 岁 → 1965-01；
 * 女 55 岁 → 1970-01；女 50 岁 → 1975-01。这三组数字与官方对照表首行完全一致。 */
const LADDER = [
  { key: 'male', base: 60, startYear: 1965, step: 4, maxDelay: 36, label: '男职工', applies: { gender: 'male', insurance: 'employee' } },
  { key: 'female55', base: 55, startYear: 1970, step: 4, maxDelay: 36, label: '女职工（原法定 55 周岁，管理技术岗）', applies: { gender: 'female', insurance: 'employee', originalAge: 55 } },
  { key: 'female50', base: 50, startYear: 1975, step: 2, maxDelay: 60, label: '女职工（原法定 50 周岁，生产操作岗）', applies: { gender: 'female', insurance: 'employee', originalAge: 50 } },
];

export const CN_POLICY = [
  ...LADDER.flatMap((l) => [
    p({
      type: 'retirement_age', name: `${l.key}.base_age`, value: l.base, unit: 'age',
      appliesTo: l.applies, source: SOURCE_DECISION,
      note: `${l.label}改革前的法定退休年龄`,
    }),
    p({
      type: 'retirement_age', name: `${l.key}.start_year`, value: l.startYear, unit: 'year',
      appliesTo: l.applies, source: SOURCE_DECISION,
      note: `延迟从这里开始：${l.startYear} 年 1 月及以后出生的人逐月延迟，之前出生的人不延迟`,
    }),
    p({
      type: 'retirement_age', name: `${l.key}.step_months`, value: l.step, unit: 'month',
      appliesTo: l.applies, source: SOURCE_DECISION,
      note: `每 ${l.step} 个月出生时间，退休年龄多延 1 个月`,
    }),
    p({
      type: 'retirement_age', name: `${l.key}.max_delay_months`, value: l.maxDelay, unit: 'month',
      appliesTo: l.applies, source: SOURCE_DECISION,
      note: `最多延迟 ${l.maxDelay} 个月，即 ${l.base + l.maxDelay / 12} 周岁封顶`,
    }),
  ]),

  /* 城乡居民养老保险：不参与这次延迟退休改革，男女都是 60 周岁。
   * 这是最容易被同类计算器算错的一项——改革只针对「职工」。 */
  p({
    type: 'retirement_age', name: 'resident.base_age', value: 60, unit: 'age',
    appliesTo: { insurance: 'resident' }, source: SOURCE_DECISION,
    note: '城乡居民基本养老保险待遇领取年龄为男女均 60 周岁，不适用渐进式延迟退休',
    status: 'secondary',
  }),

  p({ type: 'retirement_age', name: 'flexible_early.max_years', value: 3, unit: 'year', source: SOURCE_FLEXIBLE, note: '弹性提前退休最长提前 3 年' }),
  p({
    type: 'retirement_age', name: 'flexible_early.floor_rule', value: 'original_age', unit: 'enum', source: SOURCE_FLEXIBLE,
    note: '提前后不得低于原法定退休年龄：男 60、女 55 或 50。即提前的「地板」是原年龄，不是改革后年龄减 3 年的简单结果',
  }),
  p({ type: 'retirement_age', name: 'flexible_delay.max_years', value: 3, unit: 'year', source: SOURCE_FLEXIBLE, note: '弹性延迟退休最长延迟 3 年，且需与所在单位协商一致' }),

  p({ type: 'pension', name: 'min_years.baseline', value: 15, unit: 'year', source: SOURCE_MIN_YEARS, note: '2029 年及以前退休的最低缴费年限' }),
  p({ type: 'pension', name: 'min_years.step_start_year', value: 2030, unit: 'year', source: SOURCE_MIN_YEARS, note: '从这一年起每年提高 6 个月' }),
  p({ type: 'pension', name: 'min_years.step_per_year', value: 0.5, unit: 'year', source: SOURCE_MIN_YEARS, note: '每年提高 6 个月 = 0.5 年' }),
  p({ type: 'pension', name: 'min_years.cap', value: 20, unit: 'year', source: SOURCE_MIN_YEARS, note: '2039 年达到 20 年后不再提高' }),

  p({
    type: 'pension', name: 'shortfall_handling', value: 'extend_or_lump_sum_or_transfer', unit: 'enum', source: SOURCE_MIN_YEARS,
    note: '到龄不满最低缴费年限时：可延长缴费、可一次性缴费、可转入城乡居民养老保险，也可终止关系一次性领取个人账户储存额。具体适用以经办机构认定为准',
  }),

  /* 断缴能不能补：这是「不得承诺可以补缴」的政策依据，放在参数里而不是写死在页面文案里 */
  p({
    type: 'pension', name: 'retroactive_payment.flexible_employment_allowed', value: false, unit: 'enum',
    appliesTo: { insurance: 'employee', insuredAs: 'flexible' }, source: SOURCE_132,
    note: '城镇个体工商户和灵活就业人员不得以事后追补缴费方式增加缴费年限',
    effective: '2016-12-01',
  }),
  /* 「断缴不清零」不是 132 号文的内容（那份讲的是不得补缴），
   * 依据是各地人社部门对《社会保险法》「累计缴费满十五年」的公开解释。
   * 用市级问答作为 secondary，并明确它不构成全国统一口径。 */
  p({
    type: 'pension', name: 'gap.cleared_on_break', value: false, unit: 'enum',
    source: {
      title: '济南市人力资源和社会保障局：渐进式延迟法定退休年龄政策问答（第 5 问）',
      url: 'https://jnhrss.jinan.gov.cn/col126021/art/2025/art_126021_4812879.html',
      quoted: '不论缴费有多少次中断，只要累加起来的缴费年限达到最低缴费年限，到龄都可以按规定办理退休手续，领取基本养老金。',
    },
    status: 'secondary',
    note: '断缴不清零：中断前后的缴费年限与个人账户均累计计算。此口径来自市级人社部门公开问答，各地表述一致，具体以参保地经办机构核定为准',
  }),
];
