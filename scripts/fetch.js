// Runs hourly in GitHub Actions. Node 20+, no dependencies.
// Pulls RSS feeds, keeps headline + short snippet + link back to the source.
const fs = require("fs");
const FEEDS = [
  ["BBC Sport", "https://feeds.bbci.co.uk/sport/football/rss.xml"],
  ["Sky Sports", "https://www.skysports.com/rss/12040"],
  ["The Guardian", "https://www.theguardian.com/football/rss"],
  ["ESPN", "https://www.espn.com/espn/rss/soccer/news"],
  ["Goal", "https://www.goal.com/feeds/en/news"],
  ["90min", "https://www.90min.com/posts.rss"],
  ["Football365", "https://www.football365.com/feed"],
  ["talkSPORT", "https://talksport.com/football/feed/"],
  ["Mirror", "https://www.mirror.co.uk/sport/football/?service=rss"],
  ["CBS Sports", "https://www.cbssports.com/rss/headlines/soccer/"],
];
const clean = (s = "") => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const tag = (x, t) => (x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, "i")) || [])[1] || "";
const img = (x) => (x.match(/<media:(?:thumbnail|content)[^>]*url="([^"]+)"/i) ||
  x.match(/<enclosure[^>]*url="([^"]+\.(?:jpe?g|png|webp)[^"]*)"/i) ||
  x.match(/<img[^>]*src="([^"]+)"/i) || [])[1] || "";

async function load([source, url]) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 GoalNewsRush-Aggregator" }, signal: AbortSignal.timeout(15000) });
    const xml = await r.text();
    return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || []).slice(0, 15).map((it) => ({
      title: clean(tag(it, "title")),
      link: clean(tag(it, "link")) || (it.match(/<link[^>]*href="([^"]+)"/i) || [])[1],
      summary: clean(tag(it, "description")).slice(0, 170),
      image: img(it),
      date: new Date(clean(tag(it, "pubDate")) || Date.now()).toISOString(),
      source,
    })).filter((i) => i.title && i.link);
  } catch (e) { console.error("Failed:", source, e.message); return []; }
}

(async () => {
  const all = (await Promise.all(FEEDS.map(load))).flat();
  const seen = new Set();
  const items = all.filter((i) => !isNaN(new Date(i.date)) && !seen.has(i.link) && seen.add(i.link))
    .sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 120);
  if (!items.length) { console.error("No items; keeping old data"); return; }
  fs.writeFileSync("data/news.json", JSON.stringify({ updated: new Date().toISOString(), items }));
  console.log("Saved", items.length, "items");
})();
