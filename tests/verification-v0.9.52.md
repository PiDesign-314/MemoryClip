# v0.9.52 验证记录

日期：2026-12-08（Asia/Shanghai）

目标端：桌面端。手机 / Pad 未实机验证；`extension-mi-phone/` 未改动。

## 本次变更

- 问一问展开 / 收回增加中心向两侧的裁切动画；`--bar-collapse 420ms`、`--spread-motion 420ms`、`--bar-fade 320ms`。
- 合集外观固定为文件夹，移除设置页列表 / 文件夹切换；`normalizeLibrarySettings` 统一返回 folder，记忆夹初始状态与 `isFolderMode()` 均为文件夹。
- 文件夹支持拖拽排序，顺序通过 `REORDER_COLLECTIONS` 持久化；未分类固定首位、不参与拖拽。
- 新建合集增加 AI / 本地合集建议：
  - 打开对话框先显示本地建议；启用模型后请求 `SUGGEST_COLLECTIONS`，最多返回 3 组建议并校验名称、记忆 ID。
  - 支持「填入名称」「使用建议」；使用建议通过 `CREATE_COLLECTION_WITH_MEMORIES` 原子创建合集并把推荐记忆加入合集。

## 自动检查

- `node --check`：`library.js`、`background.js`、`folder-float.js`、`library-chat.js`、`tests/library-fixture.js`：通过。
- `tests/library-fixture.html`：**74/74** 通过（含文件夹拖拽排序、未分类固定首位、本地/AI 合集建议）。
- `tests/library-fixture.html?chat-test=1`：**18/18** 通过（含中心裁切相关结构、上拉浮层、外部点击收束）。
- `tests/settings-fixture.html`：**42/42** 通过（外观仅文件夹、无显示方式切换）。
- `node --test background.test.cjs`：**52/52**，新增合集原子创建、排序校验、AI 建议 ID 过滤。
- `memory-chat.test.cjs` **8/8**、`content.test.cjs` **4/4**、`chat-services.test.cjs` **3/3**。
- 合计单元测试 **67/67**。

## 视觉检查

headless Edge，1440×900：

- `_design-previews/iter3-collapsed.png`
- `_design-previews/iter3-compose.png`
- `_design-previews/iter3-scope.png`
- `_design-previews/iter3-scoped.png`
- `_design-previews/settings-appearance-folder4.png`
- `_design-previews/suggestions-dialog-final2.png`

## 打包

- `dist/pc/memory-clip-extension-v0.9.52.zip`
- ZIP 根目录含 `manifest.json`，版本 0.9.52。

## 未验证 / 已知问题

- 未在小米浏览器手机或 Pad 实机验证；拖拽排序、AI 建议和中心裁切动画只在桌面 headless Edge 下验证。
- 全量 `node --test` 仍有既有失败：`tests/phone-edition.test.cjs` 期望手机版 `0.9.46`，而 `extension-mi-phone/manifest.json` 当前为 `0.9.49`。本次未修改手机版。
- AI 建议依赖 `aiSettings.enabled` 且配置完整；未启用或请求失败时明确回退本地建议。
