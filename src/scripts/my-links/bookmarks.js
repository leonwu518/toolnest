/**
 * Netscape Bookmark HTML 解析（纯字符串，不依赖 DOMParser）
 *
 * 浏览器书签导出的标准格式是行式的 <DT><H3> 文件夹 + <DT><A> 链接，
 * 用栈按 <DL> 深度还原文件夹路径，既能跑在浏览器也能在 Node 里单测。
 * 解析结果只给出候选，是否导入由用户在预览界面确认。
 */

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
};

export function decodeEntities(value) {
  return String(value ?? '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, code) => {
    if (code[0] === '#') {
      const hex = code[1]?.toLowerCase() === 'x';
      const n = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
    }
    return ENTITIES[code.toLowerCase()] ?? all;
  });
}

const stripTags = (s) => String(s ?? '').replace(/<[^>]*>/g, '');
const count = (line, re) => (line.match(re) || []).length;

/**
 * 把书签 ADD_DATE 归一化为毫秒时间戳。
 * 主流浏览器用秒，Firefox 部分版本用微秒；异常/超范围值归 0（不写入 createdAt）。
 */
export function normalizeBookmarkDate(rawSeconds) {
  const n = Number(rawSeconds);
  if (!Number.isFinite(n) || n <= 0) return 0;
  let ms = n;
  if (n < 1e11) ms = n * 1000;        // 秒级（约 < 公元 5138 年）
  else if (n > 1e14) ms = Math.round(n / 1000); // 微秒级
  // 过滤未来过远或溢出的值（书签时间不应晚于约 2096 年），避免 toISOString 抛 RangeError
  if (ms > 4e12) return 0;
  return ms;
}

/**
 * @returns {Array<{name:string,url:string,folder:string,addedAt:number,favicon:string}>}
 */
export function parseBookmarksHtml(html) {
  const lines = String(html ?? '').split(/\r?\n/);
  const out = [];
  const stack = [];
  let depth = 0;
  let pendingFolder = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    const h3 = /<H3\b[^>]*>([\s\S]*?)<\/H3>/i.exec(line);
    if (h3) {
      pendingFolder = decodeEntities(stripTags(h3[1])).trim();
      continue;
    }

    const anchor = /<A\b([^>]*)>([\s\S]*?)<\/A>/i.exec(line);
    if (anchor) {
      const attrs = anchor[1];
      const href = /HREF\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
      const date = /ADD_DATE\s*=\s*"?(\d+)"?/i.exec(attrs);
      /* Chrome/Edge 导出的书签常带 ICON="data:image/png;base64,..."，直接作为本地图标源 */
      const icon = /ICON\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
      const url = decodeEntities(href ? (href[1] ?? href[2] ?? href[3] ?? '') : '').trim();
      const name = decodeEntities(stripTags(anchor[2])).trim();
      if (url) {
        out.push({
          name,
          url,
          folder: stack.length ? stack[stack.length - 1].name : '',
          addedAt: date ? normalizeBookmarkDate(date[1]) : 0,
          favicon: decodeEntities(icon ? (icon[1] ?? icon[2] ?? icon[3] ?? '') : '').trim(),
        });
      }
      continue;
    }

    const opens = count(line, /<DL\b/gi);
    const closes = count(line, /<\/DL>/gi);
    if (opens) {
      depth += opens;
      if (pendingFolder) {
        stack.push({ name: pendingFolder, depth });
        pendingFolder = null;
      }
    }
    for (let i = 0; i < closes; i += 1) {
      while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop();
      depth = Math.max(0, depth - 1);
    }
  }
  return out;
}

/** 文件夹名 → 分类 id 的宽松映射：优先精确匹配名称，其次包含关系 */
export function mapFolderToCategory(folder, categories = []) {
  if (!folder) return '';
  const name = String(folder).toLowerCase();
  const exact = categories.find((c) => String(c.name).toLowerCase() === name || String(c.nameZh || '').toLowerCase() === name);
  if (exact) return exact.id;
  const partial = categories.find((c) => name.includes(String(c.name).toLowerCase()) || String(c.name).toLowerCase().includes(name));
  return partial ? partial.id : '';
}
