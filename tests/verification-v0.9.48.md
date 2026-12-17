# 0.9.48 设置页「AI 整理」更名为「模型」并重整模型页

## 目标与结果

- 设置分类、页面标题、路由名、详情/导出/分享标签、库与对话里的设置入口统一从「AI 整理 / AI 设置」改为「模型 / 模型整理 / 模型设置」，不再出现旧称。
- 模型页按参考稿（图 1）重排：提供商卡片（名称 + 状态点 + 编辑）、虚线「添加模型提供商」、独立开关卡。
- 「添加模型提供商」改为页内展开的编辑面板（图 3 的层级与字段）：第三方模型提供商 / 自定义模型 API、提供商下拉、API 密钥、可折叠自定义设置、测试连接 / 取消 / 保存；取消与 Esc 关闭并把焦点还给入口按钮。
- 数据层不改结构：仍是一个激活的 `aiSettings`（provider/endpoint/model/apiKey/enabled），后台、对话与详情无需迁移。
- 版本 0.9.48（`extension` 与 `extension-mi-phone` 同步）。

## 环境

- MV3；`permissions` 未变（电脑端 `storage/tabs/activeTab`，手机端 `storage/tabs`）；未新增权限，未新增远程脚本或内联事件。
- 目标端仍未确认：手机与 Pad 公共能力实现，**未做小米实机验证**。
- 回滚：上一版安装包仍在 `../dist/pc/memory-clip-extension-v0.9.31.zip`、`../dist/phone/memory-clip-mi-phone-v0.9.46.zip`，解压覆盖对应目录即可回到改动前。

## 图 2 → 图 1 差异清单与处理

| # | 项目 | 图 2（改动前） | 图 1（目标） | 处理 |
| --- | --- | --- | --- | --- |
| 1 | 标题 | 「AI 整理」+ 三行长说明 | 「模型」+ 一行简介 | 标题与简介改为「模型 / 填入各提供商的 API 密钥即可使用其模型。」，长说明下沉到开关行与页脚注释 |
| 2 | 页面结构 | 3 个带小标题的分组（服务 / 接口 / 整理方式） | 提供商卡片列表 + 虚线添加入口 + 开关卡，无分组小标题 | 重构；小标题保留给读屏（`.sr-only`） |
| 3 | 卡片形态 | 白底 + 阴影 + 20px 圆角，无描边 | 白底 + 1px 描边 + 14px 圆角，无阴影 | 模型页改用描边卡（`.model-card`），其余面板不动 |
| 4 | 密度 | 字段块 14/18px 内边距、44px 输入 | 卡片最小高 60px、12/18px 内边距、16px 名称 | 新组件按目标设置 |
| 5 | 状态指示 | 无 | 名称旁绿色圆点 + 绿色状态文字 | 新增 `.model-status`：启用为 `--success` 绿点 + `--ok` 文字，停用为灰点 |
| 6 | 行内动作 | 无 | 右侧「编辑」描边按钮 | 新增 `.model-edit` |
| 7 | 添加入口 | 无 | 虚线描边 + 浅灰底的「＋ 添加模型提供商」 | 新增 `.model-add` |
| 8 | 编辑方式 | 字段长期铺在页面上 | 点击后在页内展开面板 | 新增 `.model-form`：分段标签 + 提供商 + 密钥 + 折叠自定义设置 + 取消/保存 |
| 9 | 字段文案 | 「服务商」「API Key」 | 「提供商」「API 密钥」 | 统一为后者 |
| 10 | 按钮 | 测试连接 / 保存 | 取消 / 保存（参考稿为白底与黑底直角按钮） | 保留项目既有 `.button` 组件（蓝主色药丸），并补「取消」与「测试连接」；不引入第二套按钮语言 |
| 11 | 密钥字段 | 打开即显示已保存密钥 | 空字段 + 占位提示（图 3 的密钥框也是空的） | 不再回填密钥，改为「留空沿用 / 填写替换 / 可清除」 |
| 12 | 圆角/描边取值 | 只有 `--line`（浅分隔线） | 卡片描边明显深于分隔线 | 新增 token `--line-strong: #d8d8dc`、`--success: #22c55e`、`--ok: #26723d`，不在组件里写色值 |

保留项：灰底画布与白色卡片、系统字体、单一系统蓝、`.button`/`.switch`/`.segmented`/`.setting-block`/`.settings-status` 组件、Apple Style 的 20px 描边式分组（其余面板不变）。

## 实现

1. **文案**：`settings.html`（导航、页头、简介）、`settings-nav.js`（分类名，路由 `ai` → `model`）、`detail.html`/`detail.js`、`share.html`/`share.js`、`export.js`、`detail-model.js`、`content.js`、`popup.js`、`ai.js`、`background.js`、`library.html`、`library-chat.js`、`memory-dialogue.js` 同步改为「模型 / 模型整理 / 模型设置」。
2. **路由兼容**：`settings-nav.js` 增加 `ALIASES = { ai: "model" }`，`settings.html#ai` 仍打开模型分类，旧链接与书签不受影响。
3. **模型页**：`data-panel="model"` 面板改为 `#model-list`（渲染当前提供商）、`#model-add`、`#ai-form`（默认 `hidden`）、`#ai-enabled` 开关卡。元素 id 沿用 `ai-*`，避免与后台/对话使用的 `aiSettings` 语义脱节，也减少测试与既有脚本的改动面。
4. **编辑面板**：两个标签（第三方模型提供商 / 自定义模型 API）复用 `.segmented`；自定义 tab 隐藏提供商下拉，改填完整 URL；「自定义设置」用原生 `<details>` 折叠 URL、模型名称、提供商提示与官方文档链接。
5. **保存与校验**：沿用原规则（HTTPS 或 `localhost`、URL 不含账密、模型名必填、启用时远程地址必须有密钥），提示文案改为「API 密钥」。保存写回 `aiSettings` 并关闭面板、刷新卡片与状态。
6. **密钥不回显**（修复）：面板打开时输入框始终为空，已保存的密钥只通过占位文字「已保存密钥，留空则继续使用」与提示行说明；留空保存＝沿用原密钥，填写＝替换，需要删除时点「清除已保存密钥」。测试连接与校验都使用「输入值或已保存值」的合成结果，所以不回显也能连通。
6. **开关**：`保存后自动整理` 改为变更即写入（`updateAiSettings`，读改写只碰 `aiSettings`），开启前先校验已保存配置，失败时回滚勾选并给出原因。
7. **共享存储**：`shared.js` 新增 `normalizeAiSettings` / `readAiSettings` / `updateAiSettings`，`store.read()` 的默认值改为 normalize，避免调用方各自补默认字段。
8. **样式**：`ui.css` 增加 3 个 token；`settings.css` 增加 `.model-*` 组件与窄屏规则（≤899px 收紧内边距，≤400px 三个操作按钮等分一行）；`.model-card-row .row-copy` 补 `flex:1`，让「保存后自动整理」的开关贴到卡片右侧。
9. **测试脚手架**：`settings-fixture.js` 补 6 个用例（旧 `#ai` 别名、卡片与面板开关、开关即时保存不丢密钥、面板不回填密钥、留空沿用、显式清除与替换），`settings-mock.js` 支持 `?model=<id>&open=1` 只渲染不跑用例，便于截图核对。

## 用户反馈修复

1. **点击「添加模型提供商」后 API 密钥被自动填入**：面板此前用已保存配置预填全部字段，等于把密钥回显。现在输入框一律为空，只用占位与提示说明「本机已保存」；留空保存沿用原密钥，填写即替换，并新增「清除已保存密钥」。测试连接与保存校验改用合成后的密钥，不回显也能连通。
2. **「保存后自动整理」的开关没有贴右**：`.model-card-row` 不是 `.setting-row`，`.row-copy` 没有 `flex:1`，文案较短时开关停在中间。已补 `.model-card-row .row-copy{flex:1;min-width:0}`，窄屏同样右对齐。

## 验证

- **Node 99/99 通过**：`node --test tests/background.test.cjs tests/backup.test.cjs tests/content.test.cjs tests/sound.test.cjs tests/detail-model.test.cjs tests/favorite-sites.test.cjs tests/site-favorites.test.cjs tests/covers.test.cjs`。
  - 顺带修复既有缺陷：`extension/content.js` 的 `contentVersion` 仍为 0.9.29、与 manifest 0.9.31 不一致，导致「内容脚本返回实际代码版本」用例失败；本次与 manifest 一起更新为 0.9.48。
- **设置 fixture 42/42**（`python tests/build_settings_fixture.py` 后 headless 打开 `tests/settings-fixture.html`）：覆盖模型卡片渲染、面板展开/切标签/Esc 关闭、密钥不回填与留空沿用、显式清除与替换、保存、开关即时保存、旧地址别名，以及原有的音效、收藏、站点、备份加密与迁移用例。
- **列表 fixture 65/65**；**详情 23/13/1**（sample/legacy/missing）；**popup 12/12**、**xhs 24**、**favorite 18**、**feedback 3**。
- **375px**：`tests/settings-narrow-preview.html` 四项均为 `375/375`（设置列表、模型、外观、快捷键）；模型页在 375px 下卡片、标签、按钮无横向溢出。
- **视觉核对**：Headless Edge 截图（1440px 与 375px、面板展开前后）与图 1 对照：卡片描边、绿点状态、编辑按钮、虚线添加入口、开关卡与图 1 结构一致；展开面板与图 3 的层级一致（标签 → 提供商 → 密钥 → 折叠自定义设置 → 取消/保存）。
- **影响面**：`#data`、`#favorite`、`#appearance` 面板截图复核未变（仍为阴影分组卡）；`ui.css` 只新增变量，未改动既有取值。
- **打包**：`python tools/package.py` → `../dist/pc/memory-clip-extension-v0.9.48.zip`（179,950 字节，62 个文件）、`../dist/phone/memory-clip-mi-phone-v0.9.48.zip`（203,614 字节，68 个文件），ZIP 根目录含 `manifest.json`，均远低于 20MB。
  - 顺带修复 `tools/package.py`：`PC_FILES` 新增的 `folder.js`、`folder-settings.js` 只属于电脑端，手机端列表未排除会导致 `python tools/package.py` 直接报 `FileNotFoundError`；已在 `PHONE_FILES` 排除这两项。

## 已知限制与偏差

- **仍是单提供商**：扩展的数据模型只有一个激活提供商，「添加模型提供商」保存后替换当前配置（页内文案已说明）。多提供商并存需要改存储结构与后台解析，本次按「改动范围可控」不做。
- **按钮语言**：参考稿的「保存」为黑底、「取消」为白底描边；本项目沿用单一系统蓝与既有 `.button` 组件，未引入第二套按钮样式。这是与图 1/图 3 的已知视觉偏差。
- **字体与字号**：参考稿是桌面应用的 1.25–1.3 倍缩放截图，描边粗细、圆角与行高按项目 15/16px 体系取值，未逐像素对齐。
- **页头字号**：`.panel-head h2` 为全站共用（28px），未为模型页单独改小，避免影响其他面板。
- **未验证**：小米浏览器手机/Pad 实机（无真机本次运行）、Safari；未连真实模型验证「测试连接」与截图理解，相关路径仅由 mock 覆盖。
- **手机端设置页**：仓库的 fixture 构建脚本只生成电脑端 `extension/` 的 fixture；手机端通过「模型面板 HTML 与 CSS 块逐字相同 + HTML 标签平衡检查 + `settings.js` 哈希一致」静态核对，未单独跑手机端设置 fixture。
- **README 历史条目**：0.9.36 及更早的更新记录仍保留当时的「AI 整理」写法（历史记录不改写）；现行说明与本次变更已改为「模型」。

## 产物

- 源码：`../extension`、`../extension-mi-phone`
- 安装包：`../dist/pc/memory-clip-extension-v0.9.48.zip`、`../dist/phone/memory-clip-mi-phone-v0.9.48.zip`
- 截图：`tests/updated-0947-settings-model-wide.png`（1440px 列表）、`tests/updated-0947-settings-model-form.png`（展开编辑面板）、`tests/updated-0947-settings-model-375.png`（375px 展开态）。
