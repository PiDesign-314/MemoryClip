# v0.9.51 验证记录

日期：2026-12-08（Asia/Shanghai）

目标端：桌面端。手机 / Pad 未实机验证；`extension-mi-phone/` 未改动。

## 本次变更

- 删除输入区常驻范围说明、胶囊标签与状态行，只保留 38×38px「添加记忆夹」图标按钮；按钮与发送按钮垂直居中，选中时显示蓝色状态点，输入框占位符显示已选数量。
- 记忆夹选择器改为向上展开的绝对定位浮层，不再参与输入卡布局；宽度最大 300px、最大高度 290px，选项区内部滚动，并按上方/下方可视空间自动翻转。
- 增加对话框外点击收束：点击 `#memory-chat` 外部时 Prompt Bar 回到折叠态；点击记忆夹浮层内部不触发收束；点击对话框内、浮层外只收起浮层。模型菜单与模型设置对话框不参与该判定。
- 「问一问」折叠入口改用记忆夹配色 token 与回形针 LOGO：`--ask-primary #0071e3`、`--ask-primary-strong #005fbd`、`--ask-bg #fff`、`--ask-border #d7e3f5`、`--ask-hover #f2f8ff`、`--ask-selected #e8f2ff`。

## 自动检查

- `node --check extension/library-chat.js`、`tests/library-fixture.js`：通过。
- `tests/library-fixture.html?chat-test=1`：18/18 通过，覆盖折叠入口、LOGO/主色 token、按钮对齐与热区、上拉展开不位移、浮层内点击不收起、对话框内其他区域只关闭浮层、模型菜单点击不收起、外部点击收束、多选、Esc、发送与再次收起。
- `tests/library-fixture.html`：65/65 通过。
- `node --test tests/memory-chat.test.cjs`：8/8 通过。
- `node --test tests/chat-services.test.cjs`：3/3 通过。
- `node --test tests/content.test.cjs`：4/4 通过（内容脚本版本与 manifest 一致）。

## 视觉检查

headless Edge，1440×900；涉及浮层定位的截图使用 `--force-prefers-reduced-motion` 固定动画终态：

- `_design-previews/iter2-collapsed.png`
- `_design-previews/iter2-compose.png`
- `_design-previews/iter2-scope.png`
- `_design-previews/iter2-scoped.png`
- `_design-previews/iter2-selected.png`

## 打包

- `dist/pc/memory-clip-extension-v0.9.51.zip`
- ZIP 根目录含 `manifest.json`，版本 0.9.51；包含 `library-chat.js`、`library-chat.css`、`library.html` 及 `icons/icon48.png`。

## 未验证 / 已知问题

- 未在小米浏览器手机或 Pad 实机验证；本次只处理桌面端。
- 全量 `node --test` 仍有一个既有失败：`tests/phone-edition.test.cjs` 期望手机版 `0.9.46`，而 `extension-mi-phone/manifest.json` 当前为 `0.9.49`。本次未修改手机版。
