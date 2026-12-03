// Fetches live stats for every YouTube and Roblox project in data/site.json
// and writes them to data/stats.json. Runs in GitHub Actions (never in the
// browser), so the YouTube API key stays secret.
//
// Usage: YT_API_KEY=xxxx node scripts/fetch-stats.mjs

import { readFile, writeFile } from "node:fs/promises";

const SITE = new URL("../data/site.json", import.meta.url);
const OUT = new URL("../data/stats.json", import.meta.url);
const YT_KEY = process.env.YT_API_KEY || "";

async function getJson(url) {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url.replace(YT_KEY, "***")}`);
  return res.json();
}

async function youtube(p) {
  if (!YT_KEY) throw new Error("YT_API_KEY not set");
  const q = p.channelId ? `id=${encodeURIComponent(p.channelId)}` : `forHandle=${encodeURIComponent(p.handle)}`;
  const data = await getJson(
    `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,brandingSettings&${q}&key=${YT_KEY}`
  );
  const ch = data.items?.[0];
  if (!ch) throw new Error("channel not found");
  const s = ch.statistics;
  // Latest 3 uploads (the uploads playlist id is the channel id with UC -> UU)
  let latest = [];
  try {
    const pl = await getJson(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=3&playlistId=UU${ch.id.slice(2)}&key=${YT_KEY}`);
    latest = (pl.items || []).map((it) => ({
      id: it.snippet.resourceId.videoId,
      title: it.snippet.title,
      thumb: it.snippet.thumbnails?.high?.url || it.snippet.thumbnails?.medium?.url,
    }));
  } catch {}
  // Top 3 most-viewed videos (search costs 100 quota units; 4 runs/day is well within the free 10k)
  let top = [];
  try {
    const sr = await getJson(`https://www.googleapis.com/youtube/v3/search?part=id&channelId=${ch.id}&order=viewCount&type=video&maxResults=3&key=${YT_KEY}`);
    const ids = (sr.items || []).map((x) => x.id.videoId).join(",");
    if (ids) {
      const vs = await getJson(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${ids}&key=${YT_KEY}`);
      top = (vs.items || []).map((v) => ({ id: v.id, title: v.snippet.title, views: Number(v.statistics.viewCount) })).sort((a, b) => b.views - a.views);
    }
  } catch {}
  return {
    latest,
    top,
    name: ch.snippet.title,
    image: ch.snippet.thumbnails?.high?.url || ch.snippet.thumbnails?.default?.url,
    banner: ch.brandingSettings?.image?.bannerExternalUrl ? ch.brandingSettings.image.bannerExternalUrl + "=w1280" : null,
    subscribers: s.hiddenSubscriberCount ? null : Number(s.subscriberCount),
    views: Number(s.viewCount),
    videos: Number(s.videoCount),
  };
}

async function roblox(p) {
  let universeId = p.universeId;
  if (!universeId) {
    const u = await getJson(`https://apis.roblox.com/universes/v1/places/${p.placeId}/universe`);
    universeId = u.universeId;
  }
  if (!universeId) throw new Error("universe not found");
  const [games, votes, thumbs, icons] = await Promise.all([
    getJson(`https://games.roblox.com/v1/games?universeIds=${universeId}`),
    getJson(`https://games.roblox.com/v1/games/votes?universeIds=${universeId}`).catch(() => null),
    getJson(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${universeId}&countPerUniverse=1&size=768x432&format=Png`).catch(() => null),
    getJson(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${universeId}&size=512x512&format=Png`).catch(() => null),
  ]);
  const g = games.data?.[0];
  if (!g) throw new Error("game not found");
  const v = votes?.data?.[0];
  const likePct = v && v.upVotes + v.downVotes > 0 ? Math.round((v.upVotes / (v.upVotes + v.downVotes)) * 100) : null;
  return {
    name: g.name,
    image: thumbs?.data?.[0]?.thumbnails?.[0]?.imageUrl || null,
    icon: icons?.data?.[0]?.imageUrl || null,
    visits: g.visits,
    playing: g.playing,
    favorites: g.favoritedCount,
    likePct,
    maxPlayers: g.maxPlayers,
    updated: g.updated,
  };
}

const site = JSON.parse(await readFile(SITE, "utf8"));
let previous = {};
try { previous = JSON.parse(await readFile(OUT, "utf8")).projects || {}; } catch {}

const out = { fetchedAt: new Date().toISOString(), projects: {} };
for (const p of site.projects) {
  const fn = p.type === "youtube" ? youtube : p.type === "roblox" ? roblox : null;
  if (!fn) continue;
  const placeholder = p.type === "roblox" ? !p.placeId && !p.universeId : !p.channelId && !p.handle || /PLACEHOLDER/.test(p.channelId || "");
  if (placeholder) { if (previous[p.id]) out.projects[p.id] = previous[p.id]; console.log(`- ${p.id}: placeholder, skipped`); continue; }
  try {
    out.projects[p.id] = await fn(p);
    console.log(`✓ ${p.id}`);
  } catch (e) {
    // Keep the last good numbers so the site never shows blanks after a hiccup.
    if (previous[p.id]) out.projects[p.id] = { ...previous[p.id], stale: true };
    console.warn(`✗ ${p.id}: ${e.message}`);
  }
}
await writeFile(OUT, JSON.stringify(out, null, 2) + "\n");
console.log(`Wrote ${Object.keys(out.projects).length} project stats.`);
