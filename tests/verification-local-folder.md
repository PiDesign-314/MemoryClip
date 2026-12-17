# 本地文件夹（桌面端）设计与验证

## 设计

电脑端的记忆可以搬到一个用户自选的文件夹，文件夹是**数据本体**，浏览器里只留一份派生缓存。

- **目录结构**
  - `memory-clip.json`：`{ format: "memory-clip-library", version: 1, updatedAt, collections, memories }`。`memories` 与浏览器里的记录同形，但 `image`／`previewImage`／`sourceIcon` 换成 `assets` 里的相对路径。
  - `images/<记忆 id>-<slot>.<ext>`：截图、封面、站点图标各一个文件，`ext` 取 `png`／`jpg`／`webp`。
  - 不写 `data:` URL，正文 JSON 因此保持小体积、可读、可被编辑器或 Git 处理。
- **缓存**：`storage.local` 继续保存 `memories`／`memoryAssets`／`collections`，所有界面照旧同步读取；缓存是从文件夹派生的，不是第二份真相。
- **写入**：Service Worker 监听 `storage.onChanged`（记忆、合集、图片），600ms 防抖后整库写盘。逐槽比较字节长度，只重写变化过的图片，并删除不再被引用的图片文件。写操作在模块内串行，避免两次保存交错。
- **读取**：每次页面动作时（节流 6 秒）比较 `memory-clip.json` 的 `lastModified` 与上次写入时间；不一致说明有人在浏览器外改过，按文件夹内容整体替换缓存。于是删条目、改备注都能从文件夹回流。
- **权限**：目录句柄存在扩展的 IndexedDB（`handles` 库），SW 与页面共用。浏览器重启后权限通常降为 `prompt`，设置页会出现「重新授权」，授权后立即补写一次。
- **首次连接**：选中的文件夹里已有记忆时先弹窗确认，未确认前 `pending` 为真，任何自动写入都会被拒绝，避免用浏览器内容覆盖未知数据。空文件夹直接写入当前记忆。
- **导出/导入不变**：导出仍生成原 `memory-space-backup`（内嵌图片、可选密码）；导入写入缓存后由 `storage.onChanged` 自动同步进文件夹。

## 代码

- 新增 `extension/folder.js`：句柄与状态（IndexedDB）、权限、写库、读库、采用外部修改、连接/更换/取消更换。
- 新增 `extension/folder-settings.js`：设置页「数据存储路径」一行——左侧标题与提示，右侧文件夹名和唯一一个随状态变化的按钮（选择文件夹 / 更换 / 重新授权）。
- `extension/settings.html`：数据与备份里新增「数据存储路径」分组（在「本地数据」之后，标题与「导出记忆」同级同为 `.settings-subhead`）；导入密码弹窗的类名统一为 `.settings-dialog`，新增文件夹确认弹窗。
- `extension/background.js`：`importScripts` 增加 `folder.js`；`FOLDER_STATUS/WRITE/SYNC/DISCONNECT` 四个消息（仅限设置页）；`storage.onChanged` 触发防抖写入；`onStartup` 触发一次外部修改检查；每条消息顺带做一次节流检查。
- `extension/settings.css`：`.settings-dialog*` 通用弹窗样式；`.folder-row`／`.folder-target`／`.folder-path` 负责“左标题右路径按钮”的一行布局，窄屏换行。
- `tools/package.py`：PC 列表加入 `folder.js`、`folder-settings.js`；手机版列表不变。
- `tests/build_settings_fixture.py`：fixture 资产列表加入这两个脚本，设置页回归能加载到新模块。
- `tests/folder.test.cjs`：Node 单测（见下）。

## 验证

- **`node tests/folder.test.cjs` 3/3 通过**：空文件夹首次写入生成 `memory-clip.json` 与图片文件、清单里不含 `data:image`、资源路径为 `images/one-previewImage.png`；内容未变时重写图片数为 0；外部改清单后被采用且图片还原为 data URL；采用后再写回文件夹；权限降级阻止写入与读取并返回 `permission`；删除记忆后对应图片文件被清理；断开后拒绝写入；文件夹已有内容时 `pending` 阻止写入直到确认；更换到另一个文件夹再取消时恢复原来的文件夹与状态。
- **设置页 fixture**：同目录有并行会话在改「模型」分类与设置页测试，本轮跑到的失败断言都在其音效/模型路径（`sound save overwrote other records` 等），不在文件夹路径；新增脚本在 fixture 中加载无异常，`FOLDER_STATUS` 已由 `tests/settings-mock.js` 返回 `{connected:false}`。
- **静态**：`settings.html` 无内联脚本、无内联事件；`manifest.json` 权限未变（`storage`／`tabs`／`activeTab`），本地文件夹不需要新权限；`folder.js` 由 `importScripts` 在 SW 内加载，由 `<script>` 在设置页加载。

## 边界与未验证

- **只在电脑端**。手机版 `extension-mi-phone` 未改，也没有这个入口；Safari 没有 File System Access API，同样没有。
- **未在真实扩展里点过目录选择器**。fixture 的 IndexedDB 在无头虚拟时钟下不回调，所以写库逻辑用 Node 单测验证，真实 Edge 中的选择、写入、重启后重新授权仍需手动验证。
- **依赖 worker 里的 File System Access**：句柄来自页面，写入发生在 Service Worker。Edge/Chromium 111+ 才把该 API 暴露给 worker；更旧的内核写入会失败并在设置页报错。
- **整库重写**：每次变更都重写清单；正文 JSON 在几十条时是几百 KB，记忆量很大时需要改成增量写入。
- **明文**：文件夹里是明文 JSON 与图片（这是选定的形态），拿得到磁盘的人能看到全部内容。
- **并发写**：扩展与外部编辑器同时改同一份清单时以最后写入者为准，没有锁。
- **文件夹被移动/删除**：写入报错并在设置页提示，浏览器缓存不受影响。
- **没有“断开”入口**：按设计只保留一个随状态变化的按钮（选择文件夹 / 更换 / 重新授权）。想回到“只存浏览器”目前只能再选一个空文件夹或清理扩展数据；需要的话可以在这一行加一个次级链接。

## 产物

源码：`../extension`。本轮未单独升版本号、未打 ZIP（版本号与发版由并行会话的「模型」改动维护）。
