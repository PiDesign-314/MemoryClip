# Edge 商店提交记录

提交日期：2026-12-17  
当前状态：**正在审核（In review）**

| 项目 | 提交值 |
|---|---|
| 产品 ID | `eccd384c-4da5-459d-9bfa-708cb097f30e` |
| 名称/版本 | 记忆夹 / 0.9.54 |
| 安装包 | `memory-clip-extension-v0.9.54.zip`（66 个文件，Manifest V3） |
| 开发者账号 | `xuanyu_pan2024@163.com`（2026-12-17 注册 Microsoft Edge 计划） |
| Partner Center 状态页 | https://partner.microsoft.com/zh-cn/dashboard/microsoftedge/eccd384c-4da5-459d-9bfa-708cb097f30e/packages/dashboard |

## 可用性

- 可见性：公用（Public）
- 市场：241/241 个市场全部选中
- 未来新增市场自动可用：已勾选

## 属性

- 类别：高效工作（Productivity）
- 网站：https://designpi.me/
- 支持联系人：xuanyu_pan0623@163.com
- 成人内容：未勾选

## 隐私

- 单一用途：本地优先的网页剪藏与个人记忆管理；用户主动保存网页正文、截图和笔记，在本地整理与检索，并可在自行启用后调用所配置的 AI 服务。
- 权限理由：storage、tabs、activeTab、主机权限（`<all_urls>`）均已填写，强调仅在用户触发保存时处理当前页面。
- 远程代码：**否，我没有使用远程代码**。
- 数据用途勾选：**身份验证信息、Web 历史记录、网站内容**。
  - 本扩展把用户主动保存的页面标题、网址、正文/截图保存在本地；启用云端 AI 时，所选内容发送至用户自己配置的服务商。
  - API 密钥由用户选填，仅保存在本地并用于向用户选择的服务发起请求。
- 隐私政策 URL：https://designpi.me/memory-clip/privacy/ （页面为中英双语静态页面，返回 200）

## Store listing（商店一览）

- Partner Center 从安装包识别出的语言：英语（美国）；本次只提交了该语言行。
- 扩展名：`记忆夹`（来自 manifest，只读）。
- 描述：**按用户要求使用中文**，561 字（满足商店最少 250 字符要求）。
- 扩展徽标：`logo-300.png`（300 × 300）。
- 截图（1280 × 800，4 张）：
  - `01-home.png`
  - `02-memory-detail.png`
  - `03-settings-model.png`
  - `04-settings-backup.png`
- 搜索词（7 个）：记忆夹、网页剪藏、收藏、书签、笔记、截图、AI 记忆。
- 小促销磁贴、大促销磁贴、YouTube 视频：未提交。

## 认证

- “测试人员是否需要凭据、帐户或其他信息？”选择 **不需要**（核心功能无需账号或 API Key；云端 AI 为可选功能）。
- 认证说明字段在该选项下被禁用，因此未填写（0/2000），该选择下不是必填项。
- 发布后 Partner Center 已跳回产品页面，Edge 工作区总览显示记忆夹 **正在审核**。

## 审核期间与之后

- 官方说明认证最长约 7 个工作日；审核期间可以在 Partner Center 查看状态，无需重复提交。
- 通过后状态会变为 **In the Store**，产品 Overview 页会出现商店 listing URL；届时可在 Edge 加载项网站搜索“记忆夹”并安装验证。
- 如被退回：按 Partner Center 的认证反馈修改，重新打包并提交；版本号通常需要递增。后续更新可通过 Partner Center 或 Microsoft Edge Add-ons API（仅适用于已有产品）。
- 当前商店一览语言标签是“英语（美国）”，但描述和搜索词为中文；如果审核或展示需要规范语言，可在后续版本为 manifest 添加 `_locales` 与 `default_locale`，再添加中文本地化商店一览。
