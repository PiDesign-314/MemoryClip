# Edge Add-ons 提交清单

## 0. 提交前必须由账号持有人完成

1. 打开 https://partner.microsoft.com/dashboard/microsoftedge/public/login?ref=dd 。
2. 使用你控制的 Microsoft 账号登录（Partner Center 也支持部分 GitHub 登录入口，以页面实际显示为准）。
3. 首次使用需注册 Microsoft Edge 扩展开发者账号（免费），并接受 Microsoft Edge Add-ons Developer Agreement。**这一步涉及法律协议，需要你本人操作和同意。**

> 当前会话没有浏览器控制工具，无法代替你完成登录、接受协议和点击“Publish”。登录后可按下面清单逐项填写；需要我核对时把页面截图或报错发给我。

## 1. 创建扩展与上传包

- Partner Center → Edge → **Create new extension**
- 上传：`memory-clip-extension-v0.9.54.zip`
- 上传后确认：Name = `记忆夹`，Version = `0.9.54`，Manifest 为 V3

## 2. Availability

- **Visibility**：`Public`（公开）；若想先自查可先选 `Hidden`，链接只在拿到 listing URL 后可访问，之后可改回 Public
- **Markets**：所有市场（或先选中文使用地区）

## 3. Properties

- **Category**：Productivity（效率）
- **Website**：`https://designpi.me/`
- **Support contact**：`xuanyu_pan0623@163.com`（也可换成你的 GitHub 联系页）
- **Mature content**：不勾选

## 4. Privacy

### Single purpose

复制：

> 记忆夹是一款本地优先的网页剪藏与个人记忆管理扩展：让用户主动保存网页、截图和笔记，在本地按合集整理和检索，并在用户自行启用时调用其配置的 AI 服务进行整理或问答。

### Permission justification

- **storage**：在浏览器本地保存记忆、合集、备注、设置以及用户自行填写的可选 API 密钥。
- **tabs**：读取当前标签页的标题和网址以完成保存，并在保存后打开扩展的记忆库或详情页。
- **activeTab**：仅在用户从扩展发起保存操作时访问当前页面。
- **`<all_urls>`（所有网站）**：在用户希望剪藏的任意网页上注入回形针入口、提取正文、缓存封面或站点图标；不会将浏览内容发送到开发者服务器，也不会在用户主动操作外上传页面内容。

### Remote code

- 选择 **No, I am not using remote code**。
- 依据：全部脚本打包在 ZIP 内，使用 `importScripts` 加载本地文件；未发现 `eval`、远程脚本注入或动态加载远程 JS。扩展会把 AI 服务返回的文本作为数据展示，不执行它。

### Data usage（请按表单实际选项核对）

- 本次实际勾选 **身份验证信息、Web 历史记录、网站内容**：页面标题、网址、正文/截图由用户主动保存到本地；启用云端 AI 时，所选内容发送至用户自己配置的服务；API 密钥由用户选填，仅保存在本地并用于向用户选择的服务发起请求。
- 未勾选广告、位置、健康、金融、个人通信等与功能无关的类别。
- 三项“数据不出售/仅用于单一用途/不用于信贷”认证声明均已勾选。

### Privacy policy

- 已发布并填写：`https://designpi.me/memory-clip/privacy/`（中英双语，返回 200）。
- 源文件：`web/public/memory-clip/privacy/index.html`；本地草稿在 `privacy-policy-zh-CN.md` 和 `privacy-policy-en.md`。

## 5. Store listings

- 语言：中文（简体）；如果 Partner Center 允许添加 English (United States)，可使用英文文案
- **Description**：从 `store-listing-zh-CN.md` 的 Description 全文复制（至少 250 字符；manifest 自带短描述太短，必须在商店页填写完整描述）
- **Extension logo**：`logo-300.png`（300 × 300）
- **Screenshots**：`screenshots/` 下 4 张，均为 1280 × 800（Edge 要求 1280×800 或 640×480）
- **Search terms**：`记忆夹`、`网页剪藏`、`收藏`、`书签`、`笔记`、`截图`、`AI 记忆`（最多 7 个词/短语）
- **YouTube video URL**：可选；项目里的 `【记忆夹】介绍视频.mp4` 需要先上传到 YouTube 并关闭广告

## 6. Notes for certification（审核测试备注）

建议复制并补充：

> 记忆夹是本地优先的网页剪藏扩展，界面目前为简体中文。核心功能无需账号、无需 API Key：
> 1. 打开任意普通 HTTP/HTTPS 文章页并刷新页面，点击网页上的回形针或扩展图标，保存“记住此页”或框选截图；随后打开记忆夹记忆库，应能看到保存内容。
> 2. 在“设置 → 数据与备份”中测试导出/导入备份。
> 3. “问一问”、AI 建议卡片和自动整理默认关闭或不依赖模型即可使用本地回退；云端 AI 需要用户自行填写 API Key。审核时无需提供云端模型密钥，可验证默认本地流程与设置页。
> 4. 浏览器内部页面（edge://、商店页面等）不允许内容脚本运行，这是浏览器限制；请在普通网页测试。
> 5. 扩展不会执行远程代码；AI 接口返回的只是文本。

## 7. 提交并跟踪

1. 检查 Store listings 各语言状态为 Complete。
2. 点击 **Publish**；官方说明认证最长约 7 个工作日。
3. 通过后在 Partner Center 状态变为 **In the Store**，记录 listing URL。
4. 以后更新版本：重新打包 ZIP → 在 Partner Center 提交新包；也可以使用 Edge Add-ons API（需要先有已发布产品并配置 API 凭据）。

## 常见退回风险

- `<all_urls>` 权限过大：用上面的权限说明并在隐私政策中保持一致；若审核要求，解释回形针入口需要覆盖任意网页，且只在用户主动保存时读取内容。
- 隐私政策 URL 打不开或内容与表单不一致：提交前用无痕窗口检查 URL 返回 200。
- 缺少至少 250 字符的商店 Description：不要只依赖 manifest 中的短描述。
- 图标或截图尺寸不符：Logo 用 300×300；截图用 1280×800。
- 名称/描述与功能不符：商店文案只描述实际存在的功能，不宣称云同步、跨设备同步或加密存储等未实现能力。
