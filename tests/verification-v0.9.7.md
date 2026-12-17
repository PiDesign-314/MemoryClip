# 0.9.7 设置页拆分为分类子层级

## 改动

设置页原来把数据与备份、收藏、自动收藏、音效、AI 整理全部放在一页。现在按现有设置类型拆成五个子层级：

- **宽屏（≥900px）**：左侧分类栏 + 右侧单类内容，同一时间只显示一个分类；分类栏在滚动时固定，当前分类用浅蓝底和系统蓝标识。
- **窄屏（<900px）**：设置页先显示分类列表，点进某一类后列表和页头大标题隐藏，只显示该类内容和左上角“← 设置”，返回后回到列表并聚焦原来的分类。
- **地址**：`settings.html#data`、`#favorite`、`#sites`、`#sound`、`#ai` 可直接打开对应子页；切换时同步 `document.title`，浏览器前进/后退可用。默认不写 hash：宽屏落在“数据与备份”，窄屏停在分类列表。

视觉沿用 StyleKit Apple Style：`#f5f5f7` 画布、白色分组卡片、单一系统蓝 `#0071e3`、SF 系字体、20px 卡片圆角、12px 输入框、4% 阴影、充足留白。表单从“标题 + 说明 + 散落控件”改为分组列表：分组小标题、内缩分隔线、行内标签与说明、51×31 蓝色开关、浅灰输入框；保留原按钮与状态提示的语义。站点图标改用 `runtime.getURL` 解析，扩展页和本地 fixture 都能显示。

没有新增权限、接口或存储字段；元素 id、表单提交、存储读写与校验逻辑保持不变，设置数据格式不变。

## 验证

- **设置页 fixture 35/35 通过**（`python tests/build_settings_fixture.py` 后运行 `tests/settings-fixture.html`）。原有 34 项覆盖设置读写、音效试听、AI 校验、站点名单、备份加密与迁移；新增 1 项覆盖：五个分类、默认只显示一个分类、`#ai` 切换、活动态与 `aria-current`、子页状态、标题同步、返回分类列表。
- **375px 检查通过**：`tests/settings-narrow-preview.html` 同时渲染设置列表与 `#ai` 子页面，输出 `PASS 设置列表 375px: 375/375` 与 `PASS AI 子页面 375px: 375/375`，两个层级都无横向溢出。
- **Node 回归 71/71 通过**：`node --test tests/background.test.cjs tests/content.test.cjs tests/sound.test.cjs tests/detail-model.test.cjs tests/favorite-sites.test.cjs tests/site-favorites.test.cjs tests/covers.test.cjs`。
- **DOM fixture**：popup 12/12、library 31、detail 23/14/1（`?id=sample|legacy|missing`）、xhs 20、favorite 18、feedback 3、audio 2，全部通过。
- **静态检查**：`manifest.json` 为 MV3、版本 0.9.7；`settings-nav.js` 已加入打包清单；所有 HTML 引用的脚本/样式/图标存在；无内联脚本、内联事件、`eval`/`new Function`；图标 16/48/128 PNG 齐全。
- **视觉核对**：Edge 158.0.4370.45 无头渲染 fixture 截图 `updated-097-settings-wide.png`（1280px）、`updated-097-settings-narrow.png`（375px 分类列表）、`updated-097-settings-narrow-ai.png`（375px 子页）。检查了分类切换、分隔线、开关、输入框、站点图标与窄屏按钮换行；截图时未出现横向溢出。

## 边界

- 目标端仍为 `unknown`；本轮只在桌面 Edge 的无头 fixture 中验证，没有在小米浏览器手机/Pad 实机导入验证，也没有在真实扩展配置中打开 `settings.html` 做点击回归。Safari 未验证。
- fixture 使用 mock 的 `chrome.storage`，不覆盖真实存储配额、扩展重载后旧页面状态等浏览器行为。
- 分类使用 hash 子页而不是独立 HTML 文件；页面刷新、前进后退和直接链接均由 hash 处理。

## 产物

源码：`../extension`。安装包：`../dist/memory-space-extension-v0.9.7.zip`（146,153 字节，约 143 KB；ZIP 根目录含 `manifest.json`）。
