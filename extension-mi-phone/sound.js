/* Local success audio shared by content scripts, popup and settings. */
(() => {
  const defaults = { enabled: true, sound: 'shutter', volume: 0.6 };
  const sounds = { shutter: { name: '卡擦', file: 'audio/shutter.mp3' },
    bottle: { name: '开瓶', file: 'audio/bottle.mp3' } };
  function normalize(value = {}) {
    value = value && typeof value === 'object' ? value : {};
    return { enabled: typeof value.enabled === 'boolean' ? value.enabled : defaults.enabled,
      sound: Object.hasOwn(sounds, value.sound) ? value.sound : defaults.sound,
      volume: typeof value.volume === 'number' && Number.isFinite(value.volume)
        ? Math.min(1, Math.max(0, value.volume)) : defaults.volume };
  }
  function createPlayer() {
    const api = globalThis.chrome || globalThis.browser;
    let config = normalize(), context, source, generation = 0;
    const raw = new Map(), decoded = new Map();
    const ready = new Promise(resolve => {
      try {
        if (!api?.storage?.local?.get) { resolve(); return; }
        api.storage.local.get('soundSettings', data => {
          const error = globalThis.chrome?.runtime?.lastError;
          if (!error) config = normalize(data?.soundSettings);
          resolve();
        });
      } catch { resolve(); }
    });
    function stop() {
      generation++;
      try { source?.stop(); } catch {}
      source = null;
    }
    api?.storage?.onChanged?.addListener((changes, area) => {
      if (area === 'local' && changes.soundSettings) {
        config = normalize(changes.soundSettings.newValue);
        stop();
      }
    });
    function asset(id) {
      if (!raw.has(id)) {
        const pending = fetch(api.runtime.getURL(sounds[id].file)).then(response => {
          if (!response.ok) throw Error('音效资源读取失败');
          return response.arrayBuffer();
        }).catch(error => { raw.delete(id); throw error; });
        raw.set(id, pending);
      }
      return raw.get(id);
    }
    function buffer(id) {
      if (!decoded.has(id)) {
        const pending = asset(id).then(bytes => context.decodeAudioData(bytes.slice(0)))
          .catch(error => { decoded.delete(id); throw error; });
        decoded.set(id, pending);
      }
      return decoded.get(id);
    }
    function prime() {
      try {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Audio) return;
        context ||= new Audio();
        // Call resume synchronously inside the user's gesture, before storage or
        // network awaits. Never queue a sound to surprise the next gesture.
        if (context.state === 'suspended') context.resume().catch(() => {});
        ready.then(() => config.enabled ? buffer(config.sound) : null).catch(() => {});
      } catch {}
    }
    async function play(options = {}) {
      prime();
      await ready;
      const selected = options.preview ? normalize({ ...options.preview, enabled: true }) : config;
      if (!selected.enabled || selected.volume === 0 || !context || context.state !== 'running') return false;
      stop();
      const token = generation;
      try {
        const audioBuffer = await buffer(selected.sound);
        if (token !== generation || context.state !== 'running') return false;
        const gain = context.createGain();
        gain.gain.value = selected.volume;
        source = context.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(gain); gain.connect(context.destination);
        source.start();
        return true;
      } catch { return false; }
    }
    // Cache only local bytes before the first gesture; audio is never played here.
    ready.then(() => config.enabled ? asset(config.sound) : null).catch(() => {});
    return { prime, play, stop };
  }
  globalThis.MemorySound = { defaults, sounds, normalize, createPlayer };
})();
