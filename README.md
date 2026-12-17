<div align="center">

<img src="store/edge/logo-300.png" width="120" alt="记忆夹图标"/>

<h1>记忆夹 · Memory Clip</h1>

<p><strong>夹住网页、截图和灵感，在记忆夹里整理和找回。</strong></p>

<p>
  <a href="https://github.com/PiDesign-314/MemoryClip/releases/latest">
    <img src="https://img.shields.io/github/v/release/PiDesign-314/MemoryClip?label=release" alt="Release"></a>
  <img src="https://img.shields.io/badge/Manifest-V3-0071e3" alt="Manifest V3">
  <img src="https://img.shields.io/badge/Edge-0.9.54-0071e3" alt="Edge version">
  <img src="https://img.shields.io/badge/浏览器扩展插件-0.9.50-34c759" alt="适配双端浏览器">
</p>

</div>

记忆夹是一个**以用户主动保存为前提**的本地优先浏览器扩展：看到值得留下的内容时，点击扩展图标或
网页上的回形针，就能把整页正文、可见区域或框选的截图放进自己的记忆库。它不读取一般浏览历史，也不依赖
浏览器原生收藏或书签；**只有你主动保存、或确认的网站收藏动作成功之后，才会创建一条记忆**。

当前主线版本为 **0.9.54**（`extension/`，面向 Microsoft Edge / Chromium 桌面端）；目录
[`extension-mi-phone/`](extension-mi-phone/manifest.json) 是面向**小米手机浏览器**的独立适配版
（0.9.50），与桌面主线并行维护。

> [!TIP]
> **v0.9.54 主要更新**：视频页可从章节 / 字幕轨道摘录带时间戳的上下文，AI 整理给出带时间点的分节要点，
> 可一键回到 B 站 / YouTube 对应位置；「未分类」合集也能拖动排序；建议卡片显示引用记忆的封面。
> 完整记录见 [CHANGELOG.md](CHANGELOG.md)。

## 界面预览

<div align="center">
  <img src="store/edge/screenshots/01-home.png" width="88%" alt="记忆夹首页：AI 建议卡片"/>
</div>

<div align="center">
  <img src="store/edge/screenshots/02-memory-detail.png" width="46%" alt="记忆详情"/>
  <img src="store/edge/screenshots/03-settings-model.png" width="46%" alt="模型设置"/>
</div>

> 截图来自项目自带的 UI fixture 在 Edge 无头模式中按 1280 × 800 渲染，用于展示当前界面与示例数据；
> 并非真实账号数据。

## 功能

- **主动保存**：整页正文与元信息、当前可见区域、可移动 / 缩放的框选截图；桌面端支持两个主动记忆快捷键
  与保存反馈音效。网站自身的收藏动作（小红书、知乎、B 站、CSDN 等经规则确认的站点）可以按站点开关，
  在观察到收藏成功状态后自动记忆。
- **本地优先的记忆库**：记忆、备注、已保存图片和设置默认存放在 `chrome.storage.local`；没有自建账号或
  云端数据库。可以搜索、按来源筛选、查看详情与相关记忆，并按合集（文件夹）整理。
- **合集与备份**：合集文件夹支持拖动排序、重命名、颜色和右键菜单；「未分类」也可以放到任意位置。
  支持带可选密码的加密 JSON 导出 / 导入预览与合并（备份不包含 API Key 与 AI 设置）；桌面端还可选择
  本地文件夹同步 `memory-clip.json`。
- **AI 整理**：默认关闭。启用后可配置任意 OpenAI 兼容的 Chat Completions 服务，或使用内置的
  DeepSeek、OpenAI、通义千问、Kimi、智谱 GLM、Gemini、Ollama / LM Studio 等预设；也可通过本机
  `tools/chat_bridge.py` 复用已登录的 Codex / DSH。开启后新保存的正文或区域图像会发送到你配置的服务，
  生成摘要、标签与合集建议；失败时保留本地内容与提要。
- **AI 建议与「问一问」**：首页卡片从最近收藏、跨内容总结、按收藏轨迹猜测、旧内容回看四个角度给出
  可继续追问的问题，点击即可带入相关记忆直接提问。可以选中若干合集作为对话范围；回答中的编号可回到
  对应记忆详情。结果按记忆内容签名缓存 6 小时，可随时「换一组」。
- **视频记忆（0.9.54）**：保存视频页时摘录可读取的章节 / 字幕文字，AI 整理生成带时间戳的分节要点，
  B 站 / YouTube 时间戳可直接跳到对应播放位置。
- **双端适配**：桌面主线使用固定弹窗与独立的记忆库 / 设置 / 详情页面；小米手机版针对触屏提供固定弹窗、
  普通网页回形针浮窗、区域截图、底部抽屉式对话和移动端数据备份。

详细实现记录见 [docs/DEVELOPMENT-NOTES.md](docs/DEVELOPMENT-NOTES.md)。

## 安装与使用

### 从 GitHub Releases（推荐）

到 [Releases](https://github.com/PiDesign-314/MemoryClip/releases/latest) 下载：

| 文件 | 适用端 | 安装方式 |
|---|---|---|
| `memory-clip-extension-v0.9.54.zip` | Microsoft Edge / Chromium 桌面端 | 解压到任意目录，在 `edge://extensions` 开启开发人员模式，「加载解压缩的扩展」选择解压后的目录（内含 `manifest.json`） |
| `memory-clip-mi-phone-v0.9.50.zip` | 小米浏览器手机版（目标端 `phone`） | 放到设备可选择的文件夹，打开「小米浏览器 → 扩展程序页 → 导入本地扩展文件」，直接选择 ZIP，不要解压；导入后刷新目标网页 |

Microsoft Edge 加载项商店：0.9.54 已于 2026-12-17 提交，当前状态为**正在审核**。提交材料、产品 ID 与审核
记录见 [store/edge/README.md](store/edge/README.md) 和 [store/edge/submission-record.md](store/edge/submission-record.md)。
审核状态可能随时间变化。

> [!IMPORTANT]
> 本地修改代码后，需要更新 `manifest.json` 的版本号、重新打包、在浏览器重新加载扩展，再刷新目标网页。
> 小米浏览器使用「导入本地扩展文件」的 ZIP / CRX 流程，不照搬桌面 Chrome 的开发者模式加载解压目录。

### 从源码临时加载

- **Edge**：打开 `edge://extensions`，开启开发人员模式，选择「加载解压缩的扩展」，指向
  [`extension/`](extension/manifest.json)。打开普通网页并刷新，再点击扩展图标。
- **Safari（macOS）**：在 Safari 开发者设置中选择「添加临时扩展」，指向 `extension/`。项目尚未在
  Safari 上做完整打包与实机验证；正式发布需要完整的 Xcode 与 Safari Web Extension 容器应用。
- **小米浏览器手机版**：使用 `python tools/package.py --target phone` 重新生成
  `dist/phone/memory-clip-mi-phone-v0.9.50.zip`，按上面的导入流程安装。具体限制见下文。

## 数据与隐私

- 记忆、备注、截图、偏好和用户自己填写的 API 密钥仅保存在当前浏览器的扩展本地存储 / 本地设备目录中；
  扩展没有自建账号系统、分析统计或远程备份服务。
- 只有在你**主动开启并触发** AI 整理 / 问一问、或读取封面 / 连接你配置的服务时，相关正文、问题或
  区域图像才会发往你选择的服务；服务地址、模型与密钥由你填写。API 密钥不会回填到输入框，也不包含在
  导出的备份中。
- 隐私政策：<https://designpi.me/memory-clip/privacy/>（[中文](store/edge/privacy-policy-zh-CN.md) /
  [English](store/edge/privacy-policy-en.md)）。
- 扩展的权限与用途说明见 [store/edge/submission-checklist.md](store/edge/submission-checklist.md)：
  `storage`（本地数据）、`tabs` / `activeTab`（确认当前网页与切换记忆库）、
  `<all_urls>`（任意 HTTP/HTTPS 网页上的浮窗、截图与用户启用的 AI 服务请求）。网页内容脚本只在
  HTTP/HTTPS 页面运行；未使用远程可执行代码、`eval` 或内联事件。

## 目录结构

```text
extension/              桌面 / Edge 主线源码（Manifest V3，当前 0.9.54）
extension-mi-phone/     小米手机浏览器适配版（当前 0.9.50）
tools/                  打包（package.py）、图标生成、编码本机对话桥（chat_bridge.py）
tests/                  单元测试、DOM / UI fixtures、各版本验证记录
store/edge/             Edge 商店提交材料、截图、隐私政策与提交记录
design/                 品牌、吉祥物与界面设计参考
docs/                   开发说明与历史记录
```

## 开发、测试与打包

无需安装 npm 依赖。Node.js 22+（用于扩展测试）；打包脚本只用 Python 标准库，重新绘制图标需要 Pillow。

```powershell
# 生成 16 / 48 / 128 px PNG 图标（需要 Pillow；仓库已包含生成好的 PNG）
python tools/build_icons.py

# 打包桌面端与小米手机版 ZIP（manifest.json 位于 ZIP 根目录）
python tools/package.py --target all

# 单元测试：扩展后台、备份、内容脚本、收藏识别、建议卡片、音效、小米手机版静态边界等
node --test tests/*.test.cjs

# 两端 HTML 的本地资源存在性与重复 id 检查
node tests/check-assets.cjs
```

- 打包输出：`dist/pc/memory-clip-extension-v<version>.zip` 与
  `dist/phone/memory-clip-mi-phone-v<version>.zip`。`dist/` 不入库，正式产物附在 GitHub Releases。
- 浏览器 UI fixture 可直接用 Edge 打开 `tests/library-fixture.html`、`tests/settings-fixture.html`、
  `tests/popup-fixture.html`、`tests/detail-fixture.html` 等；部分 fixture 前需要先运行对应的
  `tests/build_*_fixture.py`。fixture 不连接真实网站、不操作真实账号。
- 本机对话桥：`python tools/chat_bridge.py`（或 `tools/start_chat_bridge.bat`）仅监听
  `127.0.0.1:18731`，校验扩展 `Origin` / `Host`；可选 `--require-token` 或
  `MEMORY_CLIP_BRIDGE_TOKEN`。在对话栏选择「Codex 本机」/「DSH 本机」即可复用本机已登录的 CLI，
  默认无需额外 API Key。手机 / 平板的 `127.0.0.1` 指向设备自身，连接电脑上的服务需要自建 HTTPS 网关。

### 校验摘要（0.9.54 源码快照）

- `node --test tests/*.test.cjs`：**137 / 137 通过**（桌面端 + 手机版合并）。
- `node tests/check-assets.cjs`：通过；两端所有 HTML 的本地 `src` / `href` 资源存在，无重复 `id`。
- `python tools/package.py --target all`：生成桌面 `v0.9.54` 与手机 `v0.9.50` 两个 ZIP，根目录均含
  `manifest.json`，两端 ZIP 分别约 205 KB / 219 KB。
- Edge 无头 fixture 回归与静态检查属于本地自动化测试，**不等同于**浏览器商店审核或实机验收。

## 兼容性与已知限制

- **目标端**：桌面主线面向 Microsoft Edge（Chromium，Manifest V3）；Safari 共用 `extension/` 源码但
  尚未做完整实机验证。小米手机版目标端为 `phone`，按手机 / Pad 公共能力与容器宽度做响应式布局，
  未按设备类型猜测宽度。
- **未实机验证**：小米手机版仅通过静态检查、Node 单元测试与 390 px iframe 预览，**未在小米浏览器
  手机 / Pad 真机完成安装验收**；因此不能把桌面 headless Edge 的通过结果当作小米实机通过。
- **网站收藏识别**依赖各站点的 DOM 结构（小红书、知乎、B 站、CSDN 等）；真实登录账号下从收藏到入库的
  全流程仍需手动验证，网站改版可能导致规则失效。不覆盖 App、历史收藏批量导入或未经验证的页面变体。
- **AI 能力**取决于你配置的服务 / 模型是否可用以及是否支持图片输入；默认关闭，未配置时只提供本地提要。
  历史对话保留在当前浏览器，最多最近 200 轮。当前每个浏览器保存一个正在使用的模型提供商。
- **同步与备份**：没有跨设备云同步。备份是本地 JSON 文件（可选加密）；小米浏览器重装 / 更新时如需
  移除旧扩展，请先导出备份。旧版外部 JSON 中的记忆可在「数据与备份 → 导入记忆」中合并。
- **受限页面**：浏览器内置页面（如 `edge://`、扩展商店）通常不允许内容脚本运行，浮窗 / 收藏识别不可用；
  可在扩展弹窗或记忆库中使用已保存的记忆。

## 致谢与许可

- 界面遵循 StyleKit 的 Apple Style 视觉规范；AI 对话可复用本机已登录的 Codex / DSH CLI。
- 仓库目前未附开源许可证文件；如需复用代码，请先联系作者。项目主页：<https://github.com/PiDesign-314>。
