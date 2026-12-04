/**
 * 域名 → 分类智能推断（纯函数，浏览器与 Node 通用）
 *
 * 用途：书签导入时，若文件夹名匹配不到任何分类，退而根据网址域名推断归类。
 * 原则「宁缺毋滥」：只收录意图明确的站点，模棱两可的（如主域 youtube.com）
 * 宁可不分类，交给用户手动调整——错误分类比不分类更糟糕。
 *
 * 匹配顺序：完整域名精确匹配 → 逐级去掉最左子域做父域匹配。
 * 因此更具体的 docs.google.com 会先于 google.com 命中。
 * 域名统一走 parseUrl 归一化（去 www、小写、去默认端口）。
 */
import { parseUrl } from './normalize-url.js';

/** [域名数组, 一级分类 id, 二级分类 id（可选）] */
const RULES = [
  // ---- AI 与科技 ----
  [['chatgpt.com', 'openai.com', 'claude.ai', 'anthropic.com', 'gemini.google.com', 'perplexity.ai', 'poe.com', 'copilot.microsoft.com', 'character.ai'], 'ai-technology', 'ai-chat'],
  [['midjourney.com', 'stability.ai', 'ideogram.ai', 'leonardo.ai', 'dreamstudio.ai'], 'ai-technology', 'ai-image'],
  [['runwayml.com', 'pika.art', 'sora.com', 'klingai.com', 'luma.ai', 'heygen.com'], 'ai-technology', 'ai-video'],
  [['elevenlabs.io', 'suno.com', 'udio.com', 'murf.ai'], 'ai-technology', 'ai-audio'],
  [['cursor.com', 'v0.dev', 'bolt.new', 'replit.com', 'windsurf.com', 'lovable.dev'], 'ai-technology', 'ai-coding'],
  [['github.com', 'gitlab.com', 'bitbucket.org', 'stackoverflow.com', 'developer.mozilla.org', 'npmjs.com', 'pypi.org', 'vercel.com', 'netlify.com', 'codepen.io', 'jsfiddle.net', 'postman.com', 'docker.com', 'kubernetes.io', 'typescriptlang.org', 'python.org', 'golang.org', 'rust-lang.org'], 'ai-technology', 'developer-tools'],
  [['zapier.com', 'make.com', 'ifttt.com', 'n8n.io'], 'ai-technology', 'automation'],

  // ---- 教育与学习 ----
  [['coursera.org', 'edx.org', 'udemy.com', 'khanacademy.org', 'skillshare.com', 'pluralsight.com', 'masterclass.com'], 'education-learning', 'online-courses'],
  [['duolingo.com', 'busuu.com', 'babbel.com', 'memrise.com', 'cambridge.org', 'oxfordlearnersdictionaries.com', 'iciba.com', 'youdao.com'], 'education-learning', 'english-learning'],
  [['desmos.com', 'geogebra.org', 'wolframalpha.com', 'mathway.com', 'symbolab.com'], 'education-learning', 'math-learning'],
  [['freecodecamp.org', 'codecademy.com', 'leetcode.com', 'w3schools.com', 'code.org'], 'education-learning', 'coding'],
  [['goodreads.com'], 'education-learning', 'reading'],
  [['teacherspayteachers.com'], 'education-learning', 'teaching-resources'],

  // ---- 效率与办公 ----
  [['docs.google.com', 'office.com', 'wps.cn', 'wps.com'], 'productivity-office', 'documents'],
  [['sheets.google.com', 'airtable.com'], 'productivity-office', 'spreadsheets'],
  [['smallpdf.com', 'ilovepdf.com', 'pdf24.org'], 'productivity-office', 'pdf-tools'],
  [['notion.so', 'obsidian.md', 'evernote.com', 'roamresearch.com', 'logseq.com', 'yuque.com', 'feishu.cn', 'yinxiang.com'], 'productivity-office', 'notes'],
  [['drive.google.com', 'dropbox.com', 'onedrive.live.com', 'icloud.com', 'box.com', 'pan.baidu.com'], 'productivity-office', 'cloud-storage'],
  [['trello.com', 'asana.com', 'monday.com', 'clickup.com', 'linear.app', 'atlassian.net'], 'productivity-office', 'project-management'],

  // ---- 设计与创意 ----
  [['canva.com', 'photopea.com', 'remove.bg', 'pixlr.com'], 'design-creative', 'image-editing'],
  [['unsplash.com', 'pexels.com', 'pixabay.com', 'flickr.com', '500px.com'], 'design-creative', 'photography'],
  [['capcut.com', 'clipchamp.com'], 'design-creative', 'video-editing'],
  [['fonts.google.com', 'dafont.com', 'fontawesome.com', 'iconfont.cn'], 'design-creative', 'fonts'],
  [['figma.com', 'dribbble.com', 'behance.net', 'iconify.design', 'flaticon.com', 'freepik.com'], 'design-creative', 'design-assets'],
  [['blender.org', 'sketchfab.com', 'threejs.org'], 'design-creative', '3d-design'],

  // ---- 搜索与信息 ----
  [['google.com', 'bing.com', 'duckduckgo.com', 'baidu.com', 'yandex.com', 'brave.com', 'sogou.com', 'so.com'], 'search-information', 'search-engines'],
  [['wikipedia.org', 'britannica.com', 'baike.baidu.com', 'wikiwand.com'], 'search-information', 'encyclopedia'],
  [['bbc.com', 'cnn.com', 'reuters.com', 'theguardian.com', 'nytimes.com', 'news.ycombinator.com', '36kr.com', 'sina.com.cn'], 'search-information', 'news'],
  [['scholar.google.com', 'arxiv.org', 'pubmed.ncbi.nlm.nih.gov', 'jstor.org', 'researchgate.net', 'semanticscholar.org', 'nature.com', 'sciencedirect.com', 'springer.com'], 'search-information', 'research'],
  [['kaggle.com', 'data.gov', 'statista.com', 'worldbank.org'], 'search-information', 'data-resources'],

  // ---- 商业与电商 ----
  [['amazon.com', 'ebay.com', 'taobao.com', 'tmall.com', 'jd.com', 'walmart.com', 'etsy.com', 'pinduoduo.com', 'shopify.com'], 'business-commerce', 'e-commerce'],
  [['alibaba.com', 'made-in-china.com', 'globalsources.com', 'dhgate.com'], 'business-commerce', 'cross-border-trade'],
  [['junglescout.com', 'helium10.com'], 'business-commerce', 'product-research'],
  [['mailchimp.com', 'hubspot.com', 'semrush.com', 'ahrefs.com', 'moz.com', 'buffer.com', 'hootsuite.com'], 'business-commerce', 'marketing'],
  [['facebook.com', 'instagram.com', 'twitter.com', 'x.com', 'linkedin.com', 'tiktok.com', 'weibo.com', 'zhihu.com', 'reddit.com', 'quora.com', 'youtube.com', 'bilibili.com', 'pixiv.net'], 'business-commerce', 'social-media'],
  [['wordpress.com', 'wix.com', 'squarespace.com', 'webflow.com', 'godaddy.com', 'namecheap.com'], 'business-commerce', 'website-building'],

  // ---- 生活与爱好 ----
  [['booking.com', 'airbnb.com', 'trip.com', 'ctrip.com', 'agoda.com', 'expedia.com', 'trivago.com', 'qunar.com'], 'life-hobbies', 'travel'],
  [['spotify.com', 'music.apple.com', 'music.163.com', 'y.qq.com', 'soundcloud.com', 'last.fm'], 'life-hobbies', 'music'],
  [['steam.com', 'epicgames.com', 'xbox.com', 'playstation.com', 'nintendo.com', 'roblox.com', 'minecraft.net', 'battle.net', 'itch.io'], 'life-hobbies', 'games'],
  [['openstreetmap.org', 'maps.google.com', 'amap.com'], 'life-hobbies', 'maps'],

  // ---- 家庭与育儿 ----
  [['parents.com', 'whattoexpect.com', 'babycenter.com'], 'family-parenting', 'parenting'],
];

/** 域名 → { categoryId, subCategoryId }，同名域名先定义者优先 */
const DOMAIN_INDEX = new Map();
for (const [domains, categoryId, subCategoryId] of RULES) {
  for (const domain of domains) {
    if (!DOMAIN_INDEX.has(domain)) DOMAIN_INDEX.set(domain, { categoryId, subCategoryId: subCategoryId || '' });
  }
}

/** 校验规则命中的分类在当前用户数据里仍然存在；二级失效则降级为空但仍采用一级 */
function resolveAgainst(hit, categories) {
  const category = categories.find((c) => c && c.id === hit.categoryId);
  if (!category) return null;
  const validSub = hit.subCategoryId && (category.subcategories || []).some((s) => s && s.id === hit.subCategoryId);
  return { categoryId: category.id, subCategoryId: validSub ? hit.subCategoryId : '' };
}

/**
 * 由网址推断分类。
 * @returns {{categoryId:string, subCategoryId:string}|null} 无匹配或分类已被用户删除时返回 null
 */
export function inferCategoryFromUrl(url, categories = []) {
  const parsed = parseUrl(url);
  if (!parsed) return null;
  return inferCategoryFromDomain(parsed.domain, categories);
}

/** 由已归一化的域名推断分类（与 inferCategoryFromUrl 共用匹配逻辑） */
export function inferCategoryFromDomain(domain, categories = []) {
  const host = String(domain || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  if (!host) return null;
  let lookup = host;
  while (lookup) {
    const hit = DOMAIN_INDEX.get(lookup);
    if (hit) {
      const resolved = resolveAgainst(hit, categories);
      if (resolved) return resolved;
      return null; // 命中规则但该分类已被用户删除：不再向父域回退，避免误判
    }
    const dot = lookup.indexOf('.');
    if (dot < 0) break;
    lookup = lookup.slice(dot + 1);
  }
  return null;
}

/** 规则覆盖的域名数量，供测试/调试 */
export const ruleCount = DOMAIN_INDEX.size;
