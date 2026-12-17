# 0.6.7 保存提示移除全部图标

## 变更

0.6.6 把「查看 ↗」文字换成了箭头图标。0.6.7 按反馈进一步移除该图标：提示内不再有文字、箭头或任何附加图形，只保留“叮！灵感已入袋”文案、勾选标记和原有动效。

可点击能力不变：整条提示仍是 `role=button`、`tabindex=0`，`aria-label` 为“叮！灵感已入袋，打开这条记忆”，点击、回车、空格均可打开该记忆；鼠标悬停有背景与阴影反馈，焦点有描边。错误/取消提示仍不可点击。

## 改动

- `extension/content.js`：删除 `.mi-memory-open` 提示元素的创建与插入。
- `extension/feedback.css`：删除 `.mi-memory-open` 样式。
- `tests/feedback-fixture.js`：断言改为“提示内不存在 `.mi-memory-open`，也不含‘查看’文字”，同时保留点击与键盘打开记忆的断言。

## 验证

- 精确检索：`extension/` 下不存在 `mi-memory-open` 元素（仅剩 `mi-memory-openable` 交互类）。
- 提示 fixture 3/3：点击成功提示打开记忆、键盘打开重复收藏、错误提示不可点击，且提示内无提示文字/图标。
- Node 70/70；其余 Edge fixture（链接嵌入 6、设置 30、列表 12、详情 20/13/1、导出 6/5、弹窗 12、小红书 20、收藏 18、音频 2）保持通过。

## 产物

源码：`../extension`。安装包：`../dist/memory-space-extension-v0.6.7.zip`。
