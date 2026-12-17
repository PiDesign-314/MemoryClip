const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../extension/favorite-sites.js'), 'utf8');
function load() {
  const context = vm.createContext({ URL });
  vm.runInContext(source, context);
  return vm.runInContext('MemorySites', context);
}
const Sites = load();

test('接受域名、完整网址与通配前缀，提取可匹配的主机名', () => {
  const cases = [
    ['bilibili.com', 'bilibili.com'],
    ['HTTPS://WWW.Zhihu.com/question/1', 'zhihu.com'],
    ['*.example.com', 'example.com'],
    ['  https://example.com:8443/a/b?c=1  ', 'example.com'],
    ['https://user:pass@example.com', null],
    ['example.com.', 'example.com']
  ];
  for (const [input, expected] of cases) {
    const result = Sites.normalizeHost(input);
    if (expected === null) assert.equal(result.ok, false, input);
    else assert.equal(result.host, expected, input);
  }
});

test('拒绝危险协议、裸后缀、空值和伪造主机', () => {
  for (const input of ['', '   ', 'javascript:alert(1)', 'file:///etc/passwd', 'ftp://example.com',
    'com', 'cn', 'com.cn', 'localhost', 'exa mple.com', 'https://exa_mple.com', 'http://[::1]/',
    'https://example.com\n.evil.com']) {
    assert.equal(Sites.normalizeHost(input).ok, false, JSON.stringify(input));
  }
});

test('域名规则包含子域名但不误伤后缀相似的域名', () => {
  assert.equal(Sites.isIgnored('bilibili.com', ['bilibili.com']), true);
  assert.equal(Sites.isIgnored('www.bilibili.com', ['bilibili.com']), true);
  assert.equal(Sites.isIgnored('m.bilibili.com', ['bilibili.com']), true);
  assert.equal(Sites.isIgnored('notbilibili.com', ['bilibili.com']), false);
  assert.equal(Sites.isIgnored('bilibili.com.evil.example', ['bilibili.com']), false);
  assert.equal(Sites.isIgnored('bilibili.com', ['bilibili.com.evil.example']), false);
  // Rules are normalised to the bare domain, so a saved www. rule covers the apex too.
  assert.equal(Sites.isIgnored('bilibili.com', ['www.bilibili.com']), true);
  assert.equal(Sites.isIgnored('bilibili.com', ['m.bilibili.com']), false);
  assert.equal(Sites.isIgnored('', ['bilibili.com']), false);
});

test('预设开关写入与移除名单，其它站点规则保持不变', () => {
  const off = Sites.setPresetEnabled([], 'bilibili', false);
  assert.deepEqual([...off], ['bilibili.com']);
  assert.equal(Sites.presetEnabled(off, 'bilibili'), false);
  assert.equal(Sites.presetEnabled(off, 'zhihu'), true);
  const on = Sites.setPresetEnabled(off, 'bilibili', true);
  assert.deepEqual([...on], []);
  assert.equal(Sites.presetEnabled(on, 'bilibili'), true);
  const mixed = Sites.setPresetEnabled(['example.com', 'weibo.cn', 'bilibili.com'], 'bilibili', true);
  assert.deepEqual([...mixed], ["example.com", "weibo.cn"]);
});

test('手动添加会校验、去重并去重子域名条目', () => {
  const first = Sites.addIgnored([], 'https://www.example.com/post/1?utm_source=x');
  assert.equal(first.ok, true);
  assert.equal(first.host, 'example.com');
  assert.deepEqual([...first.list], ["example.com"]);
  const duplicate = Sites.addIgnored(first.list, 'm.example.com');
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.error, /已关闭自动收藏/);
  const invalid = Sites.addIgnored(first.list, 'javascript:alert(1)');
  assert.equal(invalid.ok, false);
  assert.match(invalid.error, /http/);
  assert.deepEqual([...Sites.removeIgnored(first.list, "https://example.com/x")], []);
  assert.deepEqual([...Sites.customRules(["bilibili.com", "example.com"])], ["example.com"]);
});

test('同一条内容的不同入口归为同一页，列表页不受理', () => {
  const note = '682ec3060000000022026724';
  assert.equal(Sites.pageKey(`https://www.xiaohongshu.com/explore/${note}?xsec_token=a`),
    Sites.pageKey(`https://www.xiaohongshu.com/discovery/item/${note}`));
  assert.equal(Sites.pageKey('https://www.xiaohongshu.com/explore'), null);
  assert.equal(Sites.pageKey('https://www.xiaohongshu.com/explore'), null);
  assert.equal(Sites.pageKey('https://www.bilibili.com/video/BV1xx411c7mD?spm_id_from=333'),
    Sites.pageKey('https://www.bilibili.com/video/BV1xx411c7mD/'));
  assert.equal(Sites.pageKey('https://www.zhihu.com/question/1/answer/2'), 'zhihu:answer:2');
  assert.equal(Sites.pageKey('https://zhuanlan.zhihu.com/p/123'), 'zhihu:article:123');
  assert.equal(Sites.pageKey('https://www.zhihu.com/question/1'), 'zhihu:question:1');
  assert.equal(Sites.pageKey('https://blog.csdn.net/u/article/details/123456'), 'csdn:article:123456');
  assert.equal(Sites.pageKey('https://example.com/a?utm_source=x#part'),
    Sites.pageKey('https://example.com/a'));
});

test('站点归类：预设站点有专用规则，其它站点归入通用识别', () => {
  assert.equal(Sites.siteFor('https://www.bilibili.com/video/BV1xx411c7mD').id, 'bilibili');
  assert.equal(Sites.siteFor('https://zhuanlan.zhihu.com/p/1').id, 'zhihu');
  assert.equal(Sites.siteFor('https://blog.csdn.net/a').id, 'csdn');
  assert.equal(Sites.siteFor('https://weibo.com/u/1').id, 'weibo');
  assert.equal(Sites.siteFor('https://example.com/a').id, 'generic');
  assert.equal(Sites.siteFor('chrome-extension://abc/settings.html'), null);
  assert.equal(Sites.siteFor('not a url'), null);
});

