/**
 * 站点内容计数（唯一真相源）
 *
 * 首页统计、文案里的 {TOOL_COUNT}、关于页的数量描述都从这里取数，
 * 避免新模块上线后页面上还写着旧数字。
 *
 * 口径：
 *   toolCount     = 工具 + 财务计算器（都是能在页面里直接算出结果的交互页）
 *   softwareCount = 免费软件条目（外部软件的推荐清单，不混进工具数）
 *   financeCount  = 财务计算器数量
 * 模块开关关闭时对应计数为 0，页面自动少一项，不写死常数。
 */
import { tools } from '../data/tools.js';
import { liveCalculators } from '../data/finance.js';
import { SOFTWARE } from '../data/software.js';
import { isEnabled } from '../config/features.js';

export const financeCount = isEnabled('finance') ? liveCalculators.length : 0;
export const softwareCount = isEnabled('software') ? SOFTWARE.length : 0;
export const toolCount = tools.length + financeCount;
