# 记忆夹 · Microsoft Edge Add-ons 提交包

准备日期：2026-12-17  
状态：**已于 2026-12-17 提交到 Microsoft Partner Center，当前正在审核（In review）**

- 产品 ID：`eccd384c-4da5-459d-9bfa-708cb097f30e`
- 版本：`0.9.54`
- 审核状态页：https://partner.microsoft.com/zh-cn/dashboard/microsoftedge/eccd384c-4da5-459d-9bfa-708cb097f30e/packages/dashboard
- 商店总览：https://partner.microsoft.com/zh-cn/dashboard/microsoftedge/eccd384c-4da5-459d-9bfa-708cb097f30e/packages/dashboard
- 隐私政策：https://designpi.me/memory-clip/privacy/（已上线）

实际提交内容与决定见 [submission-record.md](submission-record.md)。

## 已准备的文件

| 文件 | 用途 |
|---|---|
| `memory-clip-extension-v0.9.54.zip` | 上传到 Partner Center 的安装包（由 `tools/package.py --target pc` 生成，`manifest.json` 位于 ZIP 根目录） |
| `logo-300.png` | 商店 Logo，300 × 300 PNG |
| `screenshots/01-home.png` | 1280 × 800，首页 AI 建议卡片 |
| `screenshots/02-memory-detail.png` | 1280 × 800，记忆详情页 |
| `screenshots/03-settings-model.png` | 1280 × 800，模型设置页 |
| `screenshots/04-settings-backup.png` | 1280 × 800，数据与备份页 |
| `store-listing-zh-CN.md` | 中文商店文案、分类、搜索词、联系方式 |
| `store-listing-en-US.md` | 英文商店文案（可选，取决于 Partner Center 中可选的商店语言） |
| `privacy-policy-zh-CN.md` | 隐私政策中文草稿 |
| `privacy-policy-en.md` | 隐私政策英文草稿 |
| `submission-checklist.md` | Partner Center 逐步填写清单、权限说明、审核测试备注 |

> 截图由项目自带的 UI fixture 在 Edge 无头模式中按 1280 × 800 渲染（已移除测试预览标签），展示的是当前版本的界面与示例数据；正式提交前建议再用已安装的扩展人工复核一遍。

## 提交时完成的事项

1. 使用账号 `xuanyu_pan2024@163.com` 登录 Microsoft Partner Center；该账号已在 2026-12-17 注册 Microsoft Edge 计划并接受 MSEdgeAddons 开发人员计划协议。
2. 上传 `memory-clip-extension-v0.9.54.zip`，上传 Logo 与 4 张 1280 × 800 截图，填写商店描述（按你的要求使用中文）、搜索词（中文）与分类。
3. 将隐私政策发布为 `https://designpi.me/memory-clip/privacy/`，在 Privacy 页填写权限理由、数据用途与隐私政策 URL。
4. 提交审核；Partner Center 显示 **正在审核**。

> 首次发布必须通过 Partner Center 网页完成；Microsoft Edge Add-ons API 仅用于已有扩展的更新，不能用来创建首个产品。审核时间官方说明最长约 7 个工作日。审核通过前无需重复提交。

## 当前安装包的 Edge 兼容性

- Manifest V3，`background.service_worker` 为 `background.js`，使用 `chrome.storage.local`、`chrome.tabs`、`activeTab`、`<all_urls>`，没有远程脚本或 `eval`，可声明“不使用远程代码”。
- `extension/` 已是 PC/Edge 主线；`extension-mi-phone/` 是小米手机浏览器版本，不提交到 Edge。
- 商店名称、版本、短描述以 `extension/manifest.json` 为准：`记忆夹` / `0.9.54`。
