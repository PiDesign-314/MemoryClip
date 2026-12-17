globalThis.chrome={runtime:{onMessage:{addListener:listener=>globalThis.previewListener=listener}},storage:{local:{get:(_keys,callback)=>callback({})},onChanged:{addListener(){}}}};
