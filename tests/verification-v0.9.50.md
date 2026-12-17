# v0.9.50 验证记录

日期：2026-12-08（Asia/Shanghai）

目标端：桌面端（用户明确要求只处理桌面交互）。手机 / Pad 未实机验证；`extension-mi-phone/` 未改动。

## 本次变更

- 首页 AI 入口默认折叠为「问一问」胶囊，点击后展开完整输入卡；收起时反向过渡。
- 输入卡改为渐变描边 + 柔和光晕，增加聚焦光效。
- 输入区底部增加记忆合集范围：可多选、逐个取消、完成收起、清除选择；关闭选择区域回到「全部记忆」并通过状态行提示。
- 多选范围以合集并集参与检索与统计，`MemoryChat.prepare` 同时保留旧的单合集字符串参数。

## 自动检查

- `node --check extension/library-chat.js`、`memory-chat.js`、`chat-services.js`、`tests/library-fixture.js`：通过。
- `node --test tests/memory-chat.test.cjs`：8/8 通过（新增多选并集用例）。
- `node --test tests/content.test.cjs`：4/4 通过（内容脚本版本与 manifest 一致）。
- `node --test tests/chat-services.test.cjs`：3/3 通过。
- `tests/library-fixture.html`（headless Edge，`--virtual-time-budget=25000`）：65/65 通过。
- `tests/library-fixture.html?chat-test=1`：11/11 通过，覆盖折叠入口、展开聚焦、多选、完成保留、关闭恢复全部记忆、Esc 收起面板、清除选择、发送后打开会话、再次收起。

## 视觉检查

headless Edge 截图，1440×900 与 1024×768：

- `_design-previews/promptbar-collapsed.png`
- `_design-previews/promptbar-final-compose.png`
- `_design-previews/promptbar-final-scope.png`
- `_design-previews/promptbar-final-scoped.png`

headless 对过渡中间帧的捕获不稳定，涉及面板高度的截图使用 `--force-prefers-reduced-motion` 复核最终布局；交互逻辑由 fixture 用例覆盖。

## 打包

- `dist/pc/memory-clip-extension-v0.9.50.zip`
- ZIP 根目录含 `manifest.json`，版本 0.9.50，共 62 个文件；`library-chat.js` 与源码哈希一致。

## 未验证 / 已知问题

- 未在小米浏览器手机或 Pad 实机验证；本次仅桌面端改动，不宣称实机验收通过。
- 全量 `node --test` 仍有 `tests/phone-edition.test.cjs` 的既有版本断言失败：测试期望手机版版本 `0.9.46`，而 `extension-mi-phone/manifest.json` 当前为 `0.9.49`。该文件本次未修改，失败与本次桌面端改动无关。
