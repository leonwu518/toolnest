# Google 收录提交与 Search Console 接入指南

**站点**：https://www.toolwild.com/
**日期**：2026-12-03
**状态**：技术侧已就绪，账号侧待你操作

---

## 一、先说结论：这一步我无法代做

Google 收录提交必须登录 Search Console，验证的是**域名所有权**。我没有你的 Google 账号，也没有 Cloudflare 账号权限，所以不能替你点「验证」和「提交站点地图」。

我能做的是：**把提交前该具备的条件全部核实到位**，并把验证通道预先铺好，让你只需在自己账号里走几步。

另外有一件事要说清：网上流传的「ping 一下 Google 就提交了」早已失效。我实测了：

| 端点 | 实测结果 |
|---|---|
| `google.com/ping?sitemap=...` | 连接失败（官方 2023 年 6 月下线） |
| `bing.com/ping?sitemap=...` | **410 Gone**（同样下线） |

所以不要再指望脚本推送。收收录只有两条正规通道：**sitemap + GSC**，和**外部链接自然发现**。

---

## 二、提交前的技术就绪性（已逐项实测）

Google 来抓的时候不会扑空，这是我能保证的部分。

| 检查项 | 实测结果 | 判定 |
|---|---|---|
| sitemap.xml 可访问 | 200，`application/xml`，59,425 字节 | 通过 |
| URL 条数 | **130 条**（上限 50,000） | 通过 |
| 命名空间 | 默认命名空间 + `xmlns:xhtml` 正确 | 通过 |
| 每个 URL 的 lastmod | 130/130 齐全，`YYYY-MM-DD` 格式 | 通过 |
| hreflang 三语齐备 | 130/130 均为 `en` / `zh-CN` / `x-default` | 通过 |
| hreflang 互指 | 0 处断链、0 处对端缺失 | 通过 |
| x-default 指向 | 全部指向英文页，无一处指向中文 | 通过 |
| 是否有 noindex 混进 sitemap | 0 处 | 通过 |
| 是否有页面漏出 sitemap | 0 处（130 个页面全收录） | 通过 |
| robots.txt | 存在，`Allow: /` + 声明 sitemap | 通过 |
| 130 个 URL 的 HTTP 状态 | 全部 200 | 通过 |
| canonical | 130 页全部自指且为 www 域 | 通过 |

**这份 sitemap 没有需要修的地方**，可以直接提交。

---

## 三、你需要做的三步

### 第 1 步：建立「网域」资源（推荐）

打开 https://search.google.com/search-console → 左上角资源下拉 → **添加资源** → 选左边**「网域」**（不是右边「网址前缀」）。

输入 `toolwild.com` —— **不带 www，不带 https://**。

> 为什么选「网域」而不是「网址前缀」：网域资源一次覆盖 `toolwild.com`、`www.toolwild.com` 和所有子域，而且它会把裸域和 www 的收录数据放在一起看。你的站点恰好存在裸域问题（见第五节），用网域资源才能看见全貌。

### 第 2 步：用 DNS TXT 验证

Google 会给你一串形如 `google-site-verification=xxxxxxxxxxxxxxxx` 的值。去 Cloudflare：

**DNS → 记录 → 添加记录**

| 字段 | 填什么 |
|---|---|
| 类型 | `TXT` |
| 名称 | `@` |
| 内容 | 整串粘贴，**包含 `google-site-verification=` 前缀** |
| TTL | Auto |

保存后回 GSC 点**验证**。DNS 生效通常几十秒，慢的话几分钟。

> 你的域名 NS 已经在 Cloudflare（`toolwild.com` 与 `www` 都解析到 `104.21.63.251` / `172.67.173.177`），所以这条 TXT 加得进去。

### 第 3 步：提交 sitemap

GSC 左侧 → **站点地图** → 输入框填 `sitemap.xml` → 提交。

提交后状态应该是「成功」，已发现网址 **130**。如果显示「无法获取」，等 24 小时再看，多半是刚验证完的抓取延迟。

---

## 四、提交后不要一页页点「请求编入索引」

这是新手最容易浪费时间的地方。「网址检查 → 请求编入索引」有配额，大约**每天 10 条出头**，130 页硬提要两周，而且提了也不保证收录。

正确做法：**sitemap 负责全量，手动请求只给最值钱的几页。**

建议优先手动请求这 5 条：

```
https://www.toolwild.com/
https://www.toolwild.com/zh/
https://www.toolwild.com/finance/mortgage-calculator/
https://www.toolwild.com/zh/social-security/retirement-age/
https://www.toolwild.com/tools/word-counter/
```

其余 125 条交给 sitemap 自然抓取。

---

## 五、建议先修一个前置问题：裸域是停放页

这是**目前唯一会实质影响收录质量的问题**，建议在提交前或提交后立刻处理。

**现象**：`http://toolwild.com/`（不带 www）返回 200，内容是一个 `<title>Parking Page</title>` 的注册商停放页。

**为什么影响收录**：Google 会把 `toolwild.com` 和 `www.toolwild.com` 当作两个不同的主机名。用户搜品牌词时，有可能先看到那个停放页；接了 GSC 网域资源后，「覆盖率」报告里也会出现一条莫名其妙的已索引页面。

**修法**（Cloudflare 后台，两处）：

1. **Cloudflare Pages → 你的项目 → Custom domains → 添加 `toolwild.com`**
   挂上之后，仓库里 `public/_redirects` 那条早已写好但从未生效的裸域 301 规则才会真正开始执行。

2. 若第 1 步因 CNAME 冲突受阻，改用 **Rules → Redirect Rules** 新建一条：
   - 匹配：`Hostname equals toolwild.com`
   - 目标：`https://www.toolwild.com` + 保留路径
   - 状态码：**301**

修完自查：`curl -I http://toolwild.com/` 应返回 `301` 且 `Location: https://www.toolwild.com/`。

> **一处我无法确认的事**：`https://toolwild.com/`（https 裸域）在我这个环境里握手拿到的是沙箱自己的代理证书（`CN=zeroproxy.local`），没法判定你的真实证书状态。**请你在自己浏览器里打开一次 https://toolwild.com/ 看是否报证书错误**，如果报错，说明 Cloudflare 的 Universal SSL 没覆盖裸域，需要在 SSL/TLS 里补一条。
>
> 上一轮检查报告里写的「https 裸域无法建立连接」，现在看可能是沙箱代理造成的误判，以此处更正为准。

---

## 六、我这边已经备好的通道

如果你不想动 DNS（比如怕影响邮箱记录），可以走 **HTML 标记验证**：GSC 选「网址前缀」方式 → 选「HTML 标记」→ 复制那行 `<meta name="google-site-verification" content="...">`。

这条路径的代码我已经铺好了，**不需要再改代码**：

`src/layouts/MainLayout.astro` 新增

```astro
/* Search Console 的 HTML 标记验证：留空则整段不渲染。 */
const GSC_VERIFICATION = import.meta.env.PUBLIC_GSC_VERIFICATION || '';
```

```astro
{GSC_VERIFICATION && <meta name="google-site-verification" content={GSC_VERIFICATION} />}
```

实测结果：

- 不设变量 → `dist/` 全站 **0 处**输出，线上字节数完全不变
- 设 `PUBLIC_GSC_VERIFICATION=VERTEST-abc123` → **130/130 页**全部注入

你要做的是：Cloudflare Pages → Settings → Environment variables → 加 `PUBLIC_GSC_VERIFICATION` = 你拿到的 content 值（**只填 content 里的字符串，不要带 `<meta>` 标签本身**）→ 重新部署 → 回 GSC 点验证。

> 验证串放环境变量而不是写进代码，是因为它属于账号凭据，写进仓库会被 git 历史永久保留；换账号时也不用再提交一次代码。

**这个改动随本次提交一起上线。** 因为缺省不输出任何字节，线上 130 页的 HTML 与改动前逐字节相同，不产生任何可见变化；只有你配了环境变量，它才开始输出。

---

## 七、关于 `toolwild.pages.dev`

Cloudflare 的预览域 `toolwild.pages.dev` 同样是可访问、且 `robots.txt` 是 `Allow: /` 的。理论上 Google 可能索引它，形成重复内容。

**实际风险低**：它的 canonical 已经正确指向 `https://www.toolwild.com/`，Google 会做合并。

但有一个限制要说明：Cloudflare Pages 的 `_headers` 无法按 hostname 区分，所以**没办法单独给 pages.dev 加 `noindex`**。`_headers` 会同时作用于两个域名，给 pages.dev 加 noindex 就等于给正式站也加了。

结论：保持现状，靠 canonical 解决。不要为此在 `_headers` 里写条件判断，那是改不动的东西。

---

## 八、提交后的观察节奏

收录不是提交完就开始的事，预期要放对。

| 时间 | 该看什么 | 正常表现 |
|---|---|---|
| 24 小时内 | 站点地图状态 | 「成功」，已发现 130 |
| 3–7 天 | 覆盖率 → 已编入索引 | 从 0 开始爬坡，可能只有首页和几个栏目页 |
| 2–4 周 | 已编入索引数 | 大部分页面进入；少量标记「已发现但未编入索引」是常态 |
| 4–8 周 | 效果 → 查询 | 开始出现长尾词曝光 |

**「已发现但尚未编入索引」不代表出错**，它表示 Google 知道这个 URL 但认为暂时不值得抓。130 页的新站出现几十条这个状态非常正常，不要因此反复提交。

真正需要处理的是**「已编入索引但被排除」**里的 `noindex` 和 `备用网页（有适当的规范标记）` —— 后者说明 canonical 有问题，届时再查。

---

## 九、我无法验证的项

如实列出，不编数字：

1. **GSC 是否已存在该资源** —— 没有你的账号凭据，看不到。如果你之前建过，直接进那个资源提交 sitemap 即可，不必重建。
2. **当前已被 Google 收录多少页** —— 需要 GSC 或 `site:` 查询，前者要权限，后者结果极不准。
3. **是否已提交过 sitemap** —— 同上。
4. **https 裸域的真实证书状态** —— 沙箱代理干扰，需你本地确认。
5. **GSC 的 Core Web Vitals 现场数据** —— CrUX 接口在本环境不可达。

---

## 十、一句话总结

sitemap 本身没有任何要改的地方，130 条全部合规、可直接提交。你需要的只是**在自己的 GSC 账号里加一条 DNS TXT、提交一次 sitemap**，然后顺手把裸域停放页 301 到 www。

如果验证想走 HTML 标记，代码通道我已经备好，等你给验证串。
