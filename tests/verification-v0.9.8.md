# 0.9.8 合集两种显示方式：列表 / 文件夹

## 改动

- **设置新增「外观」分类**：位于设置页分类栏末尾，内含「合集显示方式」分段选择（列表 / 文件夹）。选择后立即写入 `storage.local` 的 `librarySettings.collectionView`，提示「已保存，返回记忆空间即可看到新的合集显示」。
- **列表模式**：保留原来的左侧合集列表（全部记忆、未分类、各合集及数量），默认模式，行为不变。
- **文件夹模式**：左侧合集区收进一个文件夹。收起时，文件夹上方显示合集数量与「悬停或点按展开」，文件夹面显示当前合集名与条数；悬停或点按后，纸张与封面展开，胶囊逐条浮出，显示合集名称与数量。点胶囊即筛选并收起，当前合集用浅蓝胶囊标出。合集很多时胶囊区可滚动，不撑破侧栏。
- **共用状态**：两种模式共用同一个 `selectedCollection` 和同一份合集数据；切换显示方式不会丢失当前筛选，列表标题、批量整理等逻辑不受影响。设置页与已打开的记忆空间通过 `storage.onChanged` 同步，无需刷新。
- **实现方式**：项目没有 React，也没有引入 matter-js。文件夹用原生 JS/CSS 复刻 FolderFloat 的折叠、纸张、错峰浮出与轻微漂浮；保留 `prefers-reduced-motion` 处理，没有实现原组件的物理碰撞与拖拽。文件夹、胶囊、箭头全部使用现有 Apple Style 颜色与圆角，不新增依赖和权限。

## 验证

- **设置页 fixture 36/36 通过**：新增断言覆盖 6 个分类、外观默认「列表」、切到「文件夹」后写入 `librarySettings`、保存反馈；原有设置读写、AI、站点、备份用例全部保持。
- **列表页 fixture 38/38 通过**：新增断言覆盖存储变更后文件夹替换列表、4 个胶囊、文件夹展开、点「未分类」后列表标题与数据筛选、当前胶囊标记、收起，以及切回列表后恢复 4 个列表项。
- **窄屏 375px**：`tests/settings-narrow-preview.html` 同时检查设置列表、AI 子页面、外观子页面，均输出 `375/375`；`tests/library-narrow-preview.html` 分别检查列表与文件夹视图，均输出 `375/375`，没有横向溢出。
- **Node 71/71**；popup 12/12、xhs 20、favorite 18、feedback 3、audio 2、detail 23/14/1 全部通过。
- **静态检查**：MV3、版本 0.9.8、权限仍为 storage/tabs/activeTab；无内联脚本、内联事件、`eval`/`new Function`；`library.html` 已引用 `folder-float.js/css`，`settings.html` 已引用 `appearance-settings.js`，ZIP 内包含这些文件。
- **视觉核对**：`updated-098-library-folder.png`（宽屏收起）、`updated-098-library-folder-open.png`（宽屏展开）、`updated-098-library-folder-narrow.png`（375px 展开）、`updated-098-settings-appearance.png`（外观设置）。

## 边界

- 目标端仍为 `unknown`；本轮只在桌面 Edge 158.0.4370.45 的无头 fixture 中验证，没有在小米浏览器手机/Pad 实机导入，也没有在真实扩展配置中打开页面点击。Safari 未验证。
- fixture 使用 mock 的 `chrome.storage`；已打开页面同步依赖 `storage.onChanged` 的真实行为，未在真实扩展中复测。
- 参考的 FolderFloat 使用 React + matter-js；本实现只保留视觉与键盘/触摸交互，不包含物理碰撞、拖拽、抛掷，也不引入相应依赖。
- 合集数量很多时，胶囊区在固定高度内滚动；没有单独的合集管理页。

## 产物

源码：`../extension`。安装包：`../dist/memory-space-extension-v0.9.8.zip`（151,894 字节，约 148 KB；ZIP 根目录含 `manifest.json`）。
