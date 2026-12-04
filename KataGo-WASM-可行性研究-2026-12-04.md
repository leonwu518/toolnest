# KataGo 浏览器端 WASM 与 AI 对弈可行性研究

- 日期：2026-12-04
- 范围：第二阶段（AI 对弈、难度分级）技术选型前置研究
- 状态：**调研结论，未接入代码**；当前线上仍为本地双人
- 结论一句话：KataGo 浏览器端可行，但应作为「可选强引擎」按需加载；先用轻量本地 AI 覆盖入门，再上 KataGo，且许可证与 COOP/COEP 必须先落地。

---

## 1. 为什么不能直接上 KataGo

1. **体积**：官方网络从数 MB 到数十 MB，19 路强网络更大。首屏加载会显著拖慢工具站的核心体验。
2. **线程**：KataGo 的 WASM 构建依赖 pthreads，需要 `SharedArrayBuffer`，页面必须开启跨源隔离（COOP/COEP）。全站开启会影响第三方脚本、嵌入内容与统计；只能按路径开启。
3. **算力**：手机 CPU 上跑 19 路神经网络，即使低访问数也可能每手数百毫秒到数秒；必须限时、可取消、可降级，否则就是「浏览器卡死」。
4. **许可证**：引擎代码与网络权重是两套授权，权重还有个别例外。分发前必须逐项核对并附版权声明。
5. **规则一致性**：引擎的劫规则、贴目、死活判定需要与本项目的中国/日本规则口径对齐，否则会出现「引擎认为合法、棋盘判非法」。

因此不建议把「AI 对弈」做成默认路径，更不建议把模型塞进主 bundle。

---

## 2. 许可证核查

### 2.1 KataGo 引擎代码

- 仓库：`lightvector/KataGo`（C++ / Python）。
- 主许可证：MIT 式许可（保留版权与许可声明、允许商用与再分发、免责）。
- 例外：`cpp/external/` 下的第三方库（如 Eigen、CLBlast、nlohmann_json、onnx 等）与 `cpp/core/sha2.cpp` 各自保留原许可证，必须分别保留声明。
- 结论：**可商用、可修改、可分发编译产物**；义务是保留版权与许可文本，不提供担保。

### 2.2 神经网络权重（关键）

官方训练站 `katagotraining.org` 的说明：

| 网络 | 许可证 | 分发条件 |
| --- | --- | --- |
| `kata1` 主训练run 的官方网络（含 Human SL 等标注为 KataGo 的网络） | KataGo Neural Network License（MIT 式，版权 David J Wu / lightvector） | 允许使用、复制、修改、合并、发布、再许可、销售；**必须附版权声明与许可文本** |
| 早期 `g170` run 网络 | CC0（事实公有领域） | 无署名义务，但仍建议标注来源 |
| `zhizi` 系列（智子） | MIT（版权 hzyhhzy & zhizigo.com） | 附版权与许可 |
| 其他贡献者上传、未标注为 KataGo 的网络 | 条款不一定明确 | **不要打包**，除非单独取得授权 |

结论：**可以随站点分发官方 kata1 权重**，但必须：

1. 在仓库/产物中附 `LICENSE` 原文与版权行；
2. 在「第三方许可」页面列出 KataGo 引擎、网络、构建工具链；
3. 不暗示 KataGo 作者为本站背书；
4. 记录所用网络的**具体文件名、下载地址、校验和**，避免上游替换后口径漂移。

### 2.3 构建与运行时依赖

| 组件 | 许可 | 注意 |
| --- | --- | --- |
| Emscripten 运行时 | UIUC（MIT 式） | 保留声明 |
| Eigen（CPU 后端） | MPL2（部分 BSD） | 以源码/静态库形式分发时附 MPL2 文本 |
| ONNX Runtime（若走 WebGPU 方案） | MIT | 附声明 |
| TensorFlow.js（若走旧版转换方案） | Apache-2.0 | 附 NOTICE |
| GNU Go 等 GPL 引擎 | GPL | 与本站闭源静态站不兼容，**不采用** |

### 2.4 待办清单（上线前）

- [ ] 固定 KataGo commit/tag，并记录 WASM 构建的 SHA-256；
- [ ] 固定网络文件名与 SHA-256，本地托管，不走第三方 CDN；
- [ ] 新增 `/licenses/` 页面，逐项列出上述许可原文；
- [ ] 若使用 npm 包（如 `katago-web`），审计其传递依赖与许可证（第三方安全页曾提示依赖告警，需自行复核）；
- [ ] 法务复核：确认「KataGo」名称与标识的使用方式仅作事实性说明。

---

## 3. 浏览器端三条技术路线

### 路线 A：上游 C++ → Emscripten + Eigen CPU（推荐评估）

- 做法：把 KataGo 的搜索、规则、特征预处理编译为 WASM，Eigen 做 CPU 推理；通过 GTP 或自定义 C ABI 与 JS 通信。
- 优点：与上游行为一致，规则/劫/贴目口径可靠；不依赖 GPU。
- 缺点：需要 pthreads + `SharedArrayBuffer`；无跨源隔离时只能单线程，速度明显下降；WASM 堆内存有限，19 路大网络在低端设备风险高。
- 公开实现记录：有项目用 Emscripten 3.1.64 编译 KataGo v1.18.2（Eigen 后端），b6 网络约 6.1 MB、b10 约 13.4 MB（传输体积），200 visits 可达到业余高段水平（第三方博客自述，**本站未复现**）。

### 路线 B：TensorFlow.js 权重转换（旧路线）

- 代表：`y-ich/KataGo` 的 `browser` 分支（基于 KataGo 1.8，脚本把权重转成 TF.js 格式）。
- 优点：纯前端、无需 COOP/COEP 也能跑（WebGL 后端）。
- 缺点：上游版本旧、转换链脆弱、包体大、维护风险高；不适合作为 2026 年的新接入方案。

### 路线 C：`katago-web` 一类新包（观察）

- 2026 年 11 月发布的 npm 包，提供 TypeScript 核心 + ONNX Runtime WebGPU + WASM/JSPI 混合架构，支持中国/日本等规则预设与超级劫。
- 优点：接口现代、WebGPU 优先、省去自建 C ABI。
- 风险：发布极新、下载量低、依赖告警未知、WebGPU 在移动端覆盖不均；**必须锁版本 + 安全审计 + 回退路径**后才可考虑。

### 路线 D：服务端引擎（不推荐）

静态站架构下需要额外服务器/GPU，产生费用与隐私问题（棋局上传），也与「本地运行、不上传」的站点承诺冲突。除非未来做付费分析功能，否则不做。

---

## 4. 如何保证「AI 不卡死浏览器」

这是硬约束，建议写成验收项：

1. **只在 Web Worker 中运行**：主线程只负责绘制与输入；引擎初始化、思考、解析全部在 Worker。
2. **限时优先于限访问数**：移动端用 `maxTimeMs`（300–800ms）而不是固定 visits；桌面端可 400–800 visits。
3. **可取消**：每次思考带 token；悔棋、重开、切换棋盘立即 `terminate` 或丢弃结果，迟到的着法不得落盘。
4. **能力探测**：检测 `crossOriginIsolated`、`SharedArrayBuffer`、`WebAssembly`、`navigator.deviceMemory`、`hardwareConcurrency`；不满足时自动降级到启发式 AI，并明确提示「本设备使用轻量 AI」。
5. **首屏不加载**：模型仅在用户选择「强 AI」时懒加载，显示下载进度与体积，允许取消；缓存到 Cache Storage。
6. **超时兜底**：引擎 3–5 秒无结果 → 用启发式 AI 走一手，绝不出现「电脑思考中」永久卡住。
7. **二次校验**：引擎返回的着法先过本项目 `analyzeMove()`（气、自杀、劫、同形），非法则改走启发式；防止规则口径差异导致死循环。
8. **单实例与释放**：页面只保留一个引擎实例；离开页面/切换模式时释放 WASM 内存。
9. **真机回归**：低端 Android（4GB 内存）+ iOS Safari 各测 19 路 10 分钟，观察内存峰值与页面响应。

---

## 5. 难度设计建议

| 难度 | 引擎 | 棋盘 | 预算 | 目标 |
| --- | --- | --- | --- | --- |
| 入门 | 启发式（气/提子/连接/占地评分） | 9 路 | 即时 | 会提子、会占地，允许犯错 |
| 进阶 | KataGo WASM（可选下载） | 9/13 路 | 100–200 visits 或 400ms | 稳定业余级 |
| 高手 | KataGo WASM | 19 路 | 400–800 visits 或 1200ms，仅桌面 | 明显强于休闲玩家 |

- 规则映射：中国规则 → `rules=chinese, komi=7.5`；日本规则 → `rules=japanese, komi=6.5`。必须把完整着法历史传给引擎，不能只传当前棋盘，否则劫/同形判断会失真。
- 入门阶段不建议直接用 KataGo 让子模拟「弱」：神经网络降 visits 后棋风仍可能很怪；启发式 AI 更适合教学。
- 难度选择要与「加载体积/等待时间」一起展示，避免用户以为页面坏了。

---

## 6. 接入顺序与工作量预估

| 阶段 | 内容 | 预估 |
| --- | --- | --- |
| M1 | 本地启发式 AI（9 路）+ 难度选择 + 单测 | 2–3 天 |
| M2 | KataGo WASM 实验分支（不进主站）+ 体积/耗时/内存实测 | 3–5 天 |
| M3 | 可选强引擎：懒加载、Worker、超时降级、许可证页 | 3–5 天 |
| M4 | 新手入门与死活题内容（静态题面 + 本地判定） | 5–7 天 |

M1 可以先上线，兑现「有 AI 可下」；M2 的实测数据再决定是否值得为 13/19 路付出模型体积与 COOP/COEP 的代价。

---

## 7. 风险清单

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 全站开启 COOP/COEP | 第三方脚本/嵌入失效 | 只在 `/games/go/` 路径下发响应头 |
| iOS 内存限制 | 页面被系统回收 | 限制网络规格（b6 起）、单实例、及时释放 |
| 模型体积大 | 首屏慢、流量成本 | 懒加载 + 缓存 + 明确体积提示 |
| 权重许可遗漏 | 合规风险 | `/licenses/` + 固定校验和 + 法务复核 |
| 引擎规则口径不一致 | 非法着法/死循环 | 本地规则二次校验 + 超时兜底 |
| 新 npm 包不稳定 | 线上故障 | 锁版本、自建构建、保留启发式回退 |

---

## 8. 资料来源

1. KataGo 仓库与 LICENSE：https://github.com/lightvector/KataGo
2. KataGo 网络许可（kata1 / g170 / zhizi 例外）：https://katagotraining.org/network_license/
3. KataGo 浏览器分支（TensorFlow.js 路线）：https://github.com/y-ich/KataGo/blob/browser/README.md
4. `katago-web` npm 包说明（WASM/JSPI/WebGPU）：https://www.npmjs.com/package/katago-web
5. Emscripten + COOP/COEP 实践记录（EasyPlay 开发文档）：https://github.com/chorusfruit-233/easyplay/blob/main/docs/DEVELOPMENT.md
6. 第三方浏览器实测记录（b6/b10 体积、200 visits）：https://www.libhunt.com/posts/1562220-we-run-katago-in-the-browser-after-shipping-it-broken

> 说明：第 6 条为第三方自述，未在本站环境复现；接入前需自行测量目标机型的加载时间、每手耗时与内存峰值。
