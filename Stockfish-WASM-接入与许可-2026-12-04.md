# Stockfish WASM 接入与许可证研究

日期：2026-12-04
适用对象：ToolWild 国际象棋页面第二阶段（AI 对弈 / 难度分级 / 推荐走法）
结论先行：**可以接，但必须随引擎一起分发 GPLv3 全文、对应源码指针和作者署名；本次交付没有打包任何引擎或网络文件。**

---

## 一、事实核对

以下内容在 2026-12-04 逐条查证，均取自上游仓库原文，不依赖记忆。

### 1. Stockfish 引擎本体：GPLv3

官方 README（official-stockfish/Stockfish）：

> "Stockfish is free and distributed under the **GNU General Public License version 3** (GPL v3). … The only real limitation is that whenever you distribute Stockfish in some way, you MUST always include the license and the full source code (or a pointer to where the source code can be found) to generate the exact binary you are distributing. If you make any changes to the source code, these changes must also be made available under GPL v3."

要点：
- 允许商用、允许放在自家网站上提供下载（GPLv3 不禁止收费，也不禁止闭源站点**使用**它）。
- 义务是「许可证 + 完整源码，或指向能生成同一二进制的源码位置」。
- 改动过源码，改动部分也必须 GPLv3。

### 2. 神经网络文件：CC0

官方 networks 仓库（official-stockfish/networks）README 原文：

> "All networks in this repository were uploaded by the authors under the **CC0** license."

这条很关键，也很容易被误传成「网络文件也是 GPL」。**官方仓库里的 `.nnue` 是 CC0**，不需要跟着 GPL 走。但要注意两点：
- CC0 只覆盖仓库里那些由作者以 CC0 上传的文件；第三方重新打包的网络（例如某些「lite net」）许可要逐个确认，不能默认 CC0。
- 训练数据来自 Leela Chess Zero，采用 ODbL；ODbL 只约束数据库本身，不传染训练产物，这一点在 Stockfish README 里也写明了。

### 3. 浏览器构建：stockfish.js（nmrugg）

- 引擎代码：GPLv3（随附 `Copying.txt`）。
- 非引擎的胶水代码（加载器、Node 包装）：MIT。
- npm 包 `stockfish` 整体按 **GPL-3.0** 发布，因为包含引擎。
- 当前对应 Stockfish 19，发布号 `v19.0.1`。

构建规格（官方 README 表格）：

| 构建 | 体积（js + wasm） | 多线程 | 需要跨源隔离 |
| --- | --- | --- | --- |
| full | ≈94 MB | 是 | 是 |
| full single | ≈94 MB | 否 | 否 |
| lite | ≈1.6 MB | 是 | 是 |
| **lite single** | **≈1.7 MB** | 否 | **否** |
| asm.js | ≈3 MB | 否 | 否 |

`.js` 需要与配套 `.wasm` 同目录，MIME 分别为 `text/javascript` 与 `application/wasm`。

### 4. 与本站相关的结论

| 问题 | 答案 |
| --- | --- |
| 能不能把 Stockfish 打包进 ToolWild？ | 能，GPLv3 明确允许「从你的网站提供下载」。 |
| 需不需要开源 ToolWild 全站？ | 不需要。把引擎作为**独立文件**加载、只通过 UCI 文本通信（Worker + postMessage），属于聚合而非衍生；Chess.com、Lichess 及多家独立站点都是这个做法。这条是工程惯例，正式商用前建议让法务过一眼。 |
| 网络文件能不能一起放？ | 官方 networks 仓库的是 CC0，可以；来源不明的网络不要放。 |
| 会不会拖慢全站？ | 只要默认不加载、只在用户选「人机」时懒加载，就不影响首屏。lite single 约 1.7 MB。 |

---

## 二、GPLv3 分发义务清单

上线 AI 之前，以下五项缺一不可（对应 GPLv3 §4–§6）：

1. **许可证全文**：`/games/chess/stockfish/COPYING.txt`，内容是 GPLv3 原文，随页面可访问。
2. **对应源码指针**：写明构建版本与确切来源，例如「stockfish.js v19.0.1，`https://github.com/nmrugg/stockfish.js/tree/v19.0.1`，上游引擎 `official-stockfish/Stockfish` 对应提交」。若我们在本地重新编译过，必须提供同样的构建脚本与参数，否则源码对不上二进制。
3. **作者署名**：保留 `AUTHORS`，页面上写清 "Stockfish © T. Romstad, M. Costalba, J. Joona Kiiski, G. Linscott and contributors"。
4. **不改动**：直接使用官方预编译文件（byte-identical），就不触发「修改也须 GPL」的义务，也省掉重新验证棋力的成本。
5. **书面要约**：为稳妥起见附一句「三年内可来信索取对应源码」，与多数商业站点做法一致。

建议放一个独立页面 `/licenses/`（或 `/games/chess/stockfish/`），并在国际象棋页脚加入一行小字链接。**没有这页之前不要上线引擎**——这是硬门槛，不是优化项。

---

## 三、建议架构

```
主线程（棋盘 UI）
   │  postMessage：newGame / go / stop / hint
   ▼
Web Worker（stockfish-19-lite-single.js + .wasm，同源静态文件）
   │  UCI 文本：uci → uciok / position fen … / go movetime N / bestmove e2e4
   ▼
结果回到主线程 → 走子，UI 从不被阻塞
```

关键点：

- **用 `lite single`**：1.7 MB，不需要 `SharedArrayBuffer`，因而不需要全站加 `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy`。给整个域名开 COEP 会连带影响第三方图片、字体与嵌入内容，代价远大于收益。
- **懒加载**：用户切到「人机」才 `new Worker(...)`，并显示下载进度；文件按版本号命名并设 `immutable` 缓存，第二次进页面不再下载。
- **请求串行化**：一个 Worker 同一时刻只跑一次 `go`。悔棋、重开、切换难度时先 `stop`，再用自增 `requestId` 丢弃过期结果，避免「上一步的 bestmove 落到新局面上」。
- **看门狗**：`movetime + 2500ms` 还没收到 `bestmove`，就 `terminate()` 重建 Worker，并退回「随机合法着法」。这是「AI 不能把浏览器卡死」的兜底。
- **移动端降级**：`navigator.deviceMemory <= 2` 时把思考时间压到 400ms 以内；低端机也不至于把电量烧光。
- **推荐走法**：复用同一个搜索请求，读 `info … pv e2e4 …` 的第一手与 `score cp`，用「提示」按钮触发，不自动落子。提示与对局走子共用队列，不并发。
- **不做的事**：不在主线程 `import` 引擎、不做 94 MB 的 full 构建、不在页面加载时预热引擎。

---

## 四、难度映射（建议值，接入时用 `uci` 实测校准）

Stockfish 提供两组限强手段：`Skill Level`（0–20，弱化棋力并加入随机性）与 `UCI_LimitStrength` + `UCI_Elo`（按等级分限强，下限约 1320）。

| 难度 | 设置 | 思考时间 | 预期体验 |
| --- | --- | --- | --- |
| Easy | `Skill Level 0`，`go movetime 300` | ≤0.3 s | 会漏子、会走重复着法，适合刚学规则的人 |
| Medium | `Skill Level 8`，`go movetime 800` | ≤0.8 s | 战术基本不丢，长线计划弱 |
| Hard | `Skill Level 20`，`go depth 16`（或 `movetime 2000`） | ≤2 s | 完整棋力，手机端封顶 1.2 s |

补充建议：
- Easy 加一个 20–30 手的开局小库（自写，纯数据），避免每盘前几手完全一样。
- 每档都保留「悔棋后重算」，但不要让引擎自动代走对方的子。

---

## 五、明确不打包的内容

- ❌ 未核实许可的第三方 `.nnue` 网络文件（尤其论坛、网盘流传的「加强版」网络）。
- ❌ 94 MB 的 full 构建（移动端流量与内存都不可接受）。
- ❌ 任何来源不明的 WASM 引擎分支。
- ❌ 把引擎源码内联进站点 bundle（会改变「独立程序」的边界，也让 GPL 义务变得更复杂）。

---

## 六、上线前验收清单

- [ ] `COPYING.txt` 可访问，内容为 GPLv3 全文
- [ ] 页面有署名、版本号、对应源码链接、书面要约
- [ ] 引擎文件与官方发布 byte-identical（记录 sha256）
- [ ] `.wasm` 返回 `application/wasm`，`.js` 返回 `text/javascript`
- [ ] 首次进入 AI 模式显示下载进度；失败有可读提示并退回双人模式
- [ ] 断网 / 403 / 超时都能落到随机合法着法，不出现白屏或死锁
- [ ] 悔棋、重开、认输、切难度时不再收到过期 `bestmove`
- [ ] 低端机（`deviceMemory ≤ 2`）思考时间受限，页面滚动不掉帧
- [ ] 三档难度各跑 10 盘，确认 Easy 确实会犯错、Hard 不会送子
- [ ] 断点续传 / 强刷后缓存命中，二次加载不重复下载

---

## 七、参考来源

- Stockfish 仓库与许可：https://github.com/official-stockfish/Stockfish
- Stockfish 官方网络（CC0）：https://github.com/official-stockfish/networks
- 浏览器构建（stockfish.js，v19.0.1）：https://github.com/nmrugg/stockfish.js
- GPLv3 全文：https://www.gnu.org/licenses/gpl-3.0.txt
- 跨源隔离说明（仅多线程构建需要）：https://web.dev/articles/cross-origin-isolation-guide

---

## 八、目前的代码状态

第一阶段的 `src/scripts/games/chess/` 只有规则、流程、记谱与 UI 四层，**没有任何引擎相关代码、没有 Worker、没有 `.wasm` 文件**，`package.json` 也没有引入 `stockfish` 依赖。第二阶段接入时新增 `worker.js` 与静态引擎目录即可，不需要改动规则层。

唯一需要提前决定的是：接入后，首页的 SEO 描述里那句 "practice against computer AI" 才算成立。在此之前建议先换成不含 AI 的表述（见交付报告第七节）。
