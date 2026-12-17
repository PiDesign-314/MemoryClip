/* Cover discovery and image-host rules shared by the service worker and the
   settings page. Pure string/URL logic; no DOM and no requests. */
(() => {
  const IMAGE_HOSTS = /(^|\.)(xhscdn\.com|xiaohongshu\.com|hdslb\.com|biliimg\.com|zhimg\.com|csdnimg\.cn|byteimg\.com|douyinpic\.com|sinaimg\.cn|qpic\.cn|alicdn\.com)$/i;
  const GENERIC_IMAGE = /(?:logo|favicon|avatar|placeholder|share_default)/i;
  const PROPERTIES = ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src'];

  function attribute(tag, name) {
    const match = tag.match(new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'));
    return match ? (match[1] ?? match[2] ?? match[3] ?? '').trim() : '';
  }

  function absolute(value, base) {
    try {
      const url = new URL(String(value || '').replace(/&amp;/g, '&'), base);
      return /^https?:$/.test(url.protocol) ? url.href : '';
    } catch { return ''; }
  }

  // The page's own share image, preferring the secure variant. Works on the raw
  // HTML a plain request returns; no rendering required.
  function pageCover(html, pageUrl) {
    const source = String(html || '').slice(0, 600000);
    const found = Object.create(null);
    for (const tag of source.match(/<meta\b[^>]*>/gi) || []) {
      const key = String(attribute(tag, 'property') || attribute(tag, 'name')).toLowerCase();
      if (!PROPERTIES.includes(key) || found[key]) continue;
      const content = attribute(tag, 'content');
      const url = content ? absolute(content, pageUrl) : '';
      if (url) found[key] = url;
    }
    if (found['og:image:secure_url']) return found['og:image:secure_url'];
    for (const key of PROPERTIES.slice(1)) if (found[key]) return found[key];
    return '';
  }

  function decode(value) {
    return String(value || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g,
        (_, code) => String.fromCodePoint(Number(code))).trim();
  }

  function pageMeta(html, pageUrl) {
    const source = String(html || '').slice(0, 600000);
    const tags = Object.create(null);
    for (const tag of source.match(/<meta\b[^>]*>/gi) || []) {
      const key = String(attribute(tag, 'property') || attribute(tag, 'name')).toLowerCase();
      const content = attribute(tag, 'content');
      if (key && content && !tags[key]) tags[key] = decode(content);
    }
    const titleTag = source.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = (tags['og:title'] || (titleTag ? decode(titleTag[1]) : '')).slice(0, 180);
    const description = (tags['og:description'] || tags['description'] || tags['twitter:description'] || '').slice(0, 400);
    return { title, description, image: pageCover(source, pageUrl), icon: pageIcons(source, pageUrl)[0] || absolute('/favicon.ico', pageUrl) };
  }

  function articleImages(html, pageUrl) {
    const source = String(html || "").slice(0, 600000);
    const main = source.match(/<(article|main)\b[^>]*>([\s\S]*?)<\/\1\s*>/i)?.[2] || "";
    const images = new Set();
    for (const tag of main.match(/<img\b[^>]*>/gi) || []) {
      const value = attribute(tag, "data-src") || attribute(tag, "data-original") || attribute(tag, "src");
      const url = value && absolute(value, pageUrl);
      if (url && allowed(url, pageUrl) && !GENERIC_IMAGE.test(new URL(url).pathname)) images.add(url);
      if (images.size === 3) break;
    }
    return [...images];
  }

  function pageIcons(html, pageUrl) {
    const source = String(html || '').slice(0, 600000);
    const standard = [], touch = [];
    for (const tag of source.match(/<link\b[^>]*>/gi) || []) {
      const rel = attribute(tag, 'rel').toLowerCase().split(/\s+/);
      const href = attribute(tag, 'href');
      if (!href) continue;
      const icon = absolute(href, pageUrl);
      if (!icon) continue;
      if (rel.includes('icon')) standard.push(icon);
      else if (rel.includes('apple-touch-icon') || rel.includes('apple-touch-icon-precomposed')) touch.push(icon);
    }
    return [...new Set([...standard, ...touch])];
  }

  // Only same-origin, same-site or known image CDNs may be fetched and stored,
  // so a page cannot make the extension download arbitrary hosts.
  function allowed(value, pageUrl) {
    try {
      const url = new URL(value);
      const page = new URL(pageUrl);
      if (url.protocol !== 'https:' || url.username || url.password) return false;
      const site = host => host.split('.').slice(-2).join('.');
      return url.origin === page.origin || site(url.hostname) === site(page.hostname) || IMAGE_HOSTS.test(url.hostname) ||
        (/(^|\.)baidu\.com$/i.test(page.hostname) && /(^|\.)bdstatic\.com$/i.test(url.hostname));
    } catch { return false; }
  }

  function iconAllowed(value, pageUrl) {
    try {
      const icon = new URL(value), page = new URL(pageUrl);
      if (icon.username || icon.password || !/^https?:$/.test(icon.protocol)) return false;
      if (icon.origin === page.origin) return true;
      if (icon.protocol !== 'https:') return false;
      if (icon.hostname === 'github.githubassets.com') {
        return /(^|\.)github\.com$/i.test(page.hostname) && icon.pathname.startsWith('/favicons/');
      }
      return allowed(value, pageUrl);
    } catch { return false; }
  }

  globalThis.MemoryCovers = { pageCover, pageMeta, articleImages, pageIcons, allowed, iconAllowed };
})();
