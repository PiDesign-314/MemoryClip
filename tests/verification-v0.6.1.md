# 0.6.1 来源网页图标

来源使用本地网站图标：小红书、知乎、抖音的 favicon 从各自官方网站 /favicon.ico 下载，转换为 PNG 后随扩展打包；其余站点优先本地缓存图片，缺失或失败显示网页地球图标，不再用箭头。已查看三个打包 PNG 以及 source-icon-061-closeup.png，小红书旧记忆无需重新收藏。未通过视觉核对的网站资源未打包。

本轮 Node 内容/详情模型 11 项、Edge 本地合成详情 18 项与列表 12 项通过。资源解析在加载脚本时确定，fixture 与扩展页均指向本地文件，无查看时联网。HTML/JS、MV3、原权限、16/48/128 PNG 和 ZIP 源码一致性检查通过；ZIP 39 个运行文件。

目标小米端 unknown，手机/Pad 与 Safari 未实机验证。Edge 重新加载原目录确认 0.6.1，再刷新记忆空间和详情即可。

图标来源：https://www.xiaohongshu.com/favicon.ico、https://www.zhihu.com/favicon.ico、https://www.douyin.com/favicon.ico。版权与商标归原站所有，仅用于来源识别。

产物：../dist/memory-space-extension-v0.6.1.zip。
