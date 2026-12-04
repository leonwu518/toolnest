# ToolWild 部署说明（Cloudflare Pages）

**正式域名：`https://www.toolwild.com`**

网站是**纯静态站点**（Astro `output: 'static'`），构建产物为 `dist/`，不需要服务器、数据库或付费 API。Cloudflare Pages 免费套餐即可承载。

> ## ⚠️ 重要更正（2026-11-28 实测）
>
> **`toolnest.pages.dev` 不是本项目的站点，而是第三方已占用的 React 应用**（页面加载 `/static/js/main.c8078379.js`、`manifest.json`，标题 `ToolWild`，与本项目 Astro 产物无关）。该子域是 Cloudflare Pages 的全局命名空间，先到先得。
>
> **绝对不要把 `www.toolwild.com` 的 CNAME 指向 `toolnest.pages.dev`**，否则域名会打开别人的网站。
>
> 本项目目前**只推送到了 GitHub，尚未部署到 Cloudflare Pages**。必须先创建自己的 Pages 项目、拿到后台分配的 `<项目名>.pages.dev`，再做域名绑定。正确顺序见下：
>
> **① 部署站点（第三节）→ ② 后台绑定自定义域（第四节）→ ③ Spaceship 写 CNAME → ④ 根域 301**

---

## 一、当前状态（实测）

| 项目 | 结果 |
|---|---|
| 权威 DNS（NS） | `launch1.spaceship.net`、`launch2.spaceship.net` → DNS 托管在 **Spaceship** |
| `toolwild.com`（根域） | A 记录 `34.216.117.25` / `54.149.79.189`，HTTP 200、HTTPS 不可用 → 注册商停放页 |
| `www.toolwild.com` | `NXDOMAIN`，**尚未添加任何解析记录** |
| `toolnest.pages.dev` | 已有 A 记录，返回第三方 React SPA，**不可作为 CNAME 目标** |
| `toolwild.pages.dev` | `NXDOMAIN`（空闲），推荐用作本项目名 |
| GitHub 仓库 | `leonwu518/toolnest`，`main` = `fce82d2`，本地与远程一致；最新 CI `46107066201` 为 `success` |
| Cloudflare Pages | 尚未创建本项目；仓库未配置 `CLOUDFLARE_*` Secrets，CI 的部署步骤按设计跳过（构建验证仍全绿） |

---

## 二、代码侧已完成（无需再改）

| 配置项 | 当前值 | 说明 |
|---|---|---|
| `SITE_URL` 默认值 | `https://www.toolwild.com` | `astro.config.mjs`、`src/lib/site.js`、工具页兜底值均为该域名；canonical、hreflang、`sitemap.xml`、`og:url`、JSON-LD 全部跟随它 |
| 环境变量覆盖 | `SITE_URL` | 部署平台仍建议显式设置为 `https://www.toolwild.com` |
| 联系邮箱 | `hello@toolwild.com` | `src/pages/[lang]/[page].astro` 中反馈表单生成 `mailto:` 草稿；需配置邮箱或邮件转发才能真正收信 |
| Pages 项目名 | 默认 `toolwild` | `.github/workflows/deploy.yml` 用 `CLOUDFLARE_PROJECT_NAME` 变量覆盖，不再写死被占用的 `toolnest` |

本地验证：`SITE_URL=https://www.toolwild.com npm run build && npm run verify`。

---

## 三、第 1 步：把站点部署到 Cloudflare Pages

先完成部署，后台才会分配 `<项目名>.pages.dev`，这是后面 CNAME 的唯一正确目标值。

### 方式 A：Git 仓库连接（推荐，一次配置自动发布）

1. 代码已在 GitHub：`https://github.com/leonwu518/toolnest`，分支 `main`。
2. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**。
3. 选择 GitHub 与仓库 `leonwu518/toolnest`，点击 **Begin setup**。
4. 构建配置：

   | 配置项 | 值 |
   |---|---|
   | Production branch | `main` |
   | Framework preset | `Astro`（或选 `None` 后手动填写下面两项） |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory | （留空） |
   | Node.js version | `22` |

5. 环境变量（**Settings → Environment variables**）：
   - `SITE_URL` = `https://www.toolwild.com`（Production 与 Preview 均可设置）
   - `NODE_VERSION` = `22`
6. 项目名填 **`toolwild`**（实测该子域空闲）。若被占用，Cloudflare 会自动分配 `<项目名>-<随机>.pages.dev`，**以后台实际显示为准**。
7. 点击 **Save and Deploy**。首次构建约 1–2 分钟，完成后访问 `https://<项目名>.pages.dev/zh/` 确认是本项目的中英文页面。

> 以后每次 `git push` 到 `main` 都会自动构建并发布；Pull Request 会生成预览环境。
> 采用方式 A 时，请勿同时启用方式 C 的 GitHub Actions 部署，避免重复发布。

### 方式 B：Wrangler CLI 直接上传（不用 Git）

```bash
npm install -D wrangler          # 或使用 npx，不必写入依赖
npx wrangler login
SITE_URL=https://www.toolwild.com npm run build
npx wrangler pages deploy dist --project-name toolwild --branch main
```

首次执行会提示创建项目。适合本地一键发布。

### 方式 C：GitHub Actions（可选）

仓库已提供 `.github/workflows/deploy.yml`。在 GitHub 仓库
**Settings → Secrets and variables → Actions** 中添加：

| 名称 | 类型 | 说明 |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Secret | Cloudflare API Token，需含「Cloudflare Pages: Edit」权限 |
| `CLOUDFLARE_ACCOUNT_ID` | Secret | Cloudflare Account ID |
| `SITE_URL` | Variable | `https://www.toolwild.com` |
| `CLOUDFLARE_PROJECT_NAME` | Variable（可选） | Pages 项目名，默认 `toolwild` |

工作流：安装依赖 → 单元测试 → 完整性自检 → 构建 → 产物校验；仅在配置了两个 Secrets 后才继续 `pages deploy`。未配置时仍完成全部构建验证并标记成功，不会留下失败记录。

---

## 四、第 2 步：绑定自定义域 + DNS 解析

### 方案 A（推荐，改动最小）：只启用 `www`，DNS 留在 Spaceship

1. 在 **Cloudflare Pages 项目 → Custom domains → Set up a domain** 输入 `www.toolwild.com` 并继续。
   **必须先在后台发起绑定**；只手动加 CNAME 而不关联域名会导致访问返回 `522`。
2. 后台显示的 CNAME 目标值就是第三节拿到的 **`<项目名>.pages.dev`**（例如 `toolwild.pages.dev`）。
   **不要填 `toolnest.pages.dev`**——那是别人的站点。
3. 登录 [Spaceship](https://www.spaceship.com/) → **Advanced DNS** → 选中 `toolwild.com` → **Add record**：

   | Type | Name | Points to | TTL |
   |---|---|---|---|
   | `CNAME` | `www` | `toolwild.pages.dev`（以 Cloudflare 后台显示为准） | 3600 |

   `Name` 只填 `www`，不要填完整域名，Spaceship 会自动补全。
4. 回到 Cloudflare 等待自定义域状态变为 **Active**（证书自动签发，通常几分钟到几小时）。
5. 根域 `toolwild.com`：在 Spaceship 用 **URL Forwarding** 设 301 跳转到 `https://www.toolwild.com`。
   不建议直接把根域 CNAME 指向 Pages —— Cloudflare 规定 apex 域必须先成为 Cloudflare zone，见方案 B。

### 方案 B（根域也交给 Cloudflare，可用 apex 作为主域）

1. Cloudflare Dashboard → **Add a site** → 输入 `toolwild.com`，记下分配的两个 nameservers。
2. Spaceship → 把 Nameservers 改为 **Custom**，填入这两个值。生效后 DNS 记录全部在 Cloudflare 管理，Spaceship 里的记录不再生效。
3. Pages → **Custom domains** 添加 `toolwild.com`（apex，Cloudflare 会自动创建 CNAME）与 `www.toolwild.com`。
4. 用 Cloudflare **Redirect Rules** 把根域与 `www` 统一到规范域名；同时把 `SITE_URL` 改成最终选定的规范域名并重新构建。

> 本项目当前固定以 `www.toolwild.com` 为规范域名。若改用 apex，需要同步修改 `astro.config.mjs`、`src/lib/site.js` 与 `src/pages/[lang]/tools/[slug].astro` 的默认值，否则 canonical 会与访问域名不一致。

### 验证解析是否生效

```bash
# 查 CNAME（阿里云 DoH，国内可用）
curl -s "https://dns.alidns.com/resolve?name=www.toolwild.com&type=CNAME"
# 查站点与安全头
curl -I https://www.toolwild.com/
curl -s https://www.toolwild.com/robots.txt
curl -s https://www.toolwild.com/sitemap.xml | grep -c "<loc>"
```

预期：CNAME 返回指向**自己项目的** `*.pages.dev`；`canonical`、`og:url`、sitemap 的 `<loc>` 与 `xhtml:link` 均为 `https://www.toolwild.com/...`。

---

## 五、部署后验证清单

- [ ] `https://www.toolwild.com/` 自动跳转到 `/zh/` 或 `/en/`
- [ ] `https://toolwild.com/` 301 跳转到 `https://www.toolwild.com/`（或按方案 B 反向统一）
- [ ] 中英文切换后停留在同一工具页面（例如 `/zh/tools/merge-pdf/` ↔ `/en/tools/merge-pdf/`）
- [ ] 页面源码中的 `canonical` 与 `hreflang` 指向 `https://www.toolwild.com`
- [ ] `https://www.toolwild.com/sitemap.xml` 可访问，包含 79 条 URL
- [ ] `https://www.toolwild.com/robots.txt` 中的 Sitemap 地址为 `https://www.toolwild.com/sitemap.xml`
- [ ] 深色模式、收藏、最近使用、备份导出/导入功能正常
- [ ] 手机端打开首页与工具页无横向滚动
- [ ] 任意一个 PDF / 图片工具确认完整本地处理（开发者工具 Network 中不出现文件上传请求）
- [ ] 安全响应头生效（`curl -I https://www.toolwild.com/` 查看 `content-security-policy`）

### 提交搜索引擎

- Google Search Console：添加资源 → 站点地图 → 提交 `sitemap.xml`
- Bing Webmaster Tools：导入 Google 数据或直接提交 sitemap
- 百度搜索资源平台：普通收录 → sitemap → 提交 `sitemap.xml`

---

## 六、安全头与缓存（public/_headers）

```
/*            CSP、X-Content-Type-Options、X-Frame-Options、Referrer-Policy、Permissions-Policy
/assets/*     Cache-Control: public, max-age=31536000, immutable（Astro 带哈希的静态资源）
```

CSP 允许 `'unsafe-inline'` 脚本，仅用于 `<head>` 中防止主题闪烁的极小内联脚本；其余脚本均来自同源静态资源。
如果后续接入统计脚本，需要把对应域名加入 `script-src` / `connect-src`。

---

## 七、常见问题

| 现象 | 原因与处理 |
|---|---|
| 打开域名看到别人的 `ToolWild` React 网站 | CNAME 误填成 `toolnest.pages.dev`（第三方已占用）。改成自己项目的 `<项目名>.pages.dev`，并确认 Pages 后台自定义域已绑定 |
| `www.toolwild.com` 返回 `522` | 只手动加了 CNAME、没有先在 Pages 后台 **Custom domains** 发起绑定；先在后台关联域名再改 DNS |
| `*.pages.dev` 打不开或内容不对 | 项目尚未部署或部署到了别的项目名；按第三节重新部署，并核对后台显示的默认域名 |
| 自定义域长期停在 `Pending` / 证书未签发 | 检查 CNAME 是否生效、是否存在限制 CA 的 CAA 记录；Spaceship 的停放 A 记录不影响 `www` |
| `www` 仍显示注册商停放页 | CNAME 尚未生效或填成了完整域名（`www.toolwild.com`）；`Name` 只需填 `www` |
| canonical 指向别的域名 | 设置了不同的 `SITE_URL` 或设置后未重新构建；生产环境变量统一为 `https://www.toolwild.com` |
| 根域直接 CNAME 到 Pages 不生效 | Cloudflare 要求 apex 域先加入 Cloudflare zone 并改 NS；根域改用 URL Forwarding 或走方案 B |
| `git push` 返回 502 | 智能 HTTP 通道间歇故障（GitHub API 正常）。显式传令牌即可：`git -c http.extraheader="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$(gh auth token)" | base64 -w0)" push origin main`；或稍后重试 |
| 构建报错 `Node version` | 在环境变量中设 `NODE_VERSION=22`，本机需 Node ≥ 20.3 |
| 直接打开 `dist/zh/tools/x/index.html` 样式丢失 | 静态站点需通过 HTTP 访问（资源为根路径 `/_astro/...`），用 `npm run preview` 或部署后访问 |
| PDF / Excel 工具首次点击稍慢 | 对应库按需动态加载（gzip 约 180 KB），仅首次加载，之后浏览器缓存 |
| 反馈表单点击无反应 | 表单生成 `mailto:` 草稿，需要本机已配置邮件客户端；请为 `hello@toolwild.com` 配置实际收信 |

---

## 八、在线翻译服务配置

翻译是本站唯一需要服务端的工具：`functions/api/translate.js` 以 Cloudflare Pages Function 形式部署，密钥只存在服务端环境变量中，浏览器只请求同源的 `/api/translate`。

### 1. 部署形态

| 方式 | 是否需要额外配置 |
|---|---|
| Cloudflare Pages 的 Git 集成（当前使用） | 不需要。构建时自动识别仓库根目录的 `functions/`，与 `dist/` 一起发布 |
| `wrangler pages deploy dist` 直接上传 | 在仓库根目录执行，Wrangler 会一并编译 `functions/`；只上传 `dist` 而脱离仓库根目录会丢失接口 |

本次已在本地用 `wrangler pages dev dist --binding ...` 实测：接口与静态页面同源工作。

### 2. 环境变量（Settings → Environment variables）

生产与预览环境都要配置。**不要加 `PUBLIC_` 前缀**，否则会被打进前端产物。

| 变量 | 必填 | 说明 |
|---|---|---|
| `TRANSLATE_PROVIDER` | 否 | `auto`（默认）/ `deepl` / `google` / `libre` / `google-free`；`auto` 按 DeepL → Google → Libre → google-free 取第一个可用的 |
| `TRANSLATE_FREE_FALLBACK` | 否 | 免费兜底开关，默认 `on`；设成 `off` 后，没有官方密钥时回到 503「暂不可用」 |
| `DEEPL_API_KEY` | 三选一 | DeepL API key；以 `:fx` 结尾自动走 `api-free.deepl.com`，否则走 `api.deepl.com` |
| `GOOGLE_TRANSLATE_API_KEY` | 三选一 | Google Cloud Translation v2 的 API Key（需在 GCP 启用 Cloud Translation API 并绑定结算） |
| `LIBRETRANSLATE_URL` | 三选一 | 自建实例地址，如 `https://lt.example.com`；不要填公共实例 |
| `LIBRETRANSLATE_API_KEY` | 否 | 自建实例开启了 API key 时填写 |
| `TRANSLATE_MAX_CHARS` | 否 | 单次字符上限，默认 5000，硬上限 10000 |
| `TRANSLATE_RATE_LIMIT` | 否 | 每 IP 窗口内请求数，默认 60 |
| `TRANSLATE_RATE_WINDOW` | 否 | 限流窗口秒数，默认 600 |
| `TRANSLATE_TIMEOUT_MS` | 否 | 调用供应商超时，默认 12000 |

> 默认 `TRANSLATE_FREE_FALLBACK=on`：即使一个密钥都没配，翻译也能用。此时走 `google-free`——Google 翻译网页端的公开接口，无需密钥、支持全部 29 种语言。页面会在输入框上方明确标注「免费机器翻译通道，文本会转发给 Google 处理」。
>
> 该通道没有服务等级保证，Google 侧可能限流（返 429）。正式商用建议至少配置一家官方通道，配置后 `auto` 会自动切到官方通道，页面文案随之切换，无需改代码。
>
> 只有显式设置 `TRANSLATE_FREE_FALLBACK=off` 且无官方密钥时，接口才返回 503 `not_configured`，页面显示「翻译服务暂不可用」并禁用按钮——**任何情况下都不会返回伪造译文**。

### 3. 让翻译稳定下来（推荐做一次）

免费通道（google-free）没有服务等级保证。Cloudflare 的机房出口 IP 是共享的，Google 会周期性对这些 IP 限流，表现为「翻译引擎当前繁忙」。代码已经做了两轮并发换入口重试，但无法根治。

有两个办法，任选其一：

**A. 绑定 Workers AI（免费、免密钥，1 分钟）—— 本站已绑定**

1. Cloudflare Dashboard → Workers & Pages → 选中本站 Pages 项目 → Settings → **Functions** → **Bindings**（部分界面在 *Workers AI* 分组下）
2. Add → 选择 **Workers AI** → 变量名填 `AI` → Save
3. 回到 Deployments，点一次 **Retry deployment**（或随便推一次提交）

绑定后，`google-free` 被限流时会自动改用 `@cf/meta/m2m100-1.2b` 在本机推理。验证方式：

```bash
curl -s https://www.toolwild.com/api/translate | grep -o '"aiFallback":[a-z]*'
# true 表示绑定已生效

# 强制走本机模型，确认这条链路真的通
curl -s -X POST https://www.toolwild.com/api/translate \
  -H 'Content-Type: application/json' \
  -d '{"text":"Hello","source":"auto","target":"zh","hint":"en","transport":"ai"}'
# 期望：provider=workers-ai、viaFallback=true，并返回译文
```

免费额度 10,000 Neurons/天，按短句翻译的量级够用。**质量明显弱于 Google/DeepL**（m2m100 是 2021 年的模型，短句、含数字的片段偶有编造），所以走兜底时页面会在结果下方标注「本次由备用引擎翻译」，让用户知道质量差异，而不是默默降级。

> 为什么不换成 Llama 3.1 做兜底：Workers AI 上的 Llama 系列需要先在控制台接受 Meta 的许可协议，未接受时调用直接返回 502；即便可用，token 成本与延迟也高于兜底所需的量级。要质量就配官方通道，不要把兜底做成主力。

**B. 配一个官方密钥（质量最好）**

> **额度先看准（2026-12 核对 DeepL 官方定价页 + 帮助中心）**
>
> - 网上大量教程仍在写「DeepL API Free 每月 50 万字符、免费绑卡即用」，**这是过期信息**。DeepL 官方帮助中心已标注：**API Free 计划已停止销售，API Pro 计划也已停止销售**。
> - 现行免费档叫 **Developer**：`One-time credit of 1 million characters`——**一次性 100 万字符，用完不重置**，之后必须升级 Growth（$26/月，年付，含 1200 万字符/年，超量 $27.50 / 100 万字符）。
> - 结论：**DeepL 不再适合做长期主力**，只适合先验证质量。真要做长期，选按月重置额度的 Google Cloud 或 Azure。

| 通道 | 免费额度 | 是否按月重置 | 接入门槛 | 本站支持 |
|---|---|---|---|---|
| DeepL Developer | 100 万字符 | 否，一次性 | 注册即可（官方页标注无需信用卡） | 已支持，填 `DEEPL_API_KEY` |
| Google Cloud Translation | 50 万字符/月 | 是 | 需 GCP 结算账户（绑卡验证） | 已支持，填 `GOOGLE_TRANSLATE_API_KEY` |
| Azure Translator F0 | 200 万字符/月 | 是 | 需 Azure 订阅（绑卡验证） | **暂未支持** |

填好 key 后 `TRANSLATE_PROVIDER` 保持 `auto`，代码会自动优先使用官方通道。

### 4. 可选：跨实例限流

默认限流存在 Worker 实例内存里，冷启动会重置，属于尽力而为。需要更严格时：

1. 创建 KV 命名空间：`npx wrangler kv namespace create TRANSLATE_KV`
2. 在 Pages 项目 Settings → Functions → KV namespace bindings 绑定变量名 `TRANSLATE_KV`
3. 代码会自动改用 KV 计数，无需改动

### 5. 配置后的验收

```bash
curl -s https://www.toolwild.com/api/translate | head -c 300        # configured 应为 true
curl -s -X POST https://www.toolwild.com/api/translate \
  -H 'content-type: application/json' \
  -d '{"text":"Hello","source":"auto","target":"zh"}'
```

响应中只应出现译文与 `provider`，**不应出现任何 key**。


---

## 附录：本地冒烟测试的素材

`npm run smoke` 会用 Chromium 真实上传文件。若 `/tmp/toolwild-fixtures` 不存在，可先生成：

```bash
python3 - <<'PY'
from PIL import Image, ImageDraw
from reportlab.pdfgen import canvas
from openpyxl import Workbook
import os
d='/tmp/toolwild-fixtures'; os.makedirs(d, exist_ok=True)
img=Image.new('RGB',(800,600),(37,99,235)); ImageDraw.Draw(img).rectangle([100,100,700,500], fill='white')
img.save(d+'/test.png'); img.save(d+'/test.jpg'); img.save(d+'/test.webp')
for name,pages in [('a.pdf',2),('b.pdf',3)]:
    c=canvas.Canvas(d+'/'+name)
    for i in range(pages): c.drawString(72,720,f'{name} page {i+1}'); c.showPage()
    c.save()
wb=Workbook(); ws=wb.active; ws.append(['name','qty']); ws.append(['a','b']); ws.append(['中文',20]); wb.save(d+'/test.xlsx')
PY
```
