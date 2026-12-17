/* Site registry, ignore-list rules and page identity.
   Loaded by the content script, the settings page and the service worker, so the
   same domain matching and URL de-duplication apply everywhere. Pure data and
   URL logic only: no DOM, no network, no storage writes. */
(() => {
  const PRESETS = [
    { id: "xiaohongshu", name: "小红书", hosts: ["xiaohongshu.com"], adapted: true, note: "笔记详情页的收藏" },
    { id: "bilibili", name: "哔哩哔哩", hosts: ["bilibili.com"], adapted: true, note: "视频页的收藏" },
    { id: "zhihu", name: "知乎", hosts: ["zhihu.com"], adapted: true, note: "回答、文章的收藏" },
    { id: "csdn", name: "CSDN", hosts: ["csdn.net"], adapted: true, note: "博客文章的收藏" },
    { id: "douyin", name: "抖音", hosts: ["douyin.com"], adapted: false, note: "通用识别" },
    { id: "weibo", name: "微博", hosts: ["weibo.com", "weibo.cn"], adapted: false, note: "通用识别" }
  ];
  // A bare public suffix would disable recognition for an entire top-level domain.
  const BARE_SUFFIXES = new Set(["com", "net", "org", "cn", "com.cn", "net.cn", "org.cn", "gov.cn", "edu.cn",
    "co.uk", "co.jp", "com.au", "co.kr", "io", "me", "tv", "cc", "xyz", "top", "site", "app", "dev", "info", "biz", "gov", "edu", "ai", "co"]);

  function toUrl(value) {
    if (typeof value === "string" && /\s/.test(value.trim())) return null;
    try { return value instanceof URL ? value : new URL(String(value)); } catch { return null; }
  }

  function normalizeHost(value) {
    let text = String(value == null ? "" : value).trim();
    if (!text) return { ok: false, error: "请输入网站域名或网址。" };
    if (text.length > 2048) return { ok: false, error: "网址过长，请填写域名。" };
    if (/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^https?:/i.test(text)) return { ok: false, error: "只支持 http 或 https 网址。" };
    const url = toUrl(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : "https://" + text);
    if (!url) return { ok: false, error: "无法识别的网址，请填写例如 example.com。" };
    if (!/^https?:$/.test(url.protocol)) return { ok: false, error: "只支持 http 或 https 网址。" };
    if (url.username || url.password) return { ok: false, error: "网址不能包含账号或密码。" };
    const host = url.hostname.toLowerCase().replace(/\.$/, "").replace(/^\*\./, "").replace(/^www\./, "");
    if (!host) return { ok: false, error: "无法识别的网址，请填写例如 example.com。" };
    if (host.length > 253) return { ok: false, error: "域名过长。" };
    if (BARE_SUFFIXES.has(host)) return { ok: false, error: "请填写完整域名，例如 example.com，而不是 " + host + "。" };
    const labels = host.split(".");
    if (labels.length < 2) return { ok: false, error: "请填写完整域名，例如 example.com。" };
    if (labels.some(label => !label || label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label))) {
      return { ok: false, error: "域名格式不正确，请填写例如 example.com。" };
    }
    return { ok: true, host };
  }

  function isDomainRule(host, rule) {
    const value = String(host || "").toLowerCase().replace(/\.$/, "");
    const suffix = String(rule || "").toLowerCase().replace(/\.$/, "");
    if (!value || !suffix) return false;
    return value === suffix || value.endsWith("." + suffix);
  }

  function normalizeList(value) {
    const list = [];
    for (const item of Array.isArray(value) ? value : []) {
      const rule = normalizeHost(item);
      if (rule.ok && !list.includes(rule.host)) list.push(rule.host);
    }
    return list;
  }

  function isIgnored(hostname, rules) {
    const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
    if (!host) return false;
    return normalizeList(rules).some(rule => isDomainRule(host, rule));
  }

  function presetFor(hostname) {
    const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
    return PRESETS.find(preset => preset.hosts.some(rule => isDomainRule(host, rule))) || null;
  }

  function presetEnabled(rules, presetId) {
    const preset = PRESETS.find(item => item.id === presetId);
    const list = normalizeList(rules);
    return preset ? !preset.hosts.some(host => list.includes(host)) : true;
  }

  function setPresetEnabled(rules, presetId, enabled) {
    const preset = PRESETS.find(item => item.id === presetId);
    if (!preset) return normalizeList(rules);
    const rest = normalizeList(rules).filter(rule => !preset.hosts.includes(rule));
    return enabled ? rest : normalizeList([...rest, ...preset.hosts]);
  }

  function addIgnored(rules, value) {
    const list = normalizeList(rules);
    const rule = normalizeHost(value);
    if (!rule.ok) return { ok: false, error: rule.error, list };
    if (list.some(item => isDomainRule(rule.host, item))) return { ok: false, error: "这个网站已关闭自动收藏。", list };
    return { ok: true, host: rule.host, list: [...list, rule.host] };
  }

  function removeIgnored(rules, value) {
    const list = normalizeList(rules);
    const rule = normalizeHost(value);
    if (!rule.ok) return list;
    return list.filter(item => item !== rule.host);
  }

  function customRules(rules) {
    const presetHosts = new Set(PRESETS.flatMap(item => item.hosts));
    return normalizeList(rules).filter(rule => !presetHosts.has(rule));
  }

  function cleanUrl(value) {
    try {
      const url = new URL(value);
      url.hash = "";
      for (const key of [...url.searchParams.keys()]) {
        if (/^(utm_|fbclid|gclid)/i.test(key)) url.searchParams.delete(key);
      }
      return url.toString();
    } catch { return String(value || ""); }
  }

  // Identity used for de-duplication and for checking the tab still shows the same page.
  // Presets return null outside a supported detail page; others fall back to a cleaned URL.
  function pageKey(value) {
    const url = toUrl(value);
    if (!url || !/^https?:$/.test(url.protocol)) return null;
    const host = url.hostname.toLowerCase();
    if (isDomainRule(host, "xiaohongshu.com")) {
      const note = url.pathname.match(/^\/(?:explore|discovery\/item|search_result)\/([a-f0-9]{24})(?:\/|$)/i);
      return note ? "xiaohongshu:" + note[1].toLowerCase() : null;
    }
    if (isDomainRule(host, "bilibili.com")) {
      const video = url.pathname.match(/\/video\/(BV[0-9A-Za-z]{10}|av\d+)(?:\/|$)/);
      return video ? "bilibili:" + video[1] : cleanUrl(url.href);
    }
    if (isDomainRule(host, "zhihu.com")) {
      const answer = url.pathname.match(/\/question\/(\d+)\/answer\/(\d+)/);
      if (answer) return "zhihu:answer:" + answer[2];
      if (isDomainRule(host, "zhuanlan.zhihu.com")) {
        const article = url.pathname.match(/^\/p\/(\d+)/);
        if (article) return "zhihu:article:" + article[1];
      }
      const question = url.pathname.match(/^\/question\/(\d+)/);
      if (question) return "zhihu:question:" + question[1];
      return cleanUrl(url.href);
    }
    if (isDomainRule(host, "csdn.net")) {
      const article = url.pathname.match(/\/article\/details\/(\d+)/);
      return article ? "csdn:article:" + article[1] : cleanUrl(url.href);
    }
    return cleanUrl(url.href);
  }

  function siteFor(value) {
    const url = toUrl(value);
    if (!url || !/^https?:$/.test(url.protocol)) return null;
    const host = url.hostname.toLowerCase();
    const preset = presetFor(host);
    return preset ? { id: preset.id, name: preset.name, preset: true } : { id: "generic", name: host.replace(/^www\./, ""), preset: false };
  }

  globalThis.MemorySites = { PRESETS, normalizeHost, normalizeList, isDomainRule, isIgnored, presetFor,
    presetEnabled, setPresetEnabled, addIgnored, removeIgnored, customRules, pageKey, siteFor, cleanUrl };
})();
