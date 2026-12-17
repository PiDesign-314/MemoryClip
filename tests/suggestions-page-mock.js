globalThis.chrome = {
  runtime: {
    getURL: path => path,
    sendMessage: (_message, callback) => callback?.({ ok: false, error: "preview" })
  },
  storage: {
    local: {
      get: (_keys, callback) => callback?.({}),
      set: (_value, callback) => callback?.()
    },
    onChanged: { addListener() {} }
  }
};
