# 0.7.0 记忆卡片链接预览更新

## 问题

记忆空间列表里，没有封面的页面记忆只显示灰底“链接预览”占位，既没有信息量，也和 Notion 书签卡片差距很大。

## 变更

- 无封面时不再显示“链接预览”文字和灰色图片图标，改为书签式占位：站点首字 + 域名（渐变浅底），区域记忆仍显示“暂无截图”。
- 列表对**滚动到可见区域**且没有封面的页面记忆，自动读取一次原网页 `og:image`：下载、限制大小、canvas 压缩为 ≤240KB JPEG，经 `UPDATE_MEMORY` 写回（`previewOrigin=cover`），卡片立即显示封面并持久化。
- 限额与隔离：每次页面加载最多处理 12 张、并发 2；失败只保留占位并记录在本次会话，不反复重试；请求与压缩均在卡片内部完成，列表先渲染、不阻塞。
- 封面写回触发的 `storage.onChanged` 重渲染做 120ms 防抖，避免多张卡片依次刷新造成闪烁。
- 设置页“收藏与记忆”新增“自动补全列表封面”（默认开），可关闭；关闭后列表不再联网补图。

## 改动

- `extension/memory-card.js`、`extension/memory-card.css`：书签式占位、`data-memory-id`。
- `extension/cover-fetch.js`（新增）：抓取页面并解析 `og:image`、下载与压缩。
- `extension/library.js`：可见性观察、并发队列、封面写回、渲染防抖。
- `extension/shared.js`：`previewSettings.autoCover`（默认 true）。
- `extension/settings.html|js`：自动补全开关。
- `extension/library.html`、`tools/package.py`：脚本与打包。
- 测试：`tests/library-fixture.js`（占位与自动补图）、`tests/settings-fixture.js`、`tests/build_detail_fixture.py`。

## 验证

- 列表 fixture 16/16：书签占位含域名、旧“链接预览”文案消失、`data-memory-id`、可见卡片自动补封面（mock 页面 + PNG，断言 data URL 写入）。
- 设置 31/31（自动补全默认开）；详情 21/13/1；链接嵌入 7；提示 3；小红书 20；收藏 18；弹窗 12；导出 6/5；音频 2；Node 70/70。
- 视觉：占位为站点首字 + 域名，带封面卡片保持原样。

## 边界

- 小红书、知乎等站点可能拒绝非浏览器请求或需要登录，补图会失败并保留占位；可在设置关闭自动补全，或到原网页重新保存。
- 只处理可见卡片且每次最多 12 张，滚动更多卡片时继续补；关闭页面后未处理的会在下次打开时再试。
- 自动补全会联网读取原网页与封面，与“查看不联网”的旧策略不同，已提供开关。
- 小米端 `unknown`；Safari 与手机/Pad 未实机验证。

## 产物

源码：`../extension`。安装包：`../dist/memory-space-extension-v0.7.0.zip`。
