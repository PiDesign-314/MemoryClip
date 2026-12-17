# 0.9.11 截图内容记忆与「记住此页」快捷键

## 目标与结果

- 新增「截图内容记忆」快捷键：截取当前可见区域，压缩后存入「截图记忆」合集，走 AI 视觉识别。
- 新增「记住此页」快捷键：提取当前页可见正文与元信息，存入「网页速记」合集，走 AI 文本摘要。
- AI 统一返回「标题 + 3–5 条要点 + 标签 + 合集」，记忆保留来源 URL 与时间戳；字段缺失时留空，识别失败时保留原图/原文并提示。
- 设置页补充快捷键说明（当前绑定、Windows/macOS 差异、冲突说明、修改入口）与 AI 视觉提示。
- 版本 0.9.11；Node 86/86、DOM 183 项通过。

## 环境与备份

- 起始版本 0.9.10；MV3；`permissions` 为 `storage`、`tabs`、`activeTab`；`host_permissions` 为 `<all_urls>`；`commands` 已有 `remember-page`。
- 本实现未使用 `scripting.executeScript`：截图用 `tabs.captureVisibleTab`，页面正文由已声明的 content script 通过消息返回，因此没有新增 `scripting` 权限（避免不必要的敏感权限）。如目标端要求，可在后续单独评审。
- 备份目录：`E:\05Pi_Design\Projects\Xiaomi\_backups\0.9.10-pre-shortcuts-20261129-2146`，包含 `extension`、`tests`、`tools`、`dist`、README 与 AGENTS，共 52 个扩展文件、38 个 dist 文件。

## 实现

1. **快捷键声明**：`capture-memory` 默认 `Alt+Shift+C`，`remember-page` 改为 `Alt+Shift+M`；mac 同为 Alt（显示为 Option）。
2. **截图**：`background.js` 调 `tabs.captureVisibleTab` 取可见区域 PNG，交给 content script 的 `COMPRESS_CAPTURE` 压到 1600×1200 JPEG（≤500 KB 字符），失败时保留原始 PNG（≤4 MB），再以 `type:'region'` 入库；确保存在「截图记忆」合集并写入。
3. **页面**：`remember-page` 复用 `EXTRACT_PAGE` 提取正文/标题/URL/描述，确保存在「网页速记」合集后入库。
4. **AI**：`ai.js` 提示词新增 `title`、`points`（3–5 条）；截图带 `image_url`，页面只发送文本；解析允许字段缺失，`summary` 缺失时由要点拼接，标题缺失时保留原标题，标签/合集缺失为空数组；`enrichMemory` 更新标题、要点、摘要、标签与匹配的合集。
5. **降级**：本地先保存，再调用 AI；AI 失败写 `aiStatus:'error'` 并弹「已保存到本地，AI 整理未完成」；AI 未启用弹「AI 未启用，未自动整理」；原图/原文不丢。
6. **设置页**：新增「快捷键」分类，读取 `commands.getAll()` 显示当前绑定，并标注 `Alt/Option` 差异、冲突说明与 `chrome://extensions/shortcuts`/`edge://extensions/shortcuts` 入口；AI 区域补充视觉模型提示。
7. **详情与备份**：详情页把 `points` 渲染为列表；`backup.js` 保留并清理 `points`，导出/导入不丢要点。

## 快捷键组合说明

没有采用建议的 `Ctrl+Shift+S` / `Ctrl+Shift+M`：

- `Ctrl+Shift+S` 在 Edge 是截图（Web Capture），在 Chrome 是另存为/侧栏搜索等默认行为（[Edge WebCaptureEnabled](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/webcaptureenabled)、[Chrome 快捷键](https://support.google.com/chrome/answer/157179)）。
- `Ctrl+Shift+M` 在 Chrome 是切换用户/访客（[Chrome 快捷键](https://support.google.com/chrome/answer/157179)）。

因此默认使用 `Alt+Shift+C` / `Alt+Shift+M`，避免与浏览器保留组合冲突；用户仍可在扩展管理页重绑。设置页已写明这一决定和跨平台差异。

## 验证

- **Node 86/86 通过**：`background.test.cjs` 40（含截图/记住此页命令、AI 结构化输出、图片请求、字段缺失、只返回标题的部分结果、失败降级）、`backup.test.cjs` 7（含 points 迁移）、其余 39。
- **设置 fixture 37/37**：7 个分类、快捷键面板默认行、AI 视觉提示、外观与原有设置用例。
- **列表 fixture 46/46**；**详情 24/14/1**（新增要点列表渲染）；**popup 12/12**、**xhs 20**、**favorite 18**、**feedback 3**、**audio 2**。
- **375px**：设置列表/AI/外观/快捷键均 `375/375`；列表/合集文件夹均 `375/375`。
- **静态检查**：版本 0.9.11；MV3；无内联脚本/事件/`eval`；HTML 引用全部存在；ZIP 根目录含 `manifest.json`。
- 截图：`updated-0911-settings-shortcuts.png`。

## 已知限制

- 小米浏览器手机/Pad 实机未验证；目标端仍为 `unknown`。快捷键在目标浏览器可能被系统/浏览器占用，设置页会显示「未设置」，可重绑。
- AI 视觉路径只通过 mock 验证，未连真实视觉模型；部分模型不支持 `image_url`，此时会走降级保存与提示。
- 截图只覆盖当前可见区域，不是整页；压缩上限 1600×1200/500 KB 字符，极端大图可能提示「截图过大」而不入库。
- 默认合集「截图记忆」「网页速记」会在首次使用快捷键时自动创建；用户可改名/整理。
- AI 可能用识别标题替换原网页标题；来源 URL、时间戳、正文/原图始终保留。
- `scripting` 权限未加入，因为本实现不需要；若后续改为动态注入才应评审添加。

## 回滚

本次各步均通过，未执行回滚。如需回退：

```powershell
$b='E:\05Pi_Design\Projects\Xiaomi\_backups\0.9.10-pre-shortcuts-20261129-2146'; $p='E:\05Pi_Design\Projects\Xiaomi\Extension_AIMenmory\Xiaomi'; Copy-Item "$b\extension\*" "$p\extension" -Recurse -Force; Copy-Item "$b\tests\*" "$p\tests" -Recurse -Force; Copy-Item "$b\tools\*" "$p\tools" -Recurse -Force; Copy-Item "$b\dist\*" "$p\dist" -Force; Copy-Item "$b\README.md" $p -Force
```

回退后 `extension/manifest.json` 与备份 `dist` 均为 0.9.10；可用 `python -c "import json,pathlib;print(json.loads(pathlib.Path(r'E:\05Pi_Design\Projects\Xiaomi\Extension_AIMenmory\Xiaomi\extension\manifest.json').read_text('utf-8'))['version'])"` 复核。

## 产物

源码：`../extension`。安装包：`../dist/memory-space-extension-v0.9.11.zip`（154,425 字节，约 151 KB；ZIP 根目录含 `manifest.json`）。
