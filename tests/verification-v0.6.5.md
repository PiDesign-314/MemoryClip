# 0.6.5 已有预览批量更新与可点击提示

## 一、更新已有记忆的预览

**问题**：0.6.4 起新记忆使用原文封面，但 0.6.4 之前保存的页面记忆仍是整页视口截图，需要一条条回原网页重新保存。

**处理**：设置页“本地数据与迁移”新增“更新已有记忆的预览”按钮（`preview-refresh.js`）：

1. 读取所有 `type=page` 且 `previewOrigin` 不是 `cover` / `uploaded` 的记忆。
2. 逐条请求原网页 HTML（8 秒超时、最多 600KB），由 `cover-image.js` 从 `og:image` / `og:image:secure_url` / `twitter:image` 中解析封面；没有就跳过。
3. 只允许同源、同主域或图片 CDN（`hdslb.com`、`zhimg.com`、`csdnimg.cn`、`xhscdn.com`、`byteimg.com`、`sinaimg.cn`、`qpic.cn`、`alicdn.com` 等）下载封面。
4. 用 canvas 压缩为不超过 240000 字符的 JPEG，经 `UPDATE_MEMORY` 写回，`previewOrigin` 记为 `cover`。
5. 逐条串行、间隔 120ms，界面显示 `x/N` 进度与最终“更新 X 条、跳过 Y 条”。

区域记忆（`type=region`）不参与，选区截图保持不变；查看记忆时依旧不联网。该动作只在用户点击时联网。

**验证**：设置页 fixture 新增用例，模拟“旧截图 + 网页 og:image + PNG”，点击按钮后断言记忆的 `previewOrigin=cover` 且图片变为 `data:image/jpeg`；整套设置页 30/30 通过。

## 二、点击提示进入记忆空间

**处理**：

- 内容脚本的成功/重复提示（“叮！灵感已入袋”“已经记住了”）变为可点击：增加“查看 ↗”、`role=button`、`tabindex=0`，支持回车/空格；点击后向后台发送 `OPEN_MEMORY`，关闭页面内提示并打开该记忆详情。
- 后台只接受合法 UUID，拼成 `detail.html?id=…`；非法 id 退回 `library.html`，不接受任意 URL。
- 收藏识别与小红书适配器把保存结果中的 `memory` 传给提示；快捷键保存路径也带上 `memory.id`。
- 错误、“已取消收藏”等提示保持不可点击；可点击提示停留时间从 2.9 秒延长到 4.2 秒。

**验证**：新增 `feedback-fixture.html` 3 项：点击成功提示发送正确的 `OPEN_MEMORY`、键盘可打开重复收藏的已有记忆、错误提示不可点击；Node 后台新增“网页提示只能打开扩展内的记忆页”（含非法 id 回退），全部通过。

## 回归

- Node 67/67（新增 covers 4、OPEN_MEMORY 1）。
- Edge：设置 30、反馈 3、详情 20/13/1、列表 12、导出 6/5、弹窗 12、小红书 20、收藏识别 18、音频 2。
- 清单：19 个 JS 语法检查通过；ZIP 44 个运行文件、根目录 `manifest.json`、16/48/128 PNG。

## 边界

- 知乎、CSDN 等站点对非浏览器请求可能返回 403 或无 `og:image`，这些条目会被跳过并保留原截图；页面恢复可访问后可再次点击更新。
- 批量更新需要保持设置页打开，网页较多时耗时较长；中途关闭会保留已完成的条目。
- 目标小米端 `unknown`；Safari 与小米手机/Pad 未实机验证。

## 产物

源码：`../extension`。安装包：`../dist/memory-space-extension-v0.6.5.zip`。
