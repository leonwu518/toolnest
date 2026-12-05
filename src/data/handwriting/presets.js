/* 练字内容快捷预设（构建期静态数据，运行时零依赖）
 * 文本均为「一字一格」的纯汉字串：去除标点与空白，便于直接填入田字格。
 * 一年级常用字为截图示例的高频字集，按认知顺序排列。
 *
 * label 是中文原名，labelEn 给英文站用：作品名与字集名需要翻译，
 * 而 text（要练的汉字）本身就是内容本体，不论界面语言都是汉字。
 */

export const PRESETS = [
  { id: 'jingyesi', label: '静夜思', labelEn: 'Quiet Night Thought', text: '床前明月光疑是地上霜举头望明月低头思故乡' },
  { id: 'minnong', label: '悯农', labelEn: 'Toiling Farmers', text: '锄禾日当午汗滴禾下土谁知盘中餐粒粒皆辛苦' },
  { id: 'yonge', label: '咏鹅', labelEn: 'Ode to the Goose', text: '鹅鹅鹅曲项向天歌白毛浮绿水红掌拨清波' },
  { id: 'chunxiao', label: '春晓', labelEn: 'Spring Dawn', text: '春眠不觉晓处处闻啼鸟夜来风雨声花落知多少' },
  { id: 'dengque', label: '登鹳雀楼', labelEn: 'Climbing Stork Tower', text: '白日依山尽黄河入海流欲穷千里目更上一层楼' },
  {
    id: 'grade1',
    label: '一年级常用字',
    labelEn: 'Grade 1 Common Characters',
    text: '大小上下人口天土地日月水火山石田禾木米竹马牛羊毛皮风雨云雪花草瓜果东西南北前后左右',
  },
];

export default PRESETS;
