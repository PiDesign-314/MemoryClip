/* Official Chat Completions examples checked 2026-11-28; all remain editable. */
globalThis.MemoryProviders=[
  {id:'custom',name:'自定义服务',endpoint:'',model:'',docs:'',hint:'填写 OpenAI 兼容的 Chat Completions 完整地址。'},
  {id:'codex-local',name:'Codex 本机（免 API Key）',endpoint:'http://127.0.0.1:18731/v1/chat/completions',model:'codex',docs:'',hint:'调用本机已登录的 Codex（需在本机运行 tools/chat_bridge.py 或 tools/start_chat_bridge.bat），API Key 可留空。'},
  {id:'dsh-local',name:'DSH 本机（免 API Key）',endpoint:'http://127.0.0.1:18731/v1/chat/completions',model:'deepseek-harness',docs:'',hint:'调用本机已登录的 DeepSeek Harness / DSH（需在本机运行 tools/chat_bridge.py 或 tools/start_chat_bridge.bat），API Key 可留空。'},
  {id:'local',name:'本地模型（Ollama / LM Studio）',endpoint:'http://localhost:11434/v1/chat/completions',model:'',docs:'',hint:'使用本地 OpenAI 兼容服务。地址支持 http://localhost 或 http://127.0.0.1，API Key 可留空；模型名称请填本地已下载的模型。'},
  {id:'deepseek',name:'DeepSeek',endpoint:'https://api.deepseek.com/chat/completions',model:'deepseek-flash',docs:'https://api-docs.deepseek.com/',hint:'使用 DeepSeek 开放平台 API Key。'},
  {id:'qwen',name:'阿里云百炼 · 通义千问',endpoint:'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',model:'qwen-plus',docs:'https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions/',hint:'经典北京地域地址；请按控制台的地域、工作空间地址和模型权限调整。'},
  {id:'kimi',name:'月之暗面 · Kimi',endpoint:'https://api.moonshot.cn/v1/chat/completions',model:'kimi-k3.1-pro',docs:'https://platform.kimi.com/docs/get-api-key',hint:'中国站 API Key；模型名称可按账号权限修改。'},
  {id:'glm',name:'智谱 · GLM',endpoint:'https://open.bigmodel.cn/api/paas/v4/chat/completions',model:'glm-5.3',docs:'https://docs.bigmodel.cn/cn/guide/develop/openai/introduction',hint:'使用智谱开放平台 API Key。'},
  {id:'openai',name:'OpenAI',endpoint:'https://api.openai.com/v1/chat/completions',model:'gpt-4.1-mini',docs:'https://developers.openai.com/api/docs/models/gpt-4.1-mini',hint:'使用 OpenAI API Key；ChatGPT 订阅不等于 API 额度。'},
  {id:'gemini',name:'Google · Gemini',endpoint:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',model:'gemini-4-hydrogen',docs:'https://aistudio.google.com/docs/openai',hint:'使用 Gemini API 的 OpenAI 兼容接口；按账号可用模型调整。'}
];
