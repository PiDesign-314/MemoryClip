# 0.6.0 本地记忆、迁移和服务预设（2026-11-28）

## 实现与数据边界

- 核心文案“记忆，只在本地”，删除“只记住你选择的内容”的所有 HTML 展示位置。设置页标题 24px、选项/正文/描述 15px，以 600/400 字重、主次色与留白区分层级；主页面标题独立保留展示字号。
- 保留小米规范支持的 storage.local，不擅自依赖未验证的 IndexedDB。storageVersion=2，memories 保存文字元数据，memoryAssets 按记忆 ID 保存图片；读取时兼容旧版内嵌图片。升级事件及后续记忆写入会整理存储，删除时清理对应图片。详情订阅也读取完整本地资源，避免分离后的图片在保存备注时消失。
- 查看记忆不加载远程图片/图标。明确收藏时尝试本地截图和压缩，并缓存允许来源的原图/图标；仅同源或小红书 CDN、HTTPS、无凭据请求，限制 MIME/下载体积/时间。ICO/SVG 图标在内容脚本中转换为本地 PNG。旧数据仅有远程图时保留占位；不扫描历史页面补图。
- 备份为 version=1 的 JSON；包含记忆、已存图片、正文、摘要、备注与合集，白名单序列化，不携带 API Key/AI 设置或远程预览资源。默认密码加密，PBKDF2-SHA256 210000 次派生、随机 16 字节盐、AES-GCM 256 位、随机 12 字节 IV；密码不持久化。用户可主动关闭加密导出明文，下载不可用时提供文本替代。
- 导入先校验和预览再确认，默认合并，重复项保留本机正文/备注，补齐本地图片并合并合集。新导入记录重建 ID/合集关系，重新导入不重复。导入写入与其他记忆操作共用本地队列；失败尝试恢复原数据。仅设置页能调用整库迁移消息。文件上限 40MB，最多 10000 条记忆/1000 个合集，仍受浏览器存储配额限制。
- 记忆库没有云端数据库；启用云端 AI 后仍会向用户配置的服务发送待分析内容，界面明确提示。备份加密不代表本机存储已额外加密。

## 服务预设来源

采用已有 Chat Completions 协议，可编辑模型和完整 URL；切换服务清空 Key 并取消启用，修改地址跨主机时也要求重新填写 Key。

- [DeepSeek 官方接入](https://api-docs.deepseek.com/)：OpenAI 兼容地址与 deepseek-flash 示例。
- [阿里云百炼官方兼容说明](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions/)：通义预设提示经典北京地址，需按控制台地域/工作空间修改，模型可编辑。
- [Kimi 官方快速开始](https://platform.kimi.com/docs/get-api-key)：中国站地址与 kimi-k3.1-pro 示例。
- [智谱官方 OpenAI 兼容说明](https://docs.bigmodel.cn/cn/guide/develop/openai/introduction)：标准 v4 地址与 glm-5.3 示例。
- [OpenAI 官方模型页](https://developers.openai.com/api/docs/models/gpt-4.1-mini)：gpt-4.1-mini 支持 Chat Completions。
- [Gemini 官方兼容说明](https://aistudio.google.com/docs/openai)：兼容入口与 gemini-4-hydrogen 示例。

预设不保证账号额度、地域、可用模型或图像能力；没有使用用户 Key 进行真实付费 API 测试。

## 已执行验证

- Node 47 项：旧记录兼容、图片分离/删除、备份敏感配置排除、加密往返/错密码/篡改、版本与来源校验、跨设备 ID 映射、重复合并/备注保护、迁移和新增并发、失败保护，以及原有收藏、取消、音效、导出等回归。
- Edge 158.0.4370.45，本地合成页面共 114 项：设置 22、有图详情 18、旧记录 13、列表 12、弹窗 12、小红书 DOM 20、截图/图标压缩 6、Markdown 6、PDF 交互 5。设置页实际走 File/DataTransfer、Blob 文件内容、明文导入合并、加密导出、错密码阻止、正确密码预览；拦截文件落盘，不操作用户下载目录。原生 WebCrypto 需要实际 CPU 时间，测试等待给虚拟时钟增加 CPU 调度后通过，并未替换加密算法。
- 375px 设置与列表无横向溢出。已查看 updated-060-settings.png、updated-060-settings-375.png、updated-060-library.png。
- StyleKit apple-style 静态类检查通过，并进行字体层级与实际截图检查。全部生产 JS 语法、MV3、原权限、外部脚本、资源引用、16/48/128 PNG、ZIP 根目录和源码一致性检查通过；ZIP 仅含 35 个运行文件。

## 未验证与更新

没有在用户真实配置上执行升级整理、跨两台真实设备迁移或真实站点/付费 API 全流程。测试数据为合成内容，浏览器存储与后台部分采用 mock；加密算法分别在 Node WebCrypto 和 Edge 原生 WebCrypto 验证。小米目标 unknown，手机/Pad 与 Safari 未实机验证，不能宣称小米验收通过。旧版只有远程地址的图片无法脱机追溯还原；本地容量有限，应保留设备外备份。

Edge 重新加载原 extension 目录，确认 0.6.0，刷新记忆空间/设置/目标网页。不要卸载扩展，以保留本地数据。

安装包：../dist/memory-space-extension-v0.6.0.zip。
