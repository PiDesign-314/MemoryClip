// Audio playback itself is covered separately; this fixture checks settings UI.
MemorySound.createPlayer=()=>({prime(){},play:async options=>{settingsMock.previews.push(options.preview);return true;}});
