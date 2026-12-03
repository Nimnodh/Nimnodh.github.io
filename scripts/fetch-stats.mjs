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

// ISO 8601 duration (PT1M5S) -> seconds
const secs = (d) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || "") || []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };

async function youtube(p) {
  if (!YT_KEY) throw new Error("YT_API_KEY not set");
  const q = p.channelId ? `id=${encodeURIComponent(p.channelId)}` : `forHandle=${encodeURIComponent(p.handle)}`;
  const data = await getJson(`https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,brandingSettings,contentDetails&${q}&key=${YT_KEY}`);
  const ch = data.items?.[0];
  if (!ch) throw new Error("channel not found");
  const s = ch.statistics;

  // Walk every upload (50 per page), then split long videos from Shorts.
  // Shorts are vertical and up to 3 minutes; anything 3:00 or shorter is counted as a Short.
  const uploads = ch.contentDetails.relatedPlaylists.uploads;
  const ids = [];
  let page = "";
  do {
    const pl = await getJson(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=${uploads}&key=${YT_KEY}${page ? `&pageToken=${page}` : ""}`);
    ids.push(...(pl.items || []).map((it) => it.contentDetails.videoId));
    page = pl.nextPageToken || "";
  } while (page && ids.length < 500);
  const vids = [];
  for (let i = 0; i < ids.length; i += 50) {
    const vs = await getJson(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${ids.slice(i, i + 50).join(",")}&key=${YT_KEY}`);
    vids.push(...(vs.items || []).map((v) => ({
      id: v.id, title: v.snippet.title, views: Number(v.statistics.viewCount || 0),
      published: v.snippet.publishedAt, short: secs(v.contentDetails.duration) <= 180,
      thumb: v.snippet.thumbnails?.high?.url,
    })));
  }
  const longs = vids.filter((v) => !v.short), shorts = vids.filter((v) => v.short);
  const total = (a) => a.reduce((t, v) => t + v.views, 0);
  const top3 = (a) => [...a].sort((x, y) => y.views - x.views).slice(0, 3).map(({ id, title, views }) => ({ id, title, views }));
  const newest = [...longs].sort((x, y) => String(y.published).localeCompare(String(x.published)));

  return {
    name: ch.snippet.title,
    image: ch.snippet.thumbnails?.high?.url || ch.snippet.thumbnails?.default?.url,
    banner: ch.brandingSettings?.image?.bannerExternalUrl ? ch.brandingSettings.image.bannerExternalUrl + "=w1280" : null,
    subscribers: s.hiddenSubscriberCount ? null : Number(s.subscriberCount),
    views: Number(s.viewCount),
    videos: Number(s.videoCount),
    longCount: longs.length, longViews: total(longs),
    shortCount: shorts.length, shortViews: total(shorts),
    latest: newest.slice(0, 1).map(({ id, title, thumb }) => ({ id, title, thumb })),
    topVideos: top3(longs),
    topShorts: top3(shorts),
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
    getJson(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${universeId}&countPerUniverse=10&size=768x432&format=Png`).catch(() => null),
    getJson(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${universeId}&size=512x512&format=Png`).catch(() => null),
  ]);
  const g = games.data?.[0];
  if (!g) throw new Error("game not found");
  const v = votes?.data?.[0];
  const likePct = v && v.upVotes + v.downVotes > 0 ? Math.round((v.upVotes / (v.upVotes + v.downVotes)) * 100) : null;
  return {
    name: g.name,
    image: thumbs?.data?.[0]?.thumbnails?.[0]?.imageUrl || null,
    images: (thumbs?.data?.[0]?.thumbnails || []).filter((t) => t.state === "Completed" && t.imageUrl).map((t) => t.imageUrl),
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
// Roblox studio totals: every experience listed (public, private and archived)
async function studio(st) {
  // The games API takes at most 50 ids per call
  const chunks = [];
  for (let i = 0; i < st.universeIds.length; i += 50) chunks.push(st.universeIds.slice(i, i + 50).join(","));
  const many = async (path) => ({ data: (await Promise.all(chunks.map((ids) => getJson(`https://games.roblox.com/v1/${path}?universeIds=${ids}`)))).flatMap((r) => r.data || []) });
  const [games, votes, group, icon] = await Promise.all([
    many("games"),
    many("games/votes").catch(() => null),
    st.groupId ? getJson(`https://groups.roblox.com/v1/groups/${st.groupId}`).catch(() => null) : null,
    st.groupId ? getJson(`https://thumbnails.roblox.com/v1/groups/icons?groupIds=${st.groupId}&size=150x150&format=Png`).catch(() => null) : null,
  ]);
  const g = games.data || [];
  if (!g.length) throw new Error("no games found");
  const sum = (list, k) => list.reduce((a, x) => a + (x[k] || 0), 0);
  const top = [...g].sort((a, b) => b.visits - a.visits)[0];
  return {
    visits: sum(g, "visits"),
    favorites: sum(g, "favoritedCount"),
    likes: votes ? sum(votes.data || [], "upVotes") : null,
    games: g.length,
    members: group?.memberCount ?? null,
    icon: icon?.data?.[0]?.imageUrl || null,
    top: top ? { name: top.name, visits: top.visits } : null,
  };
}
if (site.robloxStudio?.universeIds?.length) {
  try { out.studio = await studio(site.robloxStudio); console.log("✓ studio"); }
  catch (e) {
    let prev = null; try { prev = JSON.parse(await readFile(OUT, "utf8")).studio; } catch {}
    if (prev) out.studio = { ...prev, stale: true };
    console.warn(`✗ studio: ${e.message}`);
  }
}
await writeFile(OUT, JSON.stringify(out, null, 2) + "\n");
console.log(`Wrote ${Object.keys(out.projects).length} project stats.`);
