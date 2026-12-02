/**
 * 社保政策参数：字段校验（唯一规则源）
 *
 * 构建期（check:project）与测试期（tests/policy.test.js）共用这一份，
 * 避免出现「脚本放行、页面报错」或反过来的情况。
 *
 * 一条参数必须有的 9 个字段（这是需求里点名的）：
 *   region / policy_type / parameter_name / value /
 *   effective_date / expiry_date / official_source / verified_at / verification_status
 *
 * 额外三个用来撑住「可解释」：
 *   unit        单位，让 value 不带歧义（25 是年还是月，差 12 倍）
 *   applies_to  适用条件，防止把男职工标准算到女职工头上
 *   note        页面上原样展示的限定语
 *
 * 最要紧的一条规则：verification_status 为 unverified 时，value 必须是 null。
 * 拿不到官方文本就不许有数字——这样「未核实的数据不得标注为官方参数」
 * 就不是一句自觉遵守的话，而是写进校验、跑不过就构建失败。
 */

export const POLICY_TYPES = [
  'retirement_age',   // 法定退休年龄规则
  'pension',          // 养老保险：最低缴费年限、计发基数
  'medical_insurance',// 医保：退休年限要求、补缴规则
  'settlement',       // 与社保连续性挂钩的公共服务（落户等）
];

export const VERIFICATION_STATUS = ['official', 'secondary', 'unverified'];

export const UNITS = ['year', 'month', 'age', 'ratio', 'cny_per_month', 'date', 'text', 'enum'];

/** 政府域名白名单：只有这些后缀的原件才算 official */
const GOV_DOMAIN = /^https:\/\/([a-z0-9-]+\.)+(gov\.cn|gov\.hk)(\/|$)/i;

const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isRegion = (v) => typeof v === 'string' && /^CN(-[A-Z]{2}){0,2}$/.test(v);

/**
 * 校验单条参数
 * @returns {string[]} 错误说明，空数组表示通过
 */
export function validatePolicyEntry(entry, where = 'policy') {
  const errors = [];
  const tag = `${where}(${entry?.id || entry?.parameter_name || '?'})`;

  for (const key of ['region', 'policy_type', 'parameter_name', 'value', 'effective_date',
    'expiry_date', 'official_source', 'verified_at', 'verification_status']) {
    if (!(key in (entry || {}))) errors.push(`${tag} 缺少字段 ${key}`);
  }
  if (errors.length) return errors;

  if (!isRegion(entry.region)) errors.push(`${tag} region 格式应为 CN / CN-FJ / CN-FJ-XM，实际 ${entry.region}`);
  if (!POLICY_TYPES.includes(entry.policy_type)) errors.push(`${tag} policy_type 非法: ${entry.policy_type}`);
  if (!entry.parameter_name || !/^[a-z0-9_.]+$/.test(entry.parameter_name)) {
    errors.push(`${tag} parameter_name 只允许小写字母数字下划线与点: ${entry.parameter_name}`);
  }
  if (!UNITS.includes(entry.unit)) errors.push(`${tag} unit 非法或缺失: ${entry.unit}`);

  if (!isDate(entry.effective_date)) errors.push(`${tag} effective_date 必须是 YYYY-MM-DD`);
  if (entry.expiry_date !== null && !isDate(entry.expiry_date)) {
    errors.push(`${tag} expiry_date 必须是 YYYY-MM-DD 或 null`);
  }
  if (isDate(entry.effective_date) && isDate(entry.expiry_date) && entry.expiry_date <= entry.effective_date) {
    errors.push(`${tag} expiry_date 必须晚于 effective_date`);
  }
  if (!isDate(entry.verified_at)) errors.push(`${tag} verified_at 必须是 YYYY-MM-DD`);

  if (!VERIFICATION_STATUS.includes(entry.verification_status)) {
    errors.push(`${tag} verification_status 非法: ${entry.verification_status}`);
  }

  const src = entry.official_source || {};
  if (!src.title) errors.push(`${tag} official_source.title 不能为空（要写文件号与条款）`);
  if (!src.url) errors.push(`${tag} official_source.url 不能为空`);

  if (entry.verification_status === 'official') {
    if (!src.url || !GOV_DOMAIN.test(src.url)) {
      errors.push(`${tag} 标为 official 必须有政府域名（gov.cn）的可访问原文，实际 ${src.url || '空'}`);
    }
    if (!src.quoted || String(src.quoted).trim().length < 10) {
      errors.push(`${tag} 标为 official 必须摘录原文（official_source.quoted 至少 10 字）`);
    }
  }

  if (entry.verification_status === 'unverified' && entry.value !== null) {
    errors.push(`${tag} 未核实的参数 value 必须为 null，不允许带着数字进入构建`);
  }
  if (entry.verification_status !== 'unverified' && (entry.value === null || entry.value === undefined)) {
    errors.push(`${tag} 已核实（${entry.verification_status}）的参数必须有 value`);
  }

  if (!entry.applies_to || typeof entry.applies_to !== 'object') {
    errors.push(`${tag} 缺少 applies_to（适用条件），否则容易把一类人的标准套到另一类人身上`);
  }

  return errors;
}

/** 批量校验，返回错误数组 */
export function validatePolicySet(entries, where = 'policy') {
  const errors = [];
  const seen = new Set();
  for (const e of entries) {
    errors.push(...validatePolicyEntry(e, where));
    const key = `${e.id}`;
    if (e.id && seen.has(key)) errors.push(`${where} 参数 id 重复: ${e.id}`);
    seen.add(key);
  }
  return errors;
}
