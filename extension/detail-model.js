/* Local presentation helpers; never request remote resources. */
(() => {
  const scriptUrl = typeof document !== 'undefined' ? document.currentScript?.src : null;
  const assetUrl = path => scriptUrl ? new URL(path,scriptUrl).href : path;
  const platforms = [
    { id: 'xiaohongshu', name: '小红书', domains: ['xiaohongshu.com', 'xhslink.com'] },
    { id: 'bilibili', name: '哔哩哔哩', domains: ['bilibili.com', 'b23.tv'] },
    { id: 'zhihu', name: '知乎', domains: ['zhihu.com'] },
    { id: 'csdn', name: 'CSDN', domains: ['csdn.net'] },
    { id: 'douyin', name: '抖音', domains: ['douyin.com'] },
    { id: 'weibo', name: '微博', domains: ['weibo.com', 'weibo.cn'] }
  ];
  const mediaIcons = {
    video: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" stroke-width="1.6"/><path d="m10 9 5 3-5 3z" fill="currentColor"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" stroke-width="1.6"/><circle cx="8.5" cy="10" r="1.5" stroke="currentColor" stroke-width="1.4"/><path d="m5 17 4.5-4.5L13 16l2.5-2.5L19 17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    page: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="3" stroke="currentColor" stroke-width="1.6"/><path d="M3 9.5h18M7 7h.1M10 7h.1M7 13h10M7 16h6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
  };
  // What the link itself is, for records saved before mediaKind existed: a
  // video page gets the play icon, a picture-led post the picture icon. Only a
  // plain article page keeps the globe.
  function inferMediaKind(value) {
    let url;
    try { url = new URL(value); } catch { return 'page'; }
    if (!/^https?:$/.test(url.protocol)) return 'page';
    const host = url.hostname.replace(/^www\./,'').toLowerCase(), path = url.pathname;
    if (host === 'bilibili.com' || host.endsWith('.bilibili.com'))
      return /^\/(?:video|bangumi\/play|list|festival|medialist|blackboard|cheese\/play)\//.test(path) ? 'video' : 'page';
    if (host === 'youtu.be') return 'video';
    if (/(?:^|\.)(?:youtube|vimeo|douyin|ixigua|youku|iqiyi|qq|acfun)\.com$/.test(host))
      return /^\/(?:video|watch|shorts|embed|play|bangumi\/play)\//.test(path) ? 'video' : 'page';
    if (host === 'xiaohongshu.com' || host.endsWith('.xiaohongshu.com'))
      return /^\/(?:explore|discovery\/item|video)\//.test(path) ? 'image' : 'page';
    return 'page';
  }
  function mediaKind(memory) {
    if (!memory) return 'page';
    if (memory.type === 'region') return 'image';
    if (memory.mediaKind === 'video' || memory.mediaKind === 'image') return memory.mediaKind;
    // A stored "page" may simply predate per-page detection, so the link wins.
    return inferMediaKind(memory.url);
  }
  function mediaLabel(value) { return { video: '视频', image: '图片', page: '网页' }[value] || '网页'; }
  function mediaIcon(value) { return mediaIcons[value] || mediaIcons.page; }
  function sourceUrl(value) {
    try { const url = new URL(value); return /^https?:$/.test(url.protocol) ? url.href : ''; } catch { return ''; }
  }
  function image(value) {
    return typeof value === 'string' && value.length <= 6000000 &&
      /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : '';
  }
  function preview(memory) {
    const local = image(memory.previewImage) || image(memory.image);
    if (local) return local;
    return '';
  }
  // Page memories only show the source cover, never a viewport screenshot.
  // Older records saved as screenshots ("capture" or no origin) stay available
  // through an explicit "view screenshot" action instead of the hero.
  function previewKind(memory) {
    if (!memory || !preview(memory)) return memory && memory.type === 'region' ? 'none' : 'link';
    if (memory.type === 'region') return 'region';
    return ['cover', 'source-image', 'uploaded'].includes(memory.previewOrigin) ? 'cover' : 'snapshot';
  }
  function cover(memory) {
    const kind = previewKind(memory);
    return kind === 'cover' || kind === 'region' ? preview(memory) : '';
  }
  function sourceIdentity(value, savedIcon) {
    const source = sourceUrl(value);
    const host = source ? new URL(source).hostname.replace(/^www\./, '').replace(/\.$/, '') : '';
    const platform = platforms.find(item => item.domains.some(domain => host === domain || host.endsWith('.' + domain)));
    const site = host.endsWith('.reactbits.dev') ? 'reactbits.dev' : host;
    const icon = image(savedIcon);
    return {
      key: platform ? 'platform:' + platform.id : 'host:' + site,
      name: platform?.name || site || '未知来源',
      host,
      icon: platform ? assetUrl('icons/sites/' + platform.id + '.png')
        : host && icon && icon.length <= 90000 ? icon : assetUrl('icons/sites/website.svg')
    };
  }
  function cachedSources(memories) {
    const byHost = new Map();
    const byGroup = new Map();
    const fallback = sourceIdentity('').icon;
    for (const memory of memories) {
      if (!memory.sourceIcon) continue;
      const source = sourceIdentity(memory.url, memory.sourceIcon);
      if (source.icon === fallback) continue;
      if (!byHost.has(source.host)) byHost.set(source.host, source.icon);
      if (!byGroup.has(source.key)) byGroup.set(source.key, source.icon);
    }
    return memory => {
      const source = sourceIdentity(memory.url, memory.sourceIcon);
      if (source.icon === fallback) source.icon = byHost.get(source.host) || byGroup.get(source.key) || fallback;
      return source;
    };
  }
  function timestamp(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '未知时间' : new Intl.DateTimeFormat('zh-CN', {
      year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false
    }).format(date);
  }
  function terms(value) {
    const result = new Set();
    const text = String(value || '').toLowerCase().slice(0, 3000);
    for (const word of text.match(/[a-z0-9][a-z0-9+-]{1,30}/g) || []) result.add(word);
    const stop = new Set(['内容','收藏','记忆','页面','网页','一个','我们','这个','可以','分享','通过','进行']);
    for (const run of text.match(/[\u3400-\u9fff]{2,}/g) || []) {
      for (let i=0;i<run.length-1;i++) { const word=run.slice(i,i+2); if (!stop.has(word)) result.add(word); }
    }
    return result;
  }
  function related(current, memories, collections = [], limit = Infinity) {
    const tags = new Set((current.tags || []).map(t => String(t).toLowerCase()));
    const words = terms([current.title,current.summary].filter(Boolean).join(' '));
    const currentUrl = sourceUrl(current.url);
    const currentSource = sourceIdentity(currentUrl);
    return memories.filter(m => m.id !== current.id).map(memory => {
      const sharedTags = (memory.tags || []).filter(t => tags.has(String(t).toLowerCase()));
      const sharedCollections = (memory.collectionIds || []).filter(id => (current.collectionIds || []).includes(id));
      const sharedWords = [...terms([memory.title,memory.summary].filter(Boolean).join(' '))].filter(t => words.has(t)).length;
      const samePage = currentUrl && currentUrl === sourceUrl(memory.url);
      const similarSite = currentSource.host && !currentSource.key.startsWith('platform:') &&
        currentSource.key === sourceIdentity(memory.url).key && sharedWords >= 2;
      const score = sharedTags.length * 6 + sharedCollections.length * 4 +
        (sharedWords >= 2 ? Math.min(sharedWords, 12) * .4 : 0) + (samePage ? 2 : 0) + (similarSite ? 1 : 0);
      const collection = collections.find(c => c.id === sharedCollections[0]);
      const reason = sharedTags.length ? '共同标签 · ' + sharedTags[0] : collection ? '同一合集 · ' + collection.name : samePage ? '来自同一网页' : '内容主题相近';
      return { memory, reason, score };
    }).filter(item => item.score > 0).sort((a,b) => b.score-a.score ||
      (Date.parse(b.memory.createdAt)||0)-(Date.parse(a.memory.createdAt)||0) || String(a.memory.id).localeCompare(String(b.memory.id))).slice(0,limit);
  }
  const escape = value => String(value || '').replace(/\\/g,'\\\\').replace(/[\`*_{}\[\]<>#!|]/g,'\\$&');
  function markdown(memory, collections = [], options = {}) {
    const url = sourceUrl(memory.url).replace(/[()<>\s]/g, encodeURIComponent);
    const parts = ['# ' + escape(memory.title), '', '> 来源：' + (url ? '[' + escape(memory.site || new URL(url).hostname) + '](' + url + ')' : '无有效链接'),
      '> 保存时间：' + timestamp(memory.createdAt), '', '## 内容摘要', '', escape(memory.summary || '暂无摘要。')];
    if (memory.analysisSections?.length) {
      for (const section of normalizeAnalysisSections(memory.analysisSections)) {
        parts.push('', '### ' + (section.time ? section.time + ' ' : '') + escape(section.title), '');
        for (const point of section.points) {
          parts.push('- ' + (point.label ? '**' + escape(point.label) + '**：' : '') + escape(point.text));
        }
      }
    }
    parts.push('', '## 保存的内容', '', escape(memory.content || '这条记忆没有保存文字内容。'));
    if (memory.tags?.length) parts.push('', '## 标签', '', memory.tags.map(escape).join('、'));
    const names = collections.filter(c => (memory.collectionIds || []).includes(c.id)).map(c => c.name);
    if (names.length) parts.push('', '## 合集', '', names.map(escape).join('、'));
    if (options.includeNote && memory.note) parts.push('', '## 个人备注', '', escape(memory.note));
    const picture = preview(memory);
    if (options.includeImage && picture) parts.push('', '## 内容预览', '', '![内容预览](' + picture.replace(/[()<>\s]/g,encodeURIComponent) + ')');
    return parts.join('\n') + '\n';
  }
  function filename(title) {
    let value = String(title || '记忆').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim().slice(0,80).replace(/[. ]+$/,'');
    if (!value) value = '记忆';
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value)) value = '_' + value;
    return value + '.md';
  }
  globalThis.MemoryDetail = { sourceUrl, sourceIdentity, cachedSources, image, preview, previewKind, cover, inferMediaKind, mediaKind, mediaLabel, mediaIcon, timestamp, related, markdown, filename };
})();
