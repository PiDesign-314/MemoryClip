(() => {
  const boundary = /^(?:(?:共\s*)?\d+\s*条(?:精选|热门|全部)?评论|(?:精选评论|热门评论|全部评论|评论区)(?:[（(]\s*\d+\s*[）)])?|打开小红书查看全部精彩评论|猜你喜欢|(?:精彩|相关|相关阅读|热门|内容|为你|更多)推荐|相关推荐内容|相关阅读|全网热榜|热搜榜|实时热点|热点新闻|热门资讯|新闻推荐|大家都在搜|热榜)\s*[：:]?$/;
  const control = /^(?:关注|已关注|展开|展开全文|阅读全文|查看全文|收起|复制链接|举报|分享|收藏|取消收藏|点赞|发弹幕|查看更多|打开(?:小红书|APP)|展开\s*\d+\s*条回复|(?:直接)?播放背景(?:音)?乐|暂停背景(?:音)?乐|(?:打开)?APP\s*内(?:看|查看|浏览)(?:高清)?(?:大)?图|正在加载|加载中|\d{1,6})[.。…!！]*$/i;
  const quantity = String.raw`\d[\d,，]{0,14}(?:[.．]\d{1,4})?\s*(?:万|亿|[kKmM])?\s*\+?`;
  const metrics = new RegExp(String.raw`(?:${quantity}\s*(?:人\s*(?:看过|浏览|阅读|观看|点赞|收藏)|次\s*(?:浏览|播放|阅读|观看|点赞|分享)|条\s*(?:评论|回复))|(?:浏览|阅读|观看|播放|点赞|收藏|评论)(?:量|数)\s*[:：]?\s*${quantity})`, "gi");
  const time = /^(?:刚刚|今天|昨天|前天|\d+\s*(?:秒钟?|分钟?|小时|天|周|个?月|年)前)$/;
  const heading = /^(?:[◇◆●■]|(?:第?[一二三四五六七八九十\d]+[.．、)）]|第[一二三四五六七八九十\d]+[章节条]))/;
  const genericOpening = /^(?:本文|文章|此文|该文|视频|笔记)(?:主要)?(?:介绍|讲解|讨论|分享|总结|记录|阐述)/;

  function isShoppingRank(value) {
    try {
      const url = new URL(value);
      return /^https?:$/.test(url.protocol) && url.hostname === "shopping.baidu.com" &&
        /^\/rank\/singleproduct\/?$/.test(url.pathname);
    } catch { return false; }
  }

  function identity(value) {
    return String(value || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "");
  }

  function topicTerms(title) {
    const stop = /^(?:原理|与生|生活|应用|全解|解析|介绍|解读|指南|攻略|详解|方法|什么|如何|教程|知识|可以|最新|相关|分享|总结)$/;
    const words = String(title || "").toLowerCase().match(/\p{Script=Han}+|[a-z][a-z0-9-]{2,}/gu) || [];
    const terms = new Set();
    for (const word of words) {
      if (/^[a-z]/.test(word)) terms.add(word);
      else for (let i = 0; i < word.length - 1 && i < 22; i++) {
        const term = word.slice(i, i + 2);
        if (!stop.test(term)) terms.add(term);
      }
    }
    return [...terms];
  }

  function metricLine(text) {
    const withoutMetrics = text.replace(metrics, "");
    if (withoutMetrics === text) return false;
    const rest = withoutMetrics.replace(/^[\s·•|｜，,：:。]+|[\s·•|｜，,：:。]+$/g, "");
    return !rest || time.test(rest);
  }

  function trimFeed(lines, terms) {
    let tail = lines.length;
    let shortLines = 0;
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      if (line && (line.length > 55 || /[。；;]$/.test(line) || heading.test(line) ||
          terms.some(term => line.toLowerCase().includes(term)))) break;
      tail = i;
      if (line) shortLines++;
    }
    // Only remove an unlabeled run next to a recognized feed boundary and after real content.
    if (shortLines >= 3 && lines.slice(0, tail).some(line => line.length >= 18)) lines.length = tail;
  }

  function focus(value, title = "") {
    const lines = String(value || "").slice(0, 60000).replace(/\r\n?/g, "\n").split("\n").map(line => line.trim());
    const name = identity(String(title || "").split(/\s*[-｜|·]\s*(?:小红书|知乎|哔哩哔哩|百度百科|快懂百科|百家号)$/i)[0]);
    const main = name.length >= 5 ? lines.slice(0, 30).findIndex(line => identity(line) === name) : -1;
    const output = [];
    let hasBody = false;
    let feed = false;
    let previous = "";
    for (const text of lines.slice(main + 1)) {
      if (boundary.test(text)) {
        if (hasBody) { feed = true; break; }
        continue;
      }
      if (metricLine(text) || control.test(text) || time.test(text) || (name && identity(text) === name)) continue;
      const clean = text.replace(/(?:\s*#[^\s#]{2,30}){3,}\s*$/u, "").trim();
      if (clean && clean === previous) continue;
      if (clean) previous = clean;
      if (clean.length >= 12) hasBody = true;
      if (clean || output.at(-1)) output.push(clean);
    }
    if (feed) trimFeed(output, topicTerms(title));
    return output.join("\n").trim().slice(0, 20000);
  }

  function sentences(text) {
    return text.split(/\n+|(?<=[。！？!?])\s*|(?<=\.)\s+(?=[A-Z])/u).map(line => line.trim()).filter(Boolean);
  }

  function removeChrome(text) {
    return sentences(String(text || "")).filter(line => {
      const body = line.replace(/^[^：:]{1,12}[：:]\s*/, "");
      const vague = genericOpening.test(body) && body.length < 34 && !/[，,；;×=＝]/.test(body);
      return !vague && !control.test(body) && !boundary.test(body) && !time.test(body) &&
        body.replace(metrics, "") === body &&
        !/APP\s*内(?:看|查看)(?:高清)?(?:大)?图|(?:直接)?播放背景(?:音)?乐/i.test(body);
    }).join(" ");
  }

  function localSummary(content, title, description = "") {
    const terms = topicTerms(title);
    function rank(text) {
      return [...new Set(sentences(focus(text, title)))].map((line, index) => {
        const sentence = line.replace(/^[◇◆●■]\s*|^\d+[.．、)）]\s*/u, "")
          .replace(/^(?:什么是|何谓)[^：:]{1,12}[：:]\s*/, "").trim();
        const overlap = terms.filter(term => sentence.toLowerCase().includes(term)).length;
        const definition = /(?:是指|指的是|定义为|[\p{L}]{1,12}(?:指|是)(?:能|以|一种))/u.test(sentence);
        const equation = /(?:取决于|成正比|成反比|平衡条件|原理是|[×=＝])/.test(sentence);
        const constraint = /(?:只有|必须|需满足|适用于|前提是|独立|分别|不可|无需|应优先)/.test(sentence);
        const example = /(?:例如|比如|典型|常见的).{3,}/.test(sentence);
        const enough = sentence.length >= 12 && (overlap || definition || equation || constraint ||
          (sentence.length >= 26 && /[。！？!?]$/.test(sentence)));
        const score = enough && removeChrome(sentence)
          ? 2 + Math.min(5, overlap) * 2 + Number(definition) * 5 + Number(equation) * 5 + Number(constraint) * 3 + Number(example) * 2
            - Number(genericOpening.test(sentence)) * 5 : 0;
        return { sentence, index, overlap, equation, score };
      }).filter(item => item.score >= 2);
    }
    const body = rank(content);
    const ranked = (body.length ? body : rank(description)).sort((a, b) => b.score - a.score || a.index - b.index);
    const first = ranked[0];
    if (!first) return "";
    const second = ranked.find(item => item !== first && (item.overlap > 0 || item.equation) && item.score >= 5 &&
      !item.sentence.includes(first.sentence) && !first.sentence.includes(item.sentence) &&
      first.sentence.length + item.sentence.length <= 190);
    const text = [first, second].filter(Boolean).map(item => item.sentence).join(" ");
    return text.length > 220 ? text.slice(0, 219).trimEnd() + "…" : text;
  }

  function rankProducts(value) {
    return String(value || "").slice(0, 20000).replace(/\r\n?/g, "\n").trim().split(/\n\s*\n/)
      .map(block => block.split("\n").map(line => line.trim()).filter(Boolean))
      .filter(lines => /^\d{1,3}\. \S/.test(lines[0] || "") && lines.length > 1);
  }

  function content(memory) {
    if (memory.type === "region") return memory.content || "";
    if (isShoppingRank(memory.url)) return rankProducts(memory.content).map(lines => lines.join("\n")).join("\n\n");
    return focus(memory.content, memory.title);
  }

  function hasSubstance(text) {
    const useful = sentences(text).filter(line => removeChrome(line) && !/^(?:首页|登录|注册|综合榜|销量榜|好评榜|菜单|搜索|返回|下一页|最新)$/.test(line));
    // A short fact with a unit or formula can be more useful than a page of labels.
    return useful.some(line => (line.length >= 16 && /[，。！？；：,.!?;:]|(?:适合|搭载|支持|取决于|定义为)/.test(line)) ||
      /(?:\d+(?:[.．]\d+)?\s*(?:英寸|毫安时|厘米|公斤|mAh|GB|TB|Hz|MHz|GHz|kWh|ms|%|元)(?![a-z])|[×=＝]).{0,100}/i.test(line) && line.length >= 7) ||
      useful.filter(line => line.length >= 10 && /[。！？.!?]$/.test(line)).length >= 2 ||
      useful.filter(line => line.length >= 18).length >= 2;
  }

  function sections(value) {
    if (!Array.isArray(value)) return [];
    const titles = new Set();
    const points = new Set();
    const result = [];
    for (const group of value.slice(0, 6)) {
      if (typeof group?.title !== "string" || !Array.isArray(group.items)) continue;
      const title = removeChrome(group.title.slice(0, 80)).slice(0, 28);
      if (!title || titles.has(identity(title))) continue;
      const items = group.items.slice(0, 6).filter(item => typeof item === "string")
        .map(item => removeChrome(item.slice(0, 600)).slice(0, 180))
        .filter(item => {
          const key = identity(item);
          if (!key || points.has(key)) return false;
          points.add(key);
          return true;
        }).slice(0, 4);
      if (!items.length) continue;
      titles.add(identity(title));
      const kind = ["steps", "caution", "comparison", "usage", "facts", "context"].includes(group.kind) ? group.kind : "";
      result.push({ title, kind, items });
      if (result.length === 4) break;
    }
    return result;
  }

  function organized(memory) {
    const raw = Array.isArray(memory.points) ? memory.points : [];
    if ((memory.aiStatus !== "ready" && !raw.length) ||
        (memory.type !== "region" && isShoppingRank(memory.url) && !rankProducts(memory.content).length)) {
      return { summary: "", points: [], sections: [] };
    }
    return { summary: removeChrome(memory.summary), points: raw.filter(point => typeof point === "string")
      .map(removeChrome).filter(Boolean), sections: sections(memory.sections) };
  }

  function summary(memory) {
    const cloud = organized(memory);
    if (cloud.summary || cloud.points.length) return cloud.summary || cloud.points[0];
    if (memory.type !== "region" && isShoppingRank(memory.url)) {
      return rankProducts(memory.content).slice(0, 3).map(([product, detail]) =>
        product + "：" + detail).join("；").slice(0, 220);
    }
    return localSummary(memory.content, memory.title, memory.aiStatus === "ready" || memory.points?.length
      ? "" : removeChrome(memory.summary));
  }

  function shareSummary(memory) {
    const result = organized(memory);
    const text = result.summary || result.sections[0]?.items[0] || result.points[0] || "";
    if (text.length <= 190) return text;
    const short = text.slice(0, 189);
    const end = Math.max(short.lastIndexOf("。"), short.lastIndexOf("！"), short.lastIndexOf("？"));
    return end >= 80 ? short.slice(0, end + 1) : short.trimEnd() + "…";
  }

  globalThis.MemoryText = { focus, content, hasSubstance, sections, isShoppingRank, localSummary, organized, removeChrome, summary, shareSummary };
})();
