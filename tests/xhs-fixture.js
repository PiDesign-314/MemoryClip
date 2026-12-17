/* Local DOM fixtures only; never contacts Xiaohongshu or changes a real account. */
(async () => {
  const fixture = document.getElementById('fixture');
  const results = [];
  const id = '682ec3060000000022026724';
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  let cleanup = () => {};
  function setup({ selected = false, stale = false, reject = false, sync = false } = {}) {
    cleanup();
    fixture.innerHTML = `<div id="noteContainer"><h1 id="detail-title">测试笔记</h1>
      <div id="detail-desc">笔记正文 #测试</div><div>无关评论，不应提取</div>
      <span id="note-page-collect-board-guide" class="collect-wrapper"><svg><use href="#${selected ? 'collected' : 'collect'}"></use></svg><span>305</span></span></div>
      ${stale ? '<div class="test-toast">收藏成功</div>' : ''}`;
    const loc = { hostname: 'www.xiaohongshu.com', href: `https://www.xiaohongshu.com/explore/${id}?xsec_token=access` };
    let handler;
    const doc = { body: document.body, querySelector: s => document.querySelector(s),
      addEventListener: (_, fn) => { handler = fn; }, removeEventListener: () => {} };
    const saved = [], removed = [], feedback = [], notices = [];
    cleanup = MemoryXhs.install({ doc, loc, timeoutMs: 130, settleMs: 10, silentSettleMs: 35,
      save: async page => { if (reject) throw Error('quota'); saved.push(page); return { ok: true }; },
      shouldSyncUncollect: () => sync,
      remove: async page => {if(reject)throw Error('quota');removed.push(page);return {ok:true,removed:1};},
      feedback: type => feedback.push(type), notify: text => notices.push(text) });
    const button = document.getElementById('note-page-collect-board-guide');
    return { loc, saved, removed, feedback, notices, button,
      click: (trusted = true, target = button) => handler({ isTrusted: trusted, target }),
      state: value => button.querySelector('use').setAttribute('href', value ? '#collected' : '#collect'),
      count: value => { button.lastElementChild.textContent = String(value); },
      success: (text = '收藏成功') => { const toast = document.createElement('div'); toast.textContent = text; fixture.append(toast); } };
  }
  async function test(name, run) {
    try { await run(); results.push('PASS ' + name); }
    catch (error) { results.push('FAIL ' + name + ': ' + error.message); }
  }
  await test('仅浏览已收藏笔记不保存', async () => { const t = setup({selected:true}); await delay(25); assert(t.saved.length === 0, 'unexpected save'); });
  await test('真实点击 + 收藏状态 + 新成功提示后保存', async () => {
    const t = setup(); t.click(); t.state(true); t.success(); await delay(35);
    assert(t.saved.length === 1, 'missing / duplicate save');
    assert(t.saved[0].content === '测试笔记\n笔记正文 #测试', 'mixed comments');
    assert(t.saved[0].url.endsWith('xsec_token=access'), 'lost access token');
    assert(t.feedback[0] === 'success', 'no local save feedback');
  });
  await test('成功提示先到，状态后到', async () => { const t=setup(); t.click(); t.success(); await delay(5); t.state(true); await delay(30); assert(t.saved.length===1,'missed async icon'); });
  await test('取消收藏不新增也不删除记忆', async () => { const t=setup({selected:true}); t.click(); t.state(false); t.success(); await delay(30); assert(t.saved.length===0,'saved uncollect'); });
  await test('合成点击不触发', async () => { const t=setup(); t.click(false); t.state(true); t.success(); await delay(30); assert(t.saved.length===0,'untrusted click'); });
  await test('点赞不触发', async () => { const t=setup(); t.click(true,document.getElementById('detail-title')); t.state(true); t.success(); await delay(30); assert(t.saved.length===0,'saved like'); });
  await test('旧成功提示与乐观状态不能代替成功确认', async () => { const t=setup({stale:true}); t.click(); t.state(true); await delay(150); assert(t.saved.length===0 && t.notices.length===1,'stale confirmation'); });
  await test('收藏失败回滚不保存', async () => { const t=setup(); t.click(); t.state(true); t.state(false); await delay(120); assert(t.saved.length===0,'saved failure'); });
  await test('成功提示后立即回滚不保存', async () => { const t=setup(); t.click(); t.state(true); t.success(); await delay(2); t.state(false); await delay(30); assert(t.saved.length===0,'saved rollback'); });
  await test('快速切换帖子不会串存', async () => { const t=setup(); t.click(); t.state(true); t.loc.href=t.loc.href.replace(id,'aaaaaaaaaaaaaaaaaaaaaaaa'); t.success(); await delay(30); assert(t.saved.length===0,'saved wrong note'); });
  await test('重复成功提示仅保存一次', async () => { const t=setup(); t.click(); t.state(true); t.success(); t.success(); await delay(30); assert(t.saved.length===1,'duplicate save'); });
  await test('扩展存储失败明确反馈', async () => { const t=setup({reject:true}); t.click(); t.state(true); t.success(); await delay(30); assert(t.notices.some(n=>n.includes('quota')),'missing error'); });
  await test('默认关闭时取消收藏不发送移除请求',async()=>{const t=setup({selected:true});t.click();t.state(false);t.success('取消收藏成功');await delay(30);assert(t.removed.length===0,'default delete');});
  await test('开启后确认取消成功才移除',async()=>{const t=setup({selected:true,sync:true});t.click();t.state(false);t.success('取消收藏成功');await delay(30);assert(t.removed.length===1&&t.saved.length===0&&t.feedback[0]==='removed','uncollect not synced');});
  await test('取消提示先到而图标后到也可同步',async()=>{const t=setup({selected:true,sync:true});t.click();t.success('已取消收藏');await delay(5);t.state(false);await delay(30);assert(t.removed.length===1,'missed uncollect');});
  await test('视频弹层无标题和提示时，星标变空且精确收藏数下降可同步', async () => {
    const t=setup({selected:true,sync:true});
    document.getElementById('detail-title').remove();
    document.getElementById('detail-desc').remove();
    const video=document.createElement('video');
    document.getElementById('noteContainer').prepend(video);
    t.count(667);t.click();t.state(false);t.count(666);
    const churn=setInterval(()=>{const comment=document.createElement('span');video.after(comment);comment.remove();},5);
    try { await delay(75); }
    finally { clearInterval(churn); }
    assert(t.removed.length===1 && t.removed[0].url===t.loc.href && t.saved.length===0,'missed video uncollect');
  });
  await test('同一笔记的收藏按钮重新渲染时仍可确认取消', async () => {
    const t=setup({selected:true,sync:true});
    t.click();
    const next=t.button.cloneNode(true);
    next.querySelector('use').setAttribute('href','#collect');
    next.lastElementChild.textContent='304';
    t.button.replaceWith(next);
    await delay(70);
    assert(t.removed.length===1,'replaced collection control');
  });
  await test('无提示时，收藏数不变、乐观回滚或明确失败都保留记忆', async () => {
    const t=setup({selected:true,sync:true});
    t.click();t.state(false);await delay(75);
    assert(t.removed.length===0,'icon alone is insufficient');
    const rollback=setup({selected:true,sync:true});
    rollback.click();rollback.state(false);rollback.count(304);await delay(8);rollback.state(true);rollback.count(305);
    await delay(70);assert(rollback.removed.length===0,'removed optimistic rollback');
    const failure=setup({selected:true,sync:true});
    failure.click();failure.state(false);failure.count(304);await delay(8);failure.success('取消收藏失败');
    await delay(70);assert(failure.removed.length===0&&failure.notices.length===1,'ignored failure notice');
  });
  await test('无提示的取消过程中切换到另一笔记不会移除', async () => {
    const t=setup({selected:true,sync:true});
    t.click();t.state(false);t.count(304);await delay(8);
    t.loc.href=t.loc.href.replace(id,'aaaaaaaaaaaaaaaaaaaaaaaa');
    await delay(70);assert(t.removed.length===0,'deleted after switching notes');
  });
  await test('取消状态乐观回滚或没有成功提示时保留记忆',async()=>{const t=setup({selected:true,sync:true});t.click();t.state(false);t.state(true);await delay(120);assert(t.removed.length===0,'removed rollback');});
  await test('取消提示后状态回滚不移除',async()=>{const t=setup({selected:true,sync:true});t.click();t.state(false);t.success('取消收藏成功');await delay(2);t.state(true);await delay(30);assert(t.removed.length===0,'removed failed cancel');});
  await test('取消时旧提示、收藏成功提示与合成点击不造成删除',async()=>{const t=setup({selected:true,sync:true});t.success('取消收藏成功');t.click();t.state(false);t.success();await delay(150);assert(t.removed.length===0,'stale or wrong toast deleted');const u=setup({selected:true,sync:true});u.click(false);u.state(false);u.success('取消收藏成功');await delay(30);assert(u.removed.length===0,'synthetic uncollect');});
  await test('切换笔记或存储失败时不静默删除',async()=>{const t=setup({selected:true,sync:true});t.click();t.state(false);t.loc.href=t.loc.href.replace(id,'aaaaaaaaaaaaaaaaaaaaaaaa');t.success('取消收藏成功');await delay(30);assert(t.removed.length===0,'cross note delete');const u=setup({selected:true,sync:true,reject:true});u.click();u.state(false);u.success('取消收藏成功');await delay(30);assert(u.notices.some(n=>n.includes('同步失败')),'missing cancel error');});
  await test('收藏时提取正文中的大图作为自动预览备用',async()=>{const t=setup();const image=document.createElement('img');image.src='https://example.org/post-cover.jpg';image.width=240;image.height=180;document.getElementById('noteContainer').append(image);t.click();t.state(true);t.success();await delay(30);assert(t.saved[0]?.previewUrl==='https://example.org/post-cover.jpg','cover not extracted');});
  cleanup();
  const failed = results.filter(r => r.startsWith('FAIL'));
  document.getElementById('results').textContent = `${failed.length ? 'FAIL' : 'PASS'} ${results.length} DOM cases\n` + results.join('\n');
})();
