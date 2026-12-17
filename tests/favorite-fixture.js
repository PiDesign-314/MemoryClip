/* Local DOM fixtures only; never contacts Bilibili, Zhihu, CSDN or a real account. */
(async () => {
  const fixture = document.getElementById('fixture');
  const results = [];
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  let stop = () => {};

  function mount({ href, html, ignored, sync = false, timeoutMs = 120, settleMs = 12 }) {
    stop();
    stop = () => {};
    fixture.innerHTML = html;
    let handler = null;
    const saved = [], removed = [], notices = [], feedback = [];
    const loc = { hostname: new URL(href).hostname, href };
    const doc = {
      body: document.body,
      documentElement: document.documentElement,
      get title() { return document.title; },
      querySelector: selector => document.querySelector(selector),
      querySelectorAll: selector => document.querySelectorAll(selector),
      addEventListener: (type, fn) => { if (type === 'click') handler = fn; },
      removeEventListener: () => { handler = null; }
    };
    stop = MemoryFavorite.install({ doc, loc, ignored, settleMs, timeoutMs,
      shouldSyncUncollect: () => sync,
      save: async page => { saved.push(page); return { ok: true }; },
      remove: async page => { removed.push(page); return { ok: true, removed: 1 }; },
      feedback: kind => feedback.push(kind),
      notify: text => notices.push(text) });
    return { saved, removed, notices, feedback, loc,
      click: (target, trusted = true) => { if (handler) handler({ isTrusted: trusted, target }); } };
  }

  const BILIBILI = 'https://www.bilibili.com/video/BV1xx411c7mD';
  // Captured from the live page: the control label lives in title, the visible
  // text is a counter, and "collected" is the class "on" on the same div.
  const BILIBILI_HTML = `<h1 class="video-title">测试视频</h1><div class="desc-info-text">视频简介</div>
    <div id="arc_toolbar_report" class="video-toolbar-container">
      <div class="video-toolbar-left"><div class="video-toolbar-left-main">
        <div class="toolbar-left-item-wrap">
          <div title="点赞（Q）" class="video-like video-toolbar-left-item" id="like">
            <svg class="video-like-icon video-toolbar-item-icon"><path d="M0 0"></path></svg>
            <span class="video-like-info video-toolbar-item-text">1.2万</span>
          </div>
        </div>
        <div class="toolbar-left-item-wrap">
          <div title="收藏（E）" class="video-fav video-toolbar-left-item" id="fav">
            <svg class="video-fav-icon video-toolbar-item-icon"><path d="M0 0"></path></svg>
            <span class="video-fav-info video-toolbar-item-text">1.6万</span>
          </div>
        </div>
      </div></div>
    </div>`;
  const collected = id => document.getElementById(id).classList.add('on');
  const uncollected = id => document.getElementById(id).classList.remove('on');
  const toast = text => {
    const node = document.createElement('div');
    node.style.cssText = 'position:fixed;bottom:8px;left:8px;padding:4px 8px';
    node.textContent = text;
    document.body.append(node);
  };

  async function test(name, run) {
    try { await run(); results.push('PASS ' + name); }
    catch (error) { results.push('FAIL ' + name + ': ' + error.message); }
  }

  await test('B站：点击收藏并变为已收藏后保存视频', async () => {
    const t = mount({ href: BILIBILI, html: BILIBILI_HTML });
    t.click(document.querySelector('#fav span'));
    collected('fav');
    await delay(60);
    assert(t.saved.length === 1, 'missing or duplicate save');
    assert(t.saved[0].title === '测试视频', 'wrong title');
    assert(t.saved[0].content.includes('视频简介'), 'description missing');
    assert(t.saved[0].url === BILIBILI, 'wrong url');
    assert(t.feedback[0] === 'success', 'no local feedback');
  });

  await test('B站：title 文案变化时仍按 .video-fav 识别控件', async () => {
    const t = mount({ href: BILIBILI, html: BILIBILI_HTML.replace('title="收藏（E）"', 'data-label="fav"') });
    t.click(document.getElementById('fav'));
    collected('fav');
    await delay(60);
    assert(t.saved.length === 1, 'trusted selector regressed');
  });

  await test('B站：点击后只打开收藏夹面板、未选中时不保存', async () => {
    const t = mount({ href: BILIBILI, html: BILIBILI_HTML, timeoutMs: 80, settleMs: 5 });
    t.click(document.getElementById('fav'));
    await delay(120);
    assert(t.saved.length === 0, 'saved before the folder was chosen');
    assert(t.notices.some(text => text.includes('记住此页')), 'missing timeout notice');
  });

  await test('B站：点赞、投币等非收藏按钮不触发', async () => {    const t = mount({ href: BILIBILI, html: BILIBILI_HTML });
    t.click(document.querySelector('#like span'));
    document.getElementById('like').classList.add('on');
    await delay(60);
    assert(t.saved.length === 0, 'saved on like');
  });

  await test('合成点击不触发保存', async () => {
    const t = mount({ href: BILIBILI, html: BILIBILI_HTML });
    t.click(document.querySelector('#fav span'), false);
    collected('fav');
    await delay(60);
    assert(t.saved.length === 0, 'untrusted click saved');
  });

  await test('已经收藏的内容不重复保存', async () => {
    const t = mount({ href: BILIBILI, html: BILIBILI_HTML });
    collected('fav');
    t.click(document.querySelector('#fav span'));
    await delay(60);
    assert(t.saved.length === 0 && t.removed.length === 0, 'acted on collected item');
  });

  await test('开启同步后取消收藏移除对应记忆', async () => {
    const t = mount({ href: BILIBILI, html: BILIBILI_HTML, sync: true });
    collected('fav');
    t.click(document.querySelector('#fav span'));
    uncollected('fav');
    toast('取消收藏成功');
    await delay(60);
    assert(t.removed.length === 1, 'uncollect not synced');
    assert(t.feedback[0] === 'removed', 'no removed feedback');
  });

  await test('未开启同步时取消收藏不发请求', async () => {
    const t = mount({ href: BILIBILI, html: BILIBILI_HTML, sync: false });
    collected('fav');
    t.click(document.querySelector('#fav span'));
    uncollected('fav');
    toast('取消收藏成功');
    await delay(60);
    assert(t.removed.length === 0, 'removed while sync off');
  });

  await test('状态未变但有新成功提示时兜底保存', async () => {
    const t = mount({ href: BILIBILI, html: BILIBILI_HTML });
    t.click(document.querySelector('#fav span'));
    toast('收藏成功');
    await delay(60);
    assert(t.saved.length === 1, 'toast fallback missed');
  });

  await test('旧提示、失败提示与回滚都不保存', async () => {
    const t = mount({ href: BILIBILI, html: BILIBILI_HTML });
    toast('收藏成功');
    t.click(document.querySelector('#fav span'));
    toast('请先登录');
    await delay(80);
    assert(t.saved.length === 0, 'saved on failure toast');
    assert(t.notices.some(text => text.includes('没有完成收藏')), 'missing failure notice');
    const u = mount({ href: BILIBILI, html: BILIBILI_HTML });
    u.click(document.querySelector('#fav span'));
    collected('fav');
    uncollected('fav');
    await delay(80);
    assert(u.saved.length === 0, 'saved after rollback');
  });

  await test('切换到另一个视频时不串存', async () => {
    const t = mount({ href: BILIBILI, html: BILIBILI_HTML });
    t.click(document.querySelector('#fav span'));
    t.loc.href = 'https://www.bilibili.com/video/BV1999999999';
    collected('fav');
    await delay(60);
    assert(t.saved.length === 0, 'saved after page change');
  });

  await test('未确认收藏时提示改用扩展按钮', async () => {
    const t = mount({ href: BILIBILI, html: BILIBILI_HTML, timeoutMs: 40, settleMs: 5 });
    t.click(document.querySelector('#fav span'));
    await delay(80);
    assert(t.saved.length === 0, 'saved without evidence');
    assert(t.notices.some(text => text.includes('记住此页')), 'missing timeout notice');
  });

  await test('CSDN：点击图标也能识别并保存文章', async () => {
    const href = 'https://blog.csdn.net/u/article/details/123456';
    const t = mount({ href, html: `<h1 id="articleContentId">CSDN 文章</h1>
      <div id="content_views">文章正文</div>
      <div class="tool-box"><div class="tool-item tool-item-collect" id="collect">
        <div class="tool-item-icon"><i>★</i></div><div class="tool-item-text">收藏</div>
      </div></div>` });
    t.click(document.querySelector('#collect i'));
    document.getElementById('collect').classList.add('active');
    document.querySelector('#collect .tool-item-text').textContent = '已收藏';
    await delay(60);
    assert(t.saved.length === 1, 'CSDN icon click missed');
    assert(t.saved[0].title === 'CSDN 文章', 'wrong CSDN title');
    assert(t.saved[0].content.includes('文章正文'), 'CSDN body missing');
  });

  await test('知乎：收藏回答保存问答正文，赞同不触发', async () => {
    const href = 'https://www.zhihu.com/question/1/answer/2';
    const t = mount({ href, html: `<h1 class="QuestionHeader-title">知乎问题</h1>
      <div class="QuestionAnswer-content"><div class="RichText">回答正文</div></div>
      <div class="ContentItem-actions">
        <button class="Button" id="vote"><span>赞同</span></button>
        <button class="Button" id="zhf"><span>★</span><span>收藏</span></button>
      </div>` });
    t.click(document.getElementById('vote'));
    await delay(40);
    assert(t.saved.length === 0, 'voted saved');
    t.click(document.querySelector('#zhf span'));
    document.querySelector('#zhf span:last-child').textContent = '已收藏';
    await delay(60);
    assert(t.saved.length === 1, 'zhihu collect missed');
    assert(t.saved[0].content.includes('回答正文'), 'zhihu body missing');
  });

  await test('通用站点：aria-pressed 收藏按钮可识别', async () => {
    const href = 'https://example.org/post/1';
    const t = mount({ href, html: `<button id="star" aria-pressed="false"><span>收藏</span><span>12</span></button>` });
    t.click(document.querySelector('#star span'));
    document.getElementById('star').setAttribute('aria-pressed', 'true');
    await delay(60);
    assert(t.saved.length === 1, 'generic aria-pressed missed');
    assert(t.saved[0].url === href, 'wrong generic url');
  });

  await test('通用兜底不误伤收藏夹菜单与正文里的“收藏”字样', async () => {
    const t = mount({ href: 'https://example.org/post/2',
      html: `<button id="menu"><span>收藏夹</span></button><p id="copy">收藏这篇文章</p>` });
    t.click(document.querySelector('#menu span'));
    t.click(document.getElementById('copy'));
    await delay(60);
    assert(t.saved.length === 0, 'false positive');
  });

  await test('忽略名单中的站点完全不安装监听', async () => {
    document.documentElement.removeAttribute('data-memory-favorite-site');
    const t = mount({ href: BILIBILI, html: BILIBILI_HTML, ignored: ['bilibili.com'] });
    t.click(document.querySelector('#fav span'));
    collected('fav');
    await delay(60);
    assert(t.saved.length === 0, 'ignored site saved');
    assert(!document.documentElement.hasAttribute('data-memory-favorite-site'), 'listener installed for ignored site');
  });

  await test('设置变化即时生效：加入名单后停止，移出后恢复', async () => {
    let rules = [];
    const listeners = [];
    globalThis.chrome = { storage: {
      local: { get: (keys, callback) => callback({ favoriteSettings: { ignoredSites: rules } }) },
      onChanged: { addListener: fn => listeners.push(fn), removeListener: fn => { const index = listeners.indexOf(fn); if (index >= 0) listeners.splice(index, 1); } }
    } };
    fixture.innerHTML = BILIBILI_HTML;
    let handler = null;
    const loc = { hostname: 'www.bilibili.com', href: BILIBILI };
    const doc = {
      body: document.body, documentElement: document.documentElement,
      get title() { return document.title; },
      querySelector: selector => document.querySelector(selector),
      querySelectorAll: selector => document.querySelectorAll(selector),
      addEventListener: (type, fn) => { if (type === 'click') handler = fn; },
      removeEventListener: () => { handler = null; }
    };
    const saved = [];
    const stopMount = MemoryFavorite.mount({ doc, loc, settleMs: 12, timeoutMs: 200,
      save: async page => { saved.push(page); return { ok: true }; },
      remove: async () => ({ ok: true, removed: 0 }), notify() {}, feedback() {},
      shouldSyncUncollect: () => false });
    const clickFavourite = () => {
      if (handler) handler({ isTrusted: true, target: document.querySelector('#fav span') });
      collected('fav');
    };
    await delay(20);
    clickFavourite();
    await delay(50);
    assert(saved.length === 1, 'initial mount did not save');
    rules = ['bilibili.com'];
    listeners.forEach(fn => fn({ favoriteSettings: { newValue: { ignoredSites: rules } } }, 'local'));
    uncollected('fav');
    clickFavourite();
    await delay(50);
    assert(saved.length === 1, 'ignored site still saved without reload');
    assert(!document.documentElement.hasAttribute('data-memory-favorite-site'), 'listener kept after ignore');
    rules = [];
    listeners.forEach(fn => fn({ favoriteSettings: { newValue: { ignoredSites: rules } } }, 'local'));
    uncollected('fav');
    clickFavourite();
    await delay(50);
    assert(saved.length === 2, 'site did not resume after removal from ignore list');
    stopMount();
    delete globalThis.chrome;
  });

  stop();
  const failed = results.filter(result => result.startsWith('FAIL'));
  document.getElementById('results').textContent = `${failed.length ? 'FAIL' : 'PASS'} ${results.length} DOM cases\n` + results.join('\n');
})();
