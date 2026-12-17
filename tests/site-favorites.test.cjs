const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ext = path.join(__dirname, '../extension');

function worker({ tabUrl = '', tabError = false, storage = {} } = {}) {
  let data = { memories: [], aiSettings: { enabled: false }, ...storage }, onMessage;
  const runtime = { getURL: p => 'chrome-extension://fixture/' + p, onMessage: { addListener: fn => onMessage = fn } };
  const context = vm.createContext({ console, URL, setTimeout, clearTimeout, crypto: require('node:crypto').webcrypto,
    chrome: { runtime,
      tabs: { get: (id, callback) => setTimeout(() => {
        if (tabError) runtime.lastError = { message: 'No tab with id: ' + id };
        callback(tabError ? undefined : { id, url: tabUrl });
        delete runtime.lastError;
      }, 2) },
      commands: { onCommand: { addListener() {} } },
      storage: { local: {
        get: (_keys, callback) => setTimeout(() => callback(structuredClone(data)), 2),
        set: (values, callback) => setTimeout(() => { data = { ...data, ...structuredClone(values) }; callback(); }, 2)
      } } }, fetch: () => { throw Error('network forbidden in tests'); } });
  context.importScripts = (...files) => files.forEach(file => vm.runInContext(fs.readFileSync(path.join(ext, file), 'utf8'), context));
  context.importScripts('background.js');
  return { run: code => vm.runInContext(code, context),
    get data() { return { ...data, memories: data.memories.map(item => ({ ...data.memoryAssets?.[item.id], ...item })) }; },
    request: (message, sender) => new Promise(resolve => onMessage(message, sender, resolve)) };
}

test('通用站点收藏按页面地址保存，并标记为网站收藏来源', async () => {
  const url = 'https://example.org/notes/1?utm_source=feed';
  const w = worker({ tabUrl: url });
  const result = await w.request({ type: 'SAVE_SITE_FAVORITE', memory: { url, title: '通用站点', content: '正文' } },
    { tab: { id: 1 }, url });
  assert.equal(result.ok, true);
  assert.equal(w.data.memories.length, 1);
  assert.equal(w.data.memories[0].source, 'site-favorite');
  assert.equal(w.data.memories[0].site, 'example.org');
});

test('同一通用页面的推广参数不产生重复记忆', async () => {
  const w = worker({ tabUrl: 'https://example.org/post/2' });
  await w.request({ type: 'SAVE_SITE_FAVORITE', memory: { url: 'https://example.org/post/2?utm_source=a', title: '一' } },
    { tab: { id: 1 }, url: 'https://example.org/post/2' });
  await w.request({ type: 'SAVE_SITE_FAVORITE', memory: { url: 'https://example.org/post/2?utm_source=b', title: '二' } },
    { tab: { id: 1 }, url: 'https://example.org/post/2' });
  assert.equal(w.data.memories.length, 1);
});

test('B 站同一视频的不同入口只保留一条记忆', async () => {
  const canonical = 'https://www.bilibili.com/video/BV1xx411c7mD/';
  const w = worker({ tabUrl: canonical });
  await w.request({ type: 'SAVE_SITE_FAVORITE', memory: { url: 'https://www.bilibili.com/video/BV1xx411c7mD?spm_id_from=333.1', title: '视频' } },
    { tab: { id: 1 }, url: canonical });
  await w.request({ type: 'SAVE_SITE_FAVORITE', memory: { url: canonical, title: '视频' } },
    { tab: { id: 1 }, url: canonical });
  assert.equal(w.data.memories.length, 1);
});

test('知乎不同回答归为不同记忆，同一回答不同参数合并', async () => {
  const tabUrl = 'https://www.zhihu.com/question/1/answer/2';
  const w = worker({ tabUrl });
  await w.request({ type: 'SAVE_SITE_FAVORITE', memory: { url: tabUrl, title: '回答二' } }, { tab: { id: 1 }, url: tabUrl });
  await w.request({ type: 'SAVE_SITE_FAVORITE', memory: { url: 'https://www.zhihu.com/question/1/answer/2?utm_source=x', title: '回答二' } },
    { tab: { id: 1 }, url: tabUrl });
  assert.equal(w.data.memories.length, 1);
  const other = 'https://www.zhihu.com/question/1/answer/3';
  const stale = await w.request({ type: 'SAVE_SITE_FAVORITE', memory: { url: other, title: '回答三' } }, { tab: { id: 1 }, url: other });
  assert.equal(stale.ok, false);
  const w2 = worker({ tabUrl: other });
  const result = await w2.request({ type: 'SAVE_SITE_FAVORITE', memory: { url: other, title: '回答三' } }, { tab: { id: 1 }, url: other });
  assert.equal(result.ok, true);
  assert.equal(w2.data.memories.length, 1);
});

test('后台二次校验忽略名单，即使内容脚本仍在运行', async () => {
  const url = 'https://www.bilibili.com/video/BV1xx411c7mD/';
  const w = worker({ tabUrl: url, storage: { favoriteSettings: { syncUncollect: false, ignoredSites: ['bilibili.com'] } } });
  const result = await w.request({ type: 'SAVE_SITE_FAVORITE', memory: { url, title: '视频' } }, { tab: { id: 1 }, url });
  assert.equal(result.ok, false);
  assert.match(result.error, /关闭收藏识别/);
  assert.equal(w.data.memories.length, 0);
});

test('取消收藏默认不移除；开启后只移除对应页面的网页记忆', async () => {
  const url = 'https://blog.csdn.net/u/article/details/123456';
  const w = worker({ tabUrl: url });
  await w.request({ type: 'SAVE_SITE_FAVORITE', memory: { url, title: '文章' } }, { tab: { id: 1 }, url });
  await w.run(`saveMemory({type:'page',url:'https://blog.csdn.net/u/article/details/999',title:'另一篇'})`);
  await w.run(`saveMemory({type:'region',url:'${url}',image:'data:image/jpeg;base64,AAAA'})`);
  const skipped = await w.request({ type: 'REMOVE_SITE_FAVORITE', memory: { url } }, { tab: { id: 1 }, url });
  assert.equal(skipped.skipped, true);
  assert.equal(w.data.memories.length, 3);
  await w.run(`store.write({favoriteSettings:{syncUncollect:true}})`);
  const removed = await w.request({ type: 'REMOVE_SITE_FAVORITE', memory: { url } }, { tab: { id: 1 }, url });
  assert.equal(removed.removed, 1);
  assert.equal(w.data.memories.length, 2);
  assert.ok(w.data.memories.some(m => m.type === 'region'));
});

test('拒绝错误来源与跨站点串存', async () => {
  const url = 'https://www.bilibili.com/video/BV1xx411c7mD/';
  for (const sender of [{ tab: { id: 1 }, url: 'https://evil.example/' }, { tab: { id: 1 }, url, frameId: 1 }]) {
    const w = worker({ tabUrl: url });
    const result = await w.request({ type: 'SAVE_SITE_FAVORITE', memory: { url, title: '视频' } }, sender);
    assert.equal(result.ok, false);
    assert.equal(w.data.memories.length, 0);
  }
  const w = worker({ tabUrl: 'https://www.zhihu.com/question/1/answer/2' });
  const result = await w.request({ type: 'SAVE_SITE_FAVORITE', memory: { url, title: '视频' } }, { tab: { id: 1 }, url });
  assert.equal(result.ok, false);
  assert.equal(w.data.memories.length, 0);
});
