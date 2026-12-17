# 0.9.49 顶栏磨砂半透明（全站统一）

## 目标与结果

- 五处页面顶栏改为同一条磨砂配方：记忆夹首页、设置、记忆详情，以及手机版的分享页与「问一问」对话页。
- 配方集中在 `ui.css` 的 `.frosted-bar` 与三个变量 `--chrome-bg` / `--chrome-line` / `--chrome-blur`；各页面只保留 `sticky`、高度与安全区内边距。
- 手机版按各自页面画布染色（首页 `rgba(241,243,246,.82)`，详情与对话 `rgba(237,242,248,.84)`），效果一致又不会在白底页面上硬刷一层白。
- 版本 0.9.49（`extension` 与 `extension-mi-phone` 同步）。

## 统一前的问题

同一产品里四套写法，透明度和模糊半径都不一致：

| 顶栏 | 改动前 |
| --- | --- |
| 首页 `.topbar`（电脑） | `rgba(255,255,255,.82)` + `blur(20px)`，无 `saturate`、无 `-webkit-` |
| 设置 `.settings-header` | `rgba(255,255,255,.82)` + `saturate(180%) blur(20px)` |
| 详情 `.detail-topbar`（电脑） | `rgba(255,255,255,.94)`，后面又被一条 `rgba(255,255,255,.8)` + `blur(20px)` 覆盖 |
| 首页 `.topbar`（手机） | `#f1f3f6f5` + `blur(16px)` |
| 详情 `.detail-topbar`（手机） | `#f5f9fdec` + `blur(14px)` |
| 分享 `.share-header`（手机） | `rgba(245,245,247,.96)`，没有模糊 |
| 对话 `.dialogue-top`（手机） | 纯色 `#f5f9fd`，没有模糊 |

## 实现

1. **共享配方**（`ui.css`，两端同步）：

   ```css
   :root{--chrome-bg:rgba(255,255,255,.78);--chrome-line:rgba(0,0,0,.07);
         --chrome-blur:blur(20px) saturate(180%)}
   .frosted-bar{background:var(--chrome-bg);border-bottom:1px solid var(--chrome-line);
                -webkit-backdrop-filter:var(--chrome-blur);backdrop-filter:var(--chrome-blur)}
   @supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){
     .frosted-bar{background:rgba(255,255,255,.97);border-bottom-color:var(--line)}
   }
   ```

2. **页面只声明布局**：8 个页面文件的顶栏加 `frosted-bar`；`library.css`、`settings.css`、`detail.css`、`share.css`、`memory-dialogue.css` 里原来的 `background` / `backdrop-filter` / `border-bottom` 删除，`position:sticky`、`top`、`z-index`、`height`、`padding-top: env(safe-area-inset-top)` 保留。`detail.css` 里那条后置覆盖 `background:rgba(255,255,255,.8)` 一并删除，避免再次出现两套值。
3. **按画布染色**：手机版首页 `--chrome-bg: rgba(241,243,246,.82)`，手机版详情与对话 `--chrome-bg: rgba(237,242,248,.84)`；电脑版使用默认白。
4. **不改层级**：`z-index` 保持各页原值（首页 5、设置 10、详情 5/10、分享 2），没有动到对话面板 `.memory-chat`（8）、选择栏（20）等浮层的相对顺序。
5. **测试脚手架**：`tests/library-fixture.js` 与 `tests/settings-mock.js` 增加 `?scroll=` 预览参数，便于对滚动后的顶栏截图。

## 验证

- **Node 99/99**；**设置 fixture 42/42**；**列表 65/65**；**详情 23/13/1**；**popup 12/12**、**xhs 24**、**favorite 18**、**feedback 3**；375px 设置与列表均为 `375/375`。
- **计算样式探针**（列表页 `scrollY=220`）：`barRectTop=0`（sticky 仍生效）、`backgroundColor=rgba(255, 255, 255, 0.78)`、`backdropFilter=blur(20px) saturate(1.8)`、`borderBottom=1px rgba(0, 0, 0, 0.07)`。
- **截图**：`tests/updated-0949-topbar-library.png`（标题从顶栏下方穿过、被磨砂模糊）、`tests/updated-0949-topbar-settings.png`、`tests/updated-0949-topbar-phone.png`、`tests/updated-0949-topbar-recipe.png`（同配方「有/无 backdrop-filter」对照，证明模糊真实生效）。
- **降级**：不支持 `backdrop-filter` 的内核走 `@supports not` 分支，回落为 `rgba(255,255,255,.97)`，文字对比度不受影响。
- **打包**：`dist/pc/memory-clip-extension-v0.9.49.zip`（180,137 字节）、`dist/phone/memory-clip-mi-phone-v0.9.49.zip`（203,896 字节），ZIP 根目录含 `manifest.json`。

## 已知限制与偏差

- `export.html` 的 `.export-controls` 是打印预览工具条（非 `sticky`，且打印时整体隐藏），popup 的 `.popup-header` 是弹窗内标题行：两者不属于页面顶栏，本次未改。若要求「每个条形区域都磨砂」，需另行确认（导出页磨砂会影响打印前预览的可读性）。
- 手机版分享页与对话页没有浏览器 fixture，按「同一 class + 同一 token」静态核对（分享页用默认白，对话页用 `#edf2f8` 染色）。
- `background-color-mix` 等更优雅的染色方式未采用，改用显式 `-bg` 变量，避免依赖较新的 `color-mix` 支持。
- 未在小米浏览器实机与 Safari 上验证 `backdrop-filter` 的实际表现；Safari 走 `-webkit-backdrop-filter` 前缀（已同时声明）。
- headless 截图对「已滚动页面」的 sticky 合成有偏差（顶栏会被画在文档位置），因此滚动态截图用 iframe 承载真实滚动，避免误判为布局问题。
- 小米手机/Pad 实机仍未验证，目标端仍未确认。

## 产物

- 源码：`../extension`、`../extension-mi-phone`
- 安装包：`../dist/pc/memory-clip-extension-v0.9.49.zip`、`../dist/phone/memory-clip-mi-phone-v0.9.49.zip`
- 回滚：上一版（0.9.48）安装包仍在 `../dist/pc/memory-clip-extension-v0.9.48.zip`、`../dist/phone/memory-clip-mi-phone-v0.9.48.zip`。
