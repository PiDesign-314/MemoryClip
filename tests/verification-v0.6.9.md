# 0.6.9 详情页默认内嵌网页预览

## 背景

Notion 的「Embed」是 iframe，并非所有网站都能嵌入：目标站可用 `X-Frame-Options` / CSP `frame-ancestors` 拒绝，需要登录的外部嵌入在桌面/移动端也不可用（见 [Notion 帮助](https://www.notion.com/zh-cn/help/embed-and-connect-other-apps)）。本版本按需求把详情页预览默认改为内嵌 iframe，并保留书签卡片作为可切换的回退。

## 变更

- 详情页页面记忆默认渲染 `iframe`（`web-embed`），沙箱为 `allow-scripts allow-same-origin allow-forms allow-popups`，不允许顶层跳转；可滚动、播放、点击页面内控件。
- 预览标题栏新增“网页内嵌 / 书签卡片”分段切换，选择写入 `storage.local.previewSettings.embed` 并在后续详情页沿用；区域记忆不显示该切换。
- iframe 8 秒内未触发 load 时显示提示“站点可能不允许内嵌或需要登录，可切换到书签卡片”；已加载则隐藏。
- 设置页“收藏与记忆”新增“默认内嵌显示网页预览”（默认开启），保存后立即作用于新打开的详情页；已打开的详情页通过 `storage.onChanged` 切换。
- 书签卡片、封面/占位、复制链接、保存等原有能力保留，切换到卡片后行为不变。

## 安全与边界

- iframe 只加载用户自己保存的链接，不允许顶层导航；扩展页 origin 与远端隔离，远端无法调用扩展 API。
- 默认内嵌意味着打开详情页会联网加载原网页，受站点 Cookie/登录态、反爬与 `X-Frame-Options` 影响；被拒绝时浏览器显示空白/拒绝页，可切回卡片或关闭默认内嵌。
- B 站视频页实测可在 iframe 中渲染（无头环境下视频画面为黑，页面结构正常）；小红书等站点是否允许以其响应头为准。
- 小米端 `unknown`；Safari 与手机/Pad 未实机验证。

## 验证

- 详情 fixture 21/21：新增“内嵌切换与偏好持久化”（切到内嵌后 iframe src 正确、`previewSettings.embed=true`；切回卡片后恢复且写入 false），区域记忆不出现内嵌切换。
- 设置页 31/31：新增“默认内嵌偏好保存”。
- Node 70/70；链接嵌入 7、提示 3、列表 12、小红书 20、收藏 18、弹窗 12、导出 6/5、音频 2 全部通过。
- 手工：真实 B 站视频页放入同参数 iframe，页面正常渲染（截图核对），确认默认内嵌对未设置拦截头的站点有效。

## 产物

源码：`../extension`。安装包：`../dist/memory-space-extension-v0.6.9.zip`。
