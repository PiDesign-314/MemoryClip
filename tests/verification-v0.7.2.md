# 0.7.2 移除粘贴链接书签嵌入

## 变更

按反馈删除不在需求范围内的“粘贴链接生成书签卡片”功能（0.6.6 引入）：

- 移除记忆空间列表上方的链接输入框、“生成预览”按钮与预览插槽。
- 删除 `extension/link-embed.js` 及其全部样式（`.link-composer`、`.link-preview-slot`、`.link-embed*`）。
- 移除后台 `SAVE_LINK_MEMORY` 消息与对应测试。
- 打包清单、fixture 生成脚本、测试与文档同步移除；`cover-image.js` 的 `pageMeta` 保留，仍供列表封面补全使用。

保留：详情页链接预览/内嵌、列表书签占位与可见卡片封面自动补全、“自动收藏”设置、保存提示交互。

## 验证

- `extension/library.html` 与 `extension/library.css` 中 `link-embed` / `link-composer` / `link-preview` 引用为 0。
- 列表 fixture 16/16、设置 31/31、详情 21/13/1、提示 3/3、小红书 20、收藏 18、弹窗 12、导出 6/5、音频 2 全部通过；Node 69/69（移除 1 项链接保存测试）。
- ZIP 不再包含 `link-embed.js`。

## 产物

源码：`../extension`。安装包：`../dist/memory-space-extension-v0.7.2.zip`。
