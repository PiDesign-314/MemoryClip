# 0.6.6 去除「查看 ↗」文案与书签式链接嵌入

## 任务一：「查看 ↗」

全量检索 `extension/` 下 `*.js / *.html / *.css / *.json`（项目没有 i18n/locales 文件）：

- 独立文案「查看 ↗」只有 `content.js` 的保存提示一处（无空格变体、无模板拼接、无 i18n）。
- `detail.html` 的「查看旧版页面截图 ↗」、`settings.html` 的「查看官方接入说明 ↗」是更长、语义不同的动作名，不是该文案，保留。
- `detail.js`、`popup.js` 中的「查看」出现在句子里，保留。

修改：`content.js` 中该行改为无文字的箭头 SVG（`aria-hidden="true"`），外层提示仍是 `role=button`、`tabindex=0`，`aria-label` 为「叮！灵感已入袋，打开这条记忆」，点击与回车/空格打开记忆的能力不变；`feedback.css` 把该处改成 22px 圆形箭头徽标。

## 任务二：书签式链接嵌入

**现有数据来源与入口**：`store.read()` 读出记忆（含本地 `previewImage`）→ `filteredMemories()` → `MemoryCard.create` 渲染列表；详情页的链接卡片来自已存字段，渲染入口是 `renderPreview()`。此前没有“粘贴链接 → 抓元数据”的入口，列表里无封面的页面记忆只显示灰底「链接预览」占位。

**新增**（`link-embed.js` + `cover-image.js` + `library.html/.css`）：

- 列表上方新增链接输入框与「生成预览」；粘贴后自动触发。
- 流程：校验/补全 URL → 请求 HTML（8s 超时、600KB 上限）→ `MemoryCovers.pageMeta` 解析 `og:title`、`og:description`、`og:image`、favicon（相对地址按页面解析）→ 图片按同源/同主域/图片 CDN 白名单下载并 canvas 压缩为 ≤240KB JPEG → 渲染卡片。
- 卡片：封面或降级占位（域名首字 + 域名）、可点击标题、摘要、favicon + 域名、「打开原文」、「保存到记忆空间」。
- 三种状态：
  1. 加载中：`data-state=loading`、`aria-busy=true`、骨架行 + “正在读取链接…”；
  2. 抓取失败：`data-state=error`，展示原因、重试、打开原文，不提供保存；
  3. 无元数据：`data-state=empty`，标题退回域名，说明“网页没有提供标题或摘要”，仍可保存。
- 保存：`SAVE_LINK_MEMORY` 重新校验 URL，写入页面记忆（`previewOrigin=cover`、`source=manual`），沿用去重；返回后卡片显示“已保存/已在记忆空间”和「打开记忆」。列表由既有 `storage.onChanged` 刷新，不受卡片请求影响。
- 所有请求、解析、图片处理都在卡片内部的 `try/catch` 与状态机中完成；失败只影响卡片，不抛到列表渲染。

## 改动文件

- `extension/content.js`、`extension/feedback.css`：箭头图标替换文案。
- `extension/cover-image.js`：新增 `pageMeta()`（标题/摘要/封面/favicon）。
- `extension/link-embed.js`（新增）：粘贴、抓取、三态卡片、保存。
- `extension/library.html`、`extension/library.css`：输入框、卡片容器与样式。
- `extension/background.js`：新增 `SAVE_LINK_MEMORY`（校验、去重、可选 AI 整理）。
- `tools/package.py`：打包新文件。
- 测试：`tests/covers.test.cjs`、`tests/background.test.cjs`、`tests/link-embed-fixture.html|js`、`tests/build_detail_fixture.py`。

无新增权限；仍为 `storage`、`tabs`、`activeTab`、`<all_urls>`。

## 验证

- Node 70/70：新增 `pageMeta` 解析 2 项、`SAVE_LINK_MEMORY` 1 项。
- Edge：链接嵌入 6/6（加载中→成功、保存载荷、失败重试、无元数据、非法链接）、提示交互 3/3、设置 30/30、列表 12/12、详情 20/13/1、导出 6/5、弹窗 12、小红书 20、收藏识别 18、音频 2。
- 精确短语 `查看\s*↗` 检索结果为 0。
- 手动验证：打开记忆空间 → 粘贴 `https://www.bilibili.com/video/BV1Nyp96pEGD/` → 出现加载骨架 → 变为带封面卡片 → 点标题/打开原文均跳转 → 保存后列表出现该记忆；断网或 `127.0.0.1` 链接显示失败卡片并可重试。

## 边界

- 站点拒绝非浏览器请求（部分知乎/CSDN 页面）会进入失败态，可重试或直接保存；无 `og:*` 时使用 `<title>`/description，仍无则进入无元数据态。
- favicon 若为 SVG 或超过 90000 字符，保存时不会作为来源图标，回退通用图标。
- 卡片封面在保存时本地化；列表与详情查看仍不联网。
- 小米端 `unknown`；Safari 与小米手机/Pad 未实机验证。

## 产物

源码：`../extension`。安装包：`../dist/memory-space-extension-v0.6.6.zip`。
