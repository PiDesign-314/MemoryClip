/* Official Chat Completions examples checked 2026-11-28; all remain editable. */
globalThis.MemoryProviders=[
  {id:'custom',name:'自定义服务',endpoint:'',model:'',docs:'',hint:'填写 OpenAI 兼容的 Chat Completions 完整地址（手机端建议填写 HTTPS 地址）。'},
  {id:'deepseek',name:'DeepSeek',endpoint:'https://api.deepseek.com/chat/completions',model:'deepseek-flash',docs:'https://api-docs.deepseek.com/',hint:'使用 DeepSeek 开放平台 API Key。'},
  {id:'qwen',name:'阿里云百炼 · 通义千问',endpoint:'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',model:'qwen-plus',docs:'https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions/',hint:'经典北京地域地址；请按控制台的地域、工作空间地址和模型权限调整。'},
  {id:'kimi',name:'月之暗面 · Kimi',endpoint:'https://api.moonshot.cn/v1/chat/completions',model:'kimi-k3.1-pro',docs:'https://platform.kimi.com/docs/get-api-key',hint:'中国站 API Key；模型名称可按账号权限修改。'},
  {id:'glm',name:'智谱 · GLM',endpoint:'https://open.bigmodel.cn/api/paas/v4/chat/completions',model:'glm-5.3',docs:'https://docs.bigmodel.cn/cn/guide/develop/openai/introduction',hint:'使用智谱开放平台 API Key。'},
  {id:'openai',name:'OpenAI',endpoint:'https://api.openai.com/v1/chat/completions',model:'gpt-4.1-mini',docs:'https://developers.openai.com/api/docs/models/gpt-4.1-mini',hint:'使用 OpenAI API Key；ChatGPT 订阅不等于 API 额度。'},
  {id:'gemini',name:'Google · Gemini',endpoint:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',model:'gemini-4-hydrogen',docs:'https://aistudio.google.com/docs/openai',hint:'使用 Gemini API 的 OpenAI 兼容接口；按账号可用模型调整。'},
  {id:'local',name:'本地 / 局域网网关',endpoint:'http://localhost:11434/v1/chat/completions',model:'',docs:'',hint:'手机浏览器上的 localhost 指向手机本身；若需连接电脑上的 AI 服务，请改填已部署的 HTTPS 网关地址。'}
];
