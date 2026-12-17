const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../extension/cover-image.js'), 'utf8');
const context = vm.createContext({ URL });
vm.runInContext(source, context);
const Covers = vm.runInContext('MemoryCovers', context);

test('按 og:image 读取封面，支持属性乱序与协议相对地址', () => {
  const html = `<head>
    <meta content="https://i0.hdslb.com/bfs/archive/a.jpg@1200w_630h" property="og:image">
    <meta name="twitter:image" content="/images/twitter.png">
  </head>`;
  assert.equal(Covers.pageCover(html, 'https://www.bilibili.com/video/BV1xx411c7mD'),
    'https://i0.hdslb.com/bfs/archive/a.jpg@1200w_630h');
  assert.equal(Covers.pageCover('<meta property="og:image" content="//cdn.example.org/cover.png">', 'https://www.example.org/post'),
    'https://cdn.example.org/cover.png');
});

test('优先安全地址，支持相对路径与 HTML 实体', () => {
  const html = `<meta property="og:image" content="/cover.jpg?a=1&amp;b=2">
    <meta property="og:image:secure_url" content="https://static.example.org/secure.jpg">`;
  assert.equal(Covers.pageCover(html, 'https://example.org/post/1'), 'https://static.example.org/secure.jpg');
  assert.equal(Covers.pageCover('<meta property="og:image" content="/cover.jpg?a=1&amp;b=2">', 'https://example.org/post/1'),
    'https://example.org/cover.jpg?a=1&b=2');
});

test('没有封面或封面不是 HTTP(S) 时返回空值', () => {
  assert.equal(Covers.pageCover('<meta name="description" content="无图">', 'https://example.org/'), '');
  assert.equal(Covers.pageCover('', 'https://example.org/'), '');
  assert.equal(Covers.pageCover('<meta property="og:image" content="data:image/png;base64,AAAA">', 'https://example.org/'), '');
});

test('解析标题、摘要、封面与 favicon', () => {
  const html = `<head><title>页面标题 - 站点</title>
    <meta property="og:title" content="OG 标题">
    <meta property="og:description" content="摘要 &amp; 更多">
    <meta property="og:image" content="/cover.png">
    <link rel="icon" href="/fav.png"></head>`;
  const meta = Covers.pageMeta(html, 'https://example.org/post');
  assert.equal(meta.title, 'OG 标题');
  assert.equal(meta.description, '摘要 & 更多');
  assert.equal(meta.image, 'https://example.org/cover.png');
  assert.equal(meta.icon, 'https://example.org/fav.png');
});

test('没有 og 时退回 title、description 与 /favicon.ico', () => {
  const meta = Covers.pageMeta('<title>普通标题</title><meta name="description" content="普通摘要">', 'https://example.org/a/b');
  assert.equal(meta.title, '普通标题');
  assert.equal(meta.description, '普通摘要');
  assert.equal(meta.image, '');
  assert.equal(meta.icon, 'https://example.org/favicon.ico');
});

test('优先使用网页声明的标准图标，并限定 GitHub 官方图标 CDN', () => {
  const home = 'https://github.com/';
  const svg = 'https://github.githubassets.com/favicons/favicon.svg';
  const html = '<link href="/touch.png" rel="apple-touch-icon">' +
    '<link href="' + svg + '" rel="icon"><link rel="shortcut icon" href="/fallback.ico">';
  assert.deepEqual([...Covers.pageIcons(html, home)], [svg, 'https://github.com/fallback.ico', 'https://github.com/touch.png']);
  assert.equal(Covers.iconAllowed(svg, home), true);
  assert.equal(Covers.iconAllowed(svg, 'https://example.org/'), false);
  assert.equal(Covers.iconAllowed('https://github.githubassets.com/assets/example.svg', home), false);
});

test('只允许同源、同主域或常见图片 CDN', () => {
  const page = 'https://www.bilibili.com/video/BV1xx411c7mD';
  assert.equal(Covers.allowed('https://i0.hdslb.com/bfs/archive/a.jpg', page), true);
  assert.equal(Covers.allowed('https://www.bilibili.com/cover.jpg', page), true);
  assert.equal(Covers.allowed('https://static.bilibili.com/cover.jpg', page), true);
  assert.equal(Covers.allowed('https://www.zhihu.com/cover.jpg', page), false);
  assert.equal(Covers.allowed('https://example.org/cover.jpg', page), false);
  assert.equal(Covers.allowed('http://i0.hdslb.com/cover.jpg', page), false);
  assert.equal(Covers.allowed('https://user:pass@i0.hdslb.com/cover.jpg', page), false);
  assert.equal(Covers.allowed('not a url', page), false);
});

const fetchSource=fs.readFileSync(path.join(__dirname,'../extension/cover-fetch.js'),'utf8');
const fetchContext=vm.createContext({URL});
vm.runInContext(fetchSource,fetchContext);
const CoverFetch=vm.runInContext('MemoryCoverFetch',fetchContext);

test('封面抓取只接受与保存标题相似的页面',()=>{
  assert.equal(CoverFetch.similarTitle('用Claude做了一个cd展览集','用Claude做了一个cd展览集 - 小红书'),true);
  assert.equal(CoverFetch.similarTitle('小红书','用Claude做了一个cd展览集'),false);
  assert.equal(CoverFetch.similarTitle('','任意标题'),false);
});
