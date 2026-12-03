# GSC Sitemap「无法抓取」诊断报告

**站点**：https://www.toolwild.com
**报错对象**：`https://www.toolwild.com/sitemap-index.xml`
**GSC 显示**：类型「未知」/ 状态「无法抓取」/ 已发现网页 0
**诊断日期**：2026-12-03
**本轮动作**：只诊断，未修改任何代码

---

## 一、根因

> **GSC 里提交的这个文件不存在。项目从来没有 `sitemap-index.xml`。**

这个站点没有安装 `@astrojs/sitemap`。sitemap 是**手写路由** `src/pages/sitemap.xml.js` 生成的单一文件 `sitemap.xml`。

`@astrojs/sitemap` 在 URL 超过 1 条时会输出 `sitemap-index.xml` + `sitemap-0.xml` 这一对文件——**这是插件的产物约定，不是本站的**。提交 `sitemap-index.xml` 说明填地址时按「装了官方插件」的默认习惯填了，但这个前提不成立。

实测三个地址的公网状态，一句话就能说清：

```
/sitemap-index.xml  →  HTTP 404   text/html    2,399 字节（返回的是 404 页面）
/sitemap-0.xml      →  HTTP 404   text/html    2,399 字节
/sitemap.xml        →  HTTP 200   application/xml  59,425 字节   ← 这个才是真的
```

`/sitemap-index.xml` 返回的 HTML 里 `<title>页面不存在 · 404 | ToolWild</title>`。

**这也解释了「类型：未知」**——GSC 拿到的是一段 HTML 而不是 XML，无法识别为 sitemap，所以类型判断不出来，已发现网页自然为 0。这不是「Google 不愿意抓」，是「这个地址上没有文件」。

**真实 sitemap 完全健康**：`/sitemap.xml` 200、`application/xml`、59,425 字节、130 条 URL，并且 Googlebot 的 UA 访问它也是 200。**没有进入恶性循环，只是提交错了名字。**

---

## 二、按你给的 8 步逐项核查

### 1. astro.config.mjs 是否配置 @astrojs/sitemap

**结论：未配置，且不存在该配置项。**

文件全文没有 `integrations` 字段。现有的 `site` 配置是正确的：

```js
const SITE_URL = process.env.SITE_URL || 'https://www.toolwild.com';
export default defineConfig({
  site: SITE_URL,
  output: 'static',
  trailingSlash: 'always',
  i18n: { locales: ['en','zh'], defaultLocale: 'en',
          routing: { prefixDefaultLocale: false, redirectToDefaultLocale: false },
          fallback: { zh: 'en' } },
  build: { format: 'directory', inlineStylesheets: 'auto' },
});
```

### 2. package.json 是否安装插件

**结论：未安装。**

```
dependencies:    astro, jszip, pdf-lib, qrcode, xlsx
devDependencies: lucide-static, puppeteer-core
```

`node_modules/@astrojs/` 下实际只有 `compiler`、`internal-helpers`、`markdown-remark`、`prism`、`telemetry`，**没有 `sitemap`**。

### 3. site 是否为 https://www.toolwild.com

**结论：正确。**

`site: SITE_URL`，默认值 `https://www.toolwild.com`，且允许用环境变量 `SITE_URL` 覆盖。这一项与 canonical、hreflang、sitemap 里的绝对地址三处一致，我抽查了 130 条 URL，全部是 `https://www.toolwild.com/...`，没有混入裸域或 http。

### 4. dist 是否生成 sitemap-index.xml / sitemap-0.xml / sitemap.xml

**结论：只生成 sitemap.xml，其余两个不存在。**

```
dist/robots.txt     118 字节
dist/sitemap.xml  59,425 字节
```

全目录 `find dist -iname "*sitemap*"` 只有这一个结果。**没有 `sitemap-index.xml`，也没有 `sitemap-0.xml`。**

来源是 `src/pages/sitemap.xml.js`（`export const prerender = true`），`GET()` 直接返回：

```js
return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
```

### 5. robots.txt 是否存在、是否正确声明

**结论：存在且正确，但它声明的是 `sitemap.xml`，与你提交的 `sitemap-index.xml` 不是同一个文件。**

线上 `https://www.toolwild.com/robots.txt`（200，`text/plain`，118 字节）：

```
# ToolWild robots.txt — Google / Bing / Baidu
User-agent: *
Allow: /

Sitemap: https://www.toolwild.com/sitemap.xml
```

注意来源不是 `public/robots.txt`（该文件不存在），而是路由 `src/pages/robots.txt.js` 生成。

> **这里有个值得注意的推论**：robots.txt 里声明的地址是对的，Google 大概率**已经通过 robots.txt 自己发现了 `/sitemap.xml` 并在正常抓取**。GSC 里那条红色报错，很可能只是你手填的那条错误记录，与真实 sitemap 的抓取状态是两回事。这一点我无法验证（需要 GSC 后台权限）。

### 6. Cloudflare Pages 部署后能否公网访问

**结论：真实 sitemap 可以，提交的那个不行。**

| 路径 | 状态 | Content-Type | 大小 |
|---|---|---|---|
| `/sitemap.xml` | **200** | `application/xml` | 59,425 |
| `/sitemap-index.xml` | **404** | `text/html` | 2,399 |
| `/sitemap-0.xml` | **404** | `text/html` | 2,399 |
| `/sitemap_index.xml` | **404** | `text/html` | 2,399 |
| `/robots.txt` | **200** | `text/plain` | 118 |

`sitemap.xml` 的缓存头也健康，不会害 Google 读到旧版本：

```
content-type: application/xml
cache-control: public, max-age=0, must-revalidate
cf-cache-status: DYNAMIC
```

`max-age=0, must-revalidate` + `DYNAMIC` 意味着每次请求都回源，改了 sitemap 立刻能读到，不存在边缘缓存滞留问题。

### 7. 域名跳转、状态码、证书、是否阻止 Googlebot

**跳转与状态码：**

| 组合 | 结果 | 判定 |
|---|---|---|
| `http://www.toolwild.com/` | **301** → `https://www.toolwild.com/` | 正确 |
| `https://www.toolwild.com/` | **200** | 正确 |
| `http://toolwild.com/` | **200**（停放页 `<title>Parking Page</title>`） | **有问题** |
| `https://toolwild.com/` | 本环境无法测定 | 见下方说明 |

**是否阻止 Googlebot：没有。**

用 Googlebot UA 实测：

```
Googlebot → /sitemap.xml        200  application/xml  59,425
Googlebot → /              200  74,047
Googlebot → /sitemap-index.xml  404
```

三条都没有出现 403/503，说明 Cloudflare 侧**没有开 Bot Fight Mode 之类会误伤 Googlebot 的拦截**。这一项可以排除——这是「无法抓取」问题里最容易误判的方向，你这里恰好是干净的。

**证书状态：无法确认，如实说明。**

`https://toolwild.com/` 在我这个环境里握手拿到的是沙箱自己的代理证书（`CN=zeroproxy.local`，签发者 `CN=WorkBuddy Dedicated CA`），不是你的真实证书，所以 `HTTP 000` 这个结果**不能当作站点故障的证据**。

我试了证书透明日志（crt.sh）绕过代理，但 `toolwild.com` 和 `www.toolwild.com` 都返回空数组——连正常的 www 都查不到，说明是接口不可用，不能据此推断「裸域没有证书」。

**这一项需要你本地确认**：用浏览器打开 `https://toolwild.com/`，看是否报证书错误。

> 有个关联风险值得提前知道：`public/_headers` 里配了 `Strict-Transport-Security: max-age=31536000; includeSubDomains`。一旦你的浏览器访问过 `https://www.toolwild.com/`，HSTS 就会让你的浏览器**强制**把 `toolwild.com` 也走 HTTPS。如果裸域真的没有证书，用户看到的不再是停放页，而是浏览器的红色证书警告页——比现在更糟。这条链路我在环境里验不了，只能在真实浏览器里验。

### 8. Sitemap 内容是否有 404、重复、noindex

**结论：全部通过，130 条没有一条有问题。**

用 Googlebot UA 逐条请求 130 个 URL 的结果：

| 检查项 | 结果 |
|---|---|
| `<loc>` 总数 | 130 |
| 去重后数量 | **130**（0 条重复） |
| 逐条 HTTP 状态 | **130/130 = 200**，0 条 404 / 0 条 301 |
| 含 `?` 参数 / `#` 锚点 / 大写的 URL | **0 条** |
| 被标记 noindex 却在 sitemap 里的页面 | **0 条** |
| 站点有页面但漏出 sitemap | **0 条**（130 个页面一个不少） |
| `lastmod` 格式 | 130/130 为 `YYYY-MM-DD` |
| hreflang | 130/130 三语齐备，互指 0 断链，`x-default` 全指英文 |

**这份 sitemap 的质量高于大多数站点，不需要为它做任何修改。** 问题从来不在文件内容上。

---

## 三、问题清单与优先级

| 编号 | 优先级 | 问题 | 位置 | 影响 |
|---|---|---|---|---|
| 1 | **P0** | GSC 提交了不存在的 `sitemap-index.xml` | GSC 后台（非代码） | 报错常驻，已发现 0 |
| 2 | **P1** | 裸域 `http://toolwild.com/` 返回 200 停放页 | `public/_redirects:10` 规则从未生效 | 品牌词可能撞上停放页；接 GSC 网域资源后污染覆盖率报告 |
| 3 | **P2** | `_headers` 里的缓存规则写的是 `/assets/*`，实际产物是 `/_astro/` | `public/_headers:10` | 规则从未匹配，静态资源缓存只有 4 小时而非 1 年（上一轮报告已记录，与本次无关） |
| 4 | **P2** | robots.txt 声明 `sitemap.xml`，GSC 里填 `sitemap-index.xml`，两处不一致 | `src/pages/robots.txt.js` + GSC | 维护歧义，容易再次填错 |

**只有一个 P0，而且它不在代码里。** 这一点很重要：不需要改任何代码就能解决主问题。

---

## 四、修复方案（三个选项，我推荐 A）

### 方案 A：在 GSC 改提交地址（推荐，零代码改动）

1. GSC → 左侧「站点地图」→ 找到那条 `sitemap-index.xml` → 右侧三个点 → **删除**
2. 在同一页面输入框填 `sitemap.xml` → 提交
3. 24 小时内状态应变为「成功」，已发现网址 **130**

**为什么推荐**：现有 `/sitemap.xml` 已经过 8 项严格校验全部通过，130 条 URL 全 200、hreflang 互指无断链、lastmod 齐全。为了一个文件名去重写整条生成逻辑，是把能正常工作的东西拆掉重装。

另外，`robots.txt` 里声明的也是 `sitemap.xml`，Google 本来就能自己发现。删掉错误记录后，两条通道就一致了。

### 方案 B：改用官方插件 `@astrojs/sitemap`

需要改的地方：

```bash
npm i -D @astrojs/sitemap
```

```js
// astro.config.mjs
import sitemap from '@astrojs/sitemap';
export default defineConfig({
  site: SITE_URL,
  integrations: [sitemap({
    i18n: { defaultLocale: 'en', locales: { en: 'en', zh: 'zh-CN' } },
  })],
  // ...
});
```

然后**必须删掉** `src/pages/sitemap.xml.js`，否则两个来源会打架。

**我不推荐这条路**，因为现有自建路由里有四段逻辑，插件都要用 `filter` / `serialize` 重新实现一遍，漏一个就出问题：

1. `SITE_UPDATED` 常量——站点级修订日，**刻意不用构建当天日期**（注释里写了原因：每次构建都刷 lastmod，Google 会判定不可信并整体忽略）
2. `isEnabled('finance')` / `isEnabled('socialSecurity')` 模块开关——关掉哪个模块，对应 URL 自动消失
3. `liveCalculators` 过滤——`planned` 状态的养老金计算器**永远不进 sitemap**
4. `lastmod` 取 `m.updatedAt || m.addedAt`——按工具逐个取值，不是全站一个日期

这四条都是踩过坑才写下的，换插件等于重考一遍。

### 方案 C：加一个 `sitemap-index.xml` 路由做兼容（折中）

新建 `src/pages/sitemap-index.xml.js`，返回一个只含一条记录的 sitemapindex，指向 `/sitemap.xml`。这样 GSC 里已提交的那个地址就能直接生效，不用删记录。

**适用场景**：如果你不想在 GSC 里动已有记录，或者担心删了之后要重新等审核。

**代价**：多一个文件、多一层跳转，本质上是为了迁就一个填错的地址。

---

## 五、我建议的执行顺序

1. **先做方案 A**（GSC 改地址），这是主问题的解，成本 2 分钟，不碰代码
2. **再修裸域**（P1）：Cloudflare Pages → Custom domains 加 `toolwild.com`，让 `public/_redirects:10` 那条沉睡的 301 真正生效
3. **顺手在本地浏览器验一次 `https://toolwild.com/` 的证书**，确认 HSTS 那条风险是否存在
4. **P2 两项**（`/assets/*`→`/_astro/*`、缓存策略）可以留到下一批，与收录无关

---

## 六、需要你确认的事

1. **选哪个方案**（A / B / C）？我推荐 A。
2. **裸域是否本轮一并修**？它需要你在 Cloudflare 后台操作，我改不了。
3. 如果选 C，我需要新建 `src/pages/sitemap-index.xml.js`——这属于新增文件，等你点头。

---

## 七、我无法验证的项

如实列出，不猜：

1. **裸域的真实证书状态**——沙箱代理证书干扰，crt.sh 接口也不可用，需你本地浏览器确认
2. **GSC 后台是否还有其他 sitemap 记录**（比如已经成功抓取的那条）——需要账号权限
3. **Google 是否已通过 robots.txt 抓到 `/sitemap.xml`**——同上，但可能性很高
4. **当前已被索引的页面数**——需要 GSC
5. **Cloudflare 是否开了 Bot Fight Mode**——我只能用 Googlebot UA 反推「没有误伤」，看不到开关本身

---

## 八、一句话总结

代码没问题，sitemap 也没问题，**是 GSC 里那个地址填错了**。`sitemap-index.xml` 是 `@astrojs/sitemap` 插件的产物名，本站用的是手写路由，只产出 `sitemap.xml`。去 GSC 删掉那条、改填 `sitemap.xml`，P0 就结束了，一行代码都不用动。
