# SEO 检查报告说明

本目录由 `scripts/seo-audit.mjs` 生成，全部为**只读**抓取结果，不修改生产环境。

## 文件

| 文件 | 说明 |
|---|---|
| `weekly-YYYY-MM-DD.md` | 周检报告（10 项检查） |
| `monthly-YYYY-MM.md` | 月报（汇总 + 下月建议），每月覆盖同名文件 |
| `snapshot.json` | 上次运行时的页面快照，用于识别「新增页面」 |
| `history.jsonl` | 每次运行的汇总行，用于趋势 |
| `gsc-credentials.json` | Google Search Console 服务账号凭据，**未提供时报告标注「未连接」** |

## 手动运行

```bash
npm run seo:audit      # 周检
npm run seo:monthly    # 月报
```

## 十项检查对照

| 需求 | 实现方式 |
|---|---|
| Sitemap 正常 | 200 / Content-Type / 重复 / 协议 / 域名 / 尾斜杠 / lastmod 合法性 / 中英配对 / hreflang 回指 / 禁用模块泄漏 |
| robots.txt 正常 | 200 / `User-agent: *` / 是否误写 `Disallow: /` / Sitemap 声明 |
| 网站可访问 | 首页状态与响应时间 / http→https / 裸域→www |
| 新页面 Title & Description | 全站唯一性 + 缺失 + 长度（中文按 2 字符宽度计算，模拟 SERP 截断） |
| 404 / 500 | sitemap 全量 URL 状态码 + 不存在 URL 的软 404 探测 |
| 错误 Canonical | 是否自指 / 是否被多页共用 / 是否缺失 |
| noindex 异常 | meta robots 与 X-Robots-Tag，与 sitemap 交叉比对 |
| 新页面内链 | 抓取全站 HTML 构建链接图，统计每个 URL 的站内入链数 |
| 重复 / 低质 | Title/Description 重复、正文 5-gram Jaccard >90%、可见文本 <600 字符 |
| GSC 收录数据 | 有凭据则调 API；无凭据则明确标注「未连接」，**不给任何估算值** |

## 接入 GSC（可选，但月报的收录数依赖它）

1. 在 Google Cloud 建服务账号，启用 **Google Search Console API**，下载 JSON 密钥；
2. 存为 `reports/seo/gsc-credentials.json`；
3. GSC → 设置 → 用户和权限 → 添加该服务账号的 `client_email`，权限选「受限」；
4. 再跑 `npm run seo:audit`，报告第六节会自动填数字。

> 说明：GSC 的「已发现 / 已抓取 / 已收录」逐页状态需要调用 URL Inspection API（每 URL 一次）。当前脚本只拉总点击/展示/排名/CTR 与 sitemap 状态；逐页收录状态请在 GSC「网页」页查看，或后续授权后扩展。

## 已知问题（每次都会出现，非新增）

- 裸域 `https://toolwild.com` 返回 522：DNS 的 `@` 记录未指向 Pages 项目，且现有 API token 缺 `DNS:Edit` 权限，需在 Cloudflare 面板手动加 CNAME 并开代理。
- 周检报出的 hreflang `x-default` 错误：代码已修复，**待部署**。
