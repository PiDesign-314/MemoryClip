# v0.9.53 验证记录

日期：2026-12-11（Asia/Shanghai）

目标端：桌面端 + 小米手机版 `extension-mi-phone/`。手机端仅做静态与本地 fixture 检查，**未在小米浏览器手机 / Pad 实机验证**。

## 本次变更

- 首页不再使用「YOUR MEMORY, YOUR WAY / 这页不错，先夹着。」营销标题；首屏只保留「记忆夹」标题和一句动态问候，AI 建议卡片成为首屏主体。
- 新增 AI 建议卡片：`recent`（刚夹的）、`digest`（串起来）、`guess`（猜你想问）、`resurface`（再看一眼）四种角度。
  - 默认先显示本地规则生成的结果，不依赖模型。
  - 启用模型后由后台 `SUGGEST_MEMORY_QUESTIONS` 生成，最多 4 张；校验记忆 ID、标题、问题、去重，至少 2 张才替换本地结果。
  - 结果按记忆内容签名缓存 6 小时；模型或内容变化会失效。「换一组」强制重新挑选。
- 卡片点击后直接打开「问一问」，自动填入问题并发送，同时把卡片引用的记忆固定到本轮对话（最多 5 条）。
- 桌面端卡片使用 React Bits Bounce Cards 风格的弹簧扇形：回弹入场、悬停时当前卡片摆正抬高、其余卡片让位。窄于 680px 改为横向滑动卡片；手机版使用同一套横向卡片。
- 新增文件：`memory-suggest.js`、`suggestion-fan.js`、`library-suggestions.js`、`library-suggestions.css`（两端各一份）。
- 版本：桌面 `0.9.53`，手机 `0.9.50`。

## 自动检查

- `node --test tests/background.test.cjs tests/backup.test.cjs tests/chat-services.test.cjs tests/content.test.cjs tests/sound.test.cjs tests/detail-model.test.cjs tests/favorite-sites.test.cjs tests/site-favorites.test.cjs tests/covers.test.cjs tests/memory-chat.test.cjs tests/folder.test.cjs tests/memory-suggest.test.cjs`：**122/122** 通过。
  - 新增 `memory-suggest.test.cjs` 5 项：本地四类卡片、刷新偏移、单条记忆、AI 结果校验、签名失效。
  - `background.test.cjs` 新增「AI home questions are validated, cached and limited to the library page」：**53/53**。
- `node --test tests/phone-edition.test.cjs`：**14/14**（清单、资源、静态安全、版本 0.9.50）。
- 桌面 + 手机 Node 测试合并运行：**136/136**。
- `tests/library-fixture.html`：**75 PASS / 0 FAIL**（无头 Edge，隔离 profile）。
- `tests/library-fixture.html?ask-preview=1`：点击首页卡片后 `memory-chat[data-view="open"]`，问题气泡与卡片 `data-question` 一致：**PASS**。
- `tests/check-assets.cjs`：两端所有 HTML 的 `src/href` 本地资源存在，无重复 `id`。
- `python tools/package.py --target all`：
  - `dist/pc/memory-clip-extension-v0.9.53.zip`（205760 bytes）
  - `dist/phone/memory-clip-mi-phone-v0.9.50.zip`（219282 bytes）
  - ZIP 根目录均含 `manifest.json`，新增 4 个文件均已打包。

## 视觉检查

无头 Edge，静态 / `prefers-reduced-motion`（无头 rAF 不推进，动画本身未在无头环境观察）：

- `_design-previews/ai-cards-final-desktop.png`（1440 × 1000）
- `_design-previews/ai-cards-1024.png`（1024 × 900）
- `_design-previews/ai-cards-final-phone.png`（390px iframe）
- `_design-previews/ask-flow-2.png`（点击卡片后的「问一问」）

## 未验证 / 已知限制

- **未在小米浏览器手机 / Pad 实机运行**；手机版仅通过静态检查、Node 测试和 390px iframe 预览，不能据此宣称实机验收通过。
- 未连接真实模型端点生成卡片；后台流程用 mock `aiCompletion` 验证。提示词在真实模型上的措辞质量、中文长度和 JSON 稳定性仍需实机/真实账号验证。
- 无头 Edge 的 `requestAnimationFrame` 不随截图推进，弹簧入场和悬停让位只做了代码审查与静态布局核对；需在真实桌面浏览器中确认动效手感。
- AI 卡片的 6 小时缓存未做多标签页并发、存储配额不足的实机测试；缓存写入失败时页面仍保留本次 AI 结果。
- 桌面端通过 fixture 验证，未在本机以未打包扩展方式加载；Edge 用户配置与扩展权限未重新导入验证。
