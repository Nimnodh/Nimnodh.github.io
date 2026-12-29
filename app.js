// Renders the whole site from data/site.json (your content) and
// data/stats.json (live numbers, refreshed by GitHub Actions).
(async function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
  const full = new Intl.NumberFormat("en");
  const fmt = (n) => (n == null || isNaN(n) ? "—" : n < 10000 ? full.format(Math.round(n)) : compact.format(n));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const load = (u) => fetch(u, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const [site, statsFile] = await Promise.all([load("data/site.json"), load("data/stats.json")]);
  const stats = statsFile.projects || {};
  // A project can carry "fallback" numbers that show until the first live fetch.
  (site.projects || []).forEach((p) => { if (p.fallback) stats[p.id] = { ...p.fallback, ...(stats[p.id] || {}) }; });
  const projects = site.projects || [];

  // ---------- Basics ----------
  document.title = site.tabTitle || (site.name ? `${site.name.split(" ")[0]} · Portfolio` : "Portfolio");
  document.querySelectorAll("[data-bind]").forEach((el) => { const v = site[el.dataset.bind]; if (v) el.textContent = v; });
  if (site.avatar) $("#avatar").src = site.avatar;
  $("#year").textContent = new Date().getFullYear();
  // About photo (optional)
  const ap = site.aboutPhoto;
  if (ap && ap.src) {
    $("#about-photo").innerHTML = `<a href="${esc(ap.src)}" class="lb" data-cap="${esc((ap.caption || "") + (ap.credit ? " · Photo: " + ap.credit : ""))}"><img src="${esc(ap.src)}" alt="${esc(ap.alt || "")}" loading="lazy" /></a>
      <figcaption>${esc(ap.caption || "")}${ap.credit ? `<span>📷 ${esc(ap.credit)}</span>` : ""}</figcaption>`;
    $("#about-photo").hidden = false;
  }

  $("#skills").innerHTML = (site.skills || []).map((s) => `<li>${esc(s)}</li>`).join("");
  if (site.email) {
    const er = $("#email-row");
    er.innerHTML = `<a class="email-btn" href="mailto:${esc(site.email)}"><span>✉</span><span class="addr">${esc(site.email)}</span></a><button class="copy-btn mono" type="button">copy</button>`;
    er.hidden = false;
    const btn = er.querySelector(".copy-btn");
    const flash = (t) => { btn.textContent = t; setTimeout(() => (btn.textContent = "copy"), 1800); };
    // Older trick that works where the Clipboard API is blocked (some in-app browsers, http pages).
    const legacyCopy = () => {
      const ta = document.createElement("textarea");
      ta.value = site.email; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, ta.value.length);
      let ok = false; try { ok = document.execCommand("copy"); } catch {}
      ta.remove(); return ok;
    };
    btn.addEventListener("click", async () => {
      let ok = false;
      try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(site.email); ok = true; } } catch {}
      if (!ok) ok = legacyCopy();
      if (ok) return flash("copied ✓");
      // Last resort: select the address so the visitor can copy it by hand.
      const r = document.createRange(); r.selectNodeContents(er.querySelector(".email-btn .addr")); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      flash("press Ctrl+C");
    });
  }
  $("#links").innerHTML = (site.links || []).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("");

  // ---------- Typed tagline ----------
  const phrases = (site.tagline || "").split("·").map((s) => s.trim()).filter(Boolean);
  const typedEl = $("#typed");
  if (reduced || phrases.length < 2) typedEl.textContent = site.tagline || "";
  else {
    let i = 0, j = 0, del = false;
    (function tick() {
      const w = phrases[i];
      typedEl.textContent = "> " + w.slice(0, j);
      if (!del && j++ === w.length) { del = true; return setTimeout(tick, 1600); }
      if (del && j-- === 0) { del = false; i = (i + 1) % phrases.length; }
      setTimeout(tick, del ? 35 : 70);
    })();
  }

  // ---------- Grouping ----------
  // youtube -> Creator Studio, roblox -> Game Lobby, event -> Events, anything else -> Projects Lab
  const zoneOf = (p) => ({ youtube: "youtube", roblox: "roblox", event: "events", experience: "experience" }[p.type] || "code");
  const groups = { youtube: [], roblox: [], code: [], events: [], experience: [] };
  projects.forEach((p) => groups[zoneOf(p)].push(p));

  // ---------- Totals ----------
  const sum = (arr, key) => arr.reduce((t, p) => t + (stats[p.id]?.[key] || 0), 0);
  // Hero slideshow: each slide is one headline area with its three strongest numbers
  const plats = (p) => p.platforms || [];
  const ytViews = sum(groups.youtube, "views") + groups.youtube.reduce((t, p) => t + plats(p).reduce((u, x) => u + (x.views || 0), 0), 0);
  const ytPlatforms = groups.youtube.reduce((t, p) => t + 1 + plats(p).length, 0);
  const bestVideo = Math.max(0, ...groups.youtube.flatMap((p) => { const s = stats[p.id] || {}; return [...(s.topVideos || []), ...(s.topShorts || []), ...(p.topClips || [])].map((x) => x.views || 0); }));
  const posted = sum(groups.youtube, "longCount") + sum(groups.youtube, "shortCount") + groups.youtube.reduce((t, p) => t + plats(p).reduce((u, x) => u + (x.posts || 0), 0), 0);
  const studio = site.robloxStudio ? { ...(site.robloxStudio.fallback || {}), ...(statsFile.studio || {}) } : {};
  const yt0 = groups.youtube[0];
  const slides = [
    yt0 && { tag: "NEW PROJECT", cls: "yt", href: "#youtube", text: `${yt0.title || ""}${yt0.statsLabel ? " · " + yt0.statsLabel : ""}`, stats: [
      { v: ytViews, l: `views across ${ytPlatforms} platforms`, a: "var(--pink)" },
      { v: bestVideo, l: "views on one video", a: "var(--violet)" },
      { v: posted, l: "videos & reels posted", a: "var(--cyan)" }] },
    studio.visits && groups.roblox.length && { tag: "MY STUDIO", cls: "rbx", href: "#roblox", text: `${site.robloxStudio.name} · Roblox games since ${site.robloxStudio.since || ""}`, stats: [
      { v: studio.visits, l: "game visits", a: "var(--rbx)" },
      { v: studio.members, l: "community members", a: "var(--cyan)" },
      { v: studio.favorites, l: "favourites", a: "var(--violet)" }] },
    { tag: "ACROSS EVERYTHING", cls: "all", href: "#events", text: "Videos, games, robots and competitions", stats: [
      { v: ytViews + (studio.visits || 0), l: "views & game visits", a: "var(--pink)" },
      { v: groups.events.length, l: "awards & events", a: "var(--amber, #fbbf24)" },
      { v: groups.code.length + groups.youtube.length + groups.roblox.length, l: "projects built", a: "var(--matrix)" }] },
  ].filter(Boolean).map((s) => ({ ...s, stats: s.stats.filter((t) => t.v > 0) })).filter((s) => s.stats.length);
  const hsBox = $("#totals");
  hsBox.innerHTML = `<div class="hs-track">${slides.map((s, i) => `<div class="hs-slide${i ? "" : " on"}" aria-hidden="${i ? "true" : "false"}">
      <a class="stats-label mono" href="${s.href}"><span class="new ${s.cls}">${esc(s.tag)}</span> ${esc(s.text)} <span class="arr">→</span></a>
      <div class="hero-stats">${s.stats.map((t) => `<div class="hs" style="--accent:${t.a}"><b data-count="${t.v}">${fmt(t.v)}</b><span>${esc(t.l)}</span></div>`).join("")}</div>
    </div>`).join("")}</div>
    ${slides.length > 1 ? `<div class="hs-dots">${slides.map((s, i) => `<button type="button" class="${i ? "" : "on"}" aria-label="Show ${esc(s.tag.toLowerCase())} stats"><i></i></button>`).join("")}</div>` : ""}`;
  const sEls = [...hsBox.querySelectorAll(".hs-slide")], dEls = [...hsBox.querySelectorAll(".hs-dots button")];
  let hsCur = 0, hsTimer = 0;
  const DWELL = 5500;
  function hsShow(n) {
    if (n === hsCur) return;
    sEls[hsCur].classList.remove("on"); sEls[hsCur].classList.add("out"); sEls[hsCur].setAttribute("aria-hidden", "true");
    const old = sEls[hsCur]; setTimeout(() => old.classList.remove("out"), 700);
    hsCur = n;
    sEls[hsCur].classList.add("on"); sEls[hsCur].setAttribute("aria-hidden", "false");
    sEls[hsCur].querySelectorAll("[data-count]").forEach(countUp);
    dEls.forEach((d, i) => d.classList.toggle("on", i === hsCur));
  }
  function hsPlay() { clearInterval(hsTimer); if (!reduced && sEls.length > 1) hsTimer = setInterval(() => hsShow((hsCur + 1) % sEls.length), DWELL); hsBox.style.setProperty("--dwell", DWELL + "ms"); }
  dEls.forEach((d, i) => d.addEventListener("click", () => { hsShow(i); hsPlay(); }));
  hsBox.addEventListener("mouseenter", () => { clearInterval(hsTimer); hsBox.classList.add("paused"); });
  hsBox.addEventListener("mouseleave", () => { hsBox.classList.remove("paused"); hsPlay(); });
  hsPlay();
  // hero is visible on load, so count the first slide up right away
  setTimeout(() => sEls[0]?.querySelectorAll("[data-count]").forEach((el) => countUp(el)), 400);
  const dfmt = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const stamp = statsFile.fetchedAt || site.statsUpdated;
  if (stamp) $("#updated").textContent = `// stats last updated ${dfmt(stamp)}`;

  // ---------- Zone picker ----------
  const tiles = [
    { id: "youtube", cls: "yt", k: "▶", t: "Creator Studio", s: ["YouTube channel", "YouTube channels"] },
    { id: "roblox", cls: "rbx", k: "◆", t: "Game Lobby", s: ["Roblox game", "Roblox games"] },
    { id: "code", cls: "code", k: ">_", t: "./projects_lab", s: ["personal & engineering project", "personal & engineering projects"] },
    { id: "events", cls: "ev", k: "★", t: "Awards & Events", s: ["award & event", "awards & events"] },
  ].filter((z) => groups[z.id].length);
  $("#zone-nav").innerHTML = tiles.map((z) => `<a class="zone-tile ${z.cls}" href="#${z.id}"><span class="k">${z.k}</span><span class="arrow">↗</span><span class="t">${z.t}</span><span class="s">${groups[z.id].length} ${z.s[groups[z.id].length === 1 ? 0 : 1]}</span></a>`).join("");
  tiles.forEach((z) => ($("#" + z.id).hidden = false));

  // Best short-form clips across platforms: manual entries (p.topClips) plus live YouTube Shorts.
  const topClips = (p, s) => [...(p.topClips || []), ...(s.topShorts || []).map((v) => ({ ...v, platform: "YouTube" }))]
    .sort((a, b) => b.views - a.views).slice(0, 3);
  const staleNote = (s) => (s?.stale ? `<span class="stale">(cached)</span>` : "");

  // ---------- YouTube ----------
  $("#yt-list").innerHTML = groups.youtube.map((p) => {
    const s = stats[p.id] || {};
    const top = (s.latest || [])[0];
    // maxresdefault is a true 16:9 frame (hqdefault has black bars); fall back if a video has none.
    const hq = top && top.id ? `https://i.ytimg.com/vi/${top.id}/hqdefault.jpg` : "";
    const img = p.image || (top && top.id ? `https://i.ytimg.com/vi/${top.id}/maxresdefault.jpg` : top && top.thumb) || s.banner || "assets/yt-placeholder.svg";
    const playUrl = top ? `https://www.youtube.com/watch?v=${top.id}` : p.url;
    const avatar = s.image || p.avatar || "assets/avatar.svg";
    const sub = p.url ? p.url + (p.url.includes("?") ? "&" : "?") + "sub_confirmation=1" : "#";
    return `<article class="yt-card reveal">
      <a class="player" href="${esc(playUrl)}" target="_blank" rel="noopener" aria-label="Watch ${esc(top ? top.title : p.title)} on YouTube">
        <span class="backdrop" style="background-image:url('${esc(img)}')"></span>
        <img src="${esc(img)}" alt="" loading="lazy" ${hq ? `onerror="this.onerror=null;this.src='${esc(hq)}';this.previousElementSibling.style.backgroundImage='url(${esc(hq)})'"` : ""} />
        <span class="play"></span>
        <span class="bar"><span>▶ ❚❚</span><span class="track"></span><span>${top ? "NEW" : "LIVE"}</span></span>
      </a>
      <div class="studio">
        <div class="who"><img src="${esc(avatar)}" alt="" loading="lazy" /><div><h3>${esc(s.name || p.title)}</h3><div class="h">${esc(p.handle || "")}</div></div></div>
        ${p.badge ? `<span class="ai-badge mono">✦ ${esc(p.badge)}</span>` : ""}
        <p>${esc(p.description)}</p>
        ${s.subscribers != null ? `<div class="subcount"><div class="l">Subscribers ${staleNote(s)}</div><div class="v" data-count="${s.subscribers}">0</div></div>` : ""}
        <div class="yt-mini">
          ${s.longCount != null ? `<div><span class="k mono">▶ VIDEOS</span><b data-count="${s.longViews}">${fmt(s.longViews)}</b><span>views · ${fmt(s.longCount)} uploaded</span></div>` : ""}
          ${s.shortCount != null ? (() => { const pv = (p.platforms || []).reduce((t, x) => t + (x.views || 0), 0), pc = (p.platforms || []).reduce((t, x) => t + (x.posts || 0), 0); return `<div><span class="k mono">⚡ SHORTS & REELS</span><b data-count="${s.shortViews + pv}">${fmt(s.shortViews + pv)}</b><span>views · ${fmt(s.shortCount + pc)} uploaded · all platforms</span></div>`; })() : ""}
          ${s.longCount == null && s.views ? `<div><b data-count="${s.views}">${fmt(s.views)}</b><span>Total views</span></div>` : ""}
        </div>
        <div class="follow-row">
          <a class="btn-sub" href="${esc(sub)}" target="_blank" rel="noopener">Subscribe</a>
          ${(p.platforms || []).map((x) => `<a class="btn-follow ${esc((x.name || "").toLowerCase())}" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>`).join("")}
        </div>
      </div>
      ${p.pipeline ? `<div class="yt-extra"><div class="yt-latest-h mono">How it's made</div><ol class="pipeline">${p.pipeline.map((st, i) => `<li><span class="n mono">${String(i + 1).padStart(2, "0")}</span><b>${esc(st.step)}</b><span>${esc(st.detail || "")}</span></li>`).join("")}</ol></div>` : ""}
      ${p.platforms ? `<div class="yt-extra"><div class="yt-latest-h mono">Everywhere it's posted</div><div class="platforms">
        <a class="plat yt" href="${esc(p.url)}" target="_blank" rel="noopener"><span class="pn">YouTube</span><b>${fmt(s.views)}</b><span class="info">views · ${fmt(s.subscribers)} subscribers</span></a>
        ${p.platforms.map((x) => { const main = x.views ? ["views", x.views] : x.likes ? ["likes", x.likes] : x.followers ? ["followers", x.followers] : null; const extra = [x.views && x.likes && `${fmt(x.likes)} likes`, x.followers && main?.[0] !== "followers" && `${fmt(x.followers)} followers`, x.posts && `${fmt(x.posts)} posts`].filter(Boolean).join(" · "); return `<a class="plat ${esc((x.name || "").toLowerCase())}" href="${esc(x.url)}" target="_blank" rel="noopener"><span class="pn">${esc(x.name)}</span><b>${main ? fmt(main[1]) : "→"}</b><span class="info">${main ? main[0] : "Follow"}${extra ? " · " + extra : ""}</span>${x.asOf ? `<span class="asof mono">updated ${dfmt(x.asOf)}</span>` : ""}</a>`; }).join("")}
      </div></div>` : ""}
      ${[["Most viewed videos", s.topVideos, "watch?v="], ["Most viewed Shorts & Reels · all platforms", topClips(p, s), "shorts/"]].filter(([, l]) => (l || []).length).map(([h, list, path]) => `<div class="yt-extra"><div class="yt-latest-h mono">${h}</div><div class="yt-row">${list.map((v, i) => `<a class="yt-vid" href="${esc(v.url || `https://www.youtube.com/${path}${v.id}`)}" target="_blank" rel="noopener"><span class="thumb"><img src="https://i.ytimg.com/vi/${esc(v.thumbId || v.id)}/hqdefault.jpg" alt="" loading="lazy" /><span class="rank">#${i + 1}</span>${v.platform ? `<span class="pf ${esc(v.platform.toLowerCase())}">${esc(v.platform)}</span>` : ""}<span class="vc">${fmt(v.views)} views</span></span><span>${esc(v.title)}</span></a>`).join("")}</div></div>`).join("")}
    </article>`;
  }).join("");

  // ---------- Roblox ----------
  $("#rbx-list").innerHTML = groups.roblox.map((p) => {
    const s = stats[p.id] || {};
    const thumb = p.image || s.image || "assets/rbx-placeholder.svg";
    const imgs = p.image ? [p.image] : (s.images || []).length ? s.images : [thumb];
    const live = s.playing > 0; // only show players online when someone is actually playing
    const icon = s.icon || p.icon || "assets/rbx-icon.svg";
    const url = p.url || (p.placeId ? `https://www.roblox.com/games/${p.placeId}` : "#");
    return `<article class="rbx-card reveal">
      <div class="shot">
        ${imgs.map((src, i) => `<span class="backdrop${i ? "" : " on"}" style="background-image:url('${esc(src)}')"></span>`).join("")}
        ${imgs.map((src, i) => `<img class="thumb${i ? "" : " on"}" src="${esc(src)}" alt="${i ? "" : esc(p.title) + " thumbnail"}" loading="lazy" />`).join("")}
        ${live ? `<span class="online">${fmt(s.playing)} ONLINE</span>` : ""}
        <img class="ico" src="${esc(icon)}" alt="" loading="lazy" />
      </div>
      <div class="inner">
        <h3>${esc(s.name || p.title)} ${staleNote(s)}</h3>
        ${p.studio || p.genre ? `<div class="rbx-meta">${[p.studio && "by " + esc(p.studio), p.genre && esc(p.genre), p.launched && "launched " + esc(dfmt(p.launched))].filter(Boolean).join(" · ")}</div>` : ""}
        <p>${esc(p.description)}</p>
        ${p.hideScore ? "" : `<div class="score">
          <div><div class="l">VISITS</div><div class="v y" data-count="${s.visits ?? ""}">${fmt(s.visits)}</div></div>
          ${live ? `<div><div class="l">PLAYING</div><div class="v g" data-count="${s.playing}">${fmt(s.playing)}</div></div>` : ""}
          <div><div class="l">FAVORITES</div><div class="v p" data-count="${s.favorites ?? ""}">${fmt(s.favorites)}</div></div>
          <div><div class="l">LIKES</div><div class="v">${s.likePct == null ? "—" : s.likePct + "%"}</div></div>
        </div>`}
        ${(p.highlights || []).length ? `<div class="rbx-hl">${p.highlights.map((h) => `<div><b>${esc(h.v)}</b><span>${esc(h.l)}</span></div>`).join("")}</div>${p.highlightsNote ? `<div class="rbx-note">${esc(p.highlightsNote)}</div>` : ""}` : ""}
        <a class="btn-play" href="${esc(url)}" target="_blank" rel="noopener">▶ PLAY</a>
      </div>
    </article>`;
  }).join("");

  // Studio banner: totals across every game the studio has made
  const rs = site.robloxStudio;
  if (rs && groups.roblox.length) {
    const t = { ...(rs.fallback || {}), ...(statsFile.studio || {}) };
    const tiles = [["TOTAL VISITS", t.visits, "y"], ["STUDIO MEMBERS", t.members, "g"], ["TOTAL FAVORITES", t.favorites, "p"], ["TOTAL LIKES", t.likes, ""]].filter(([, v]) => v);
    const el = document.createElement("div");
    el.className = "rbx-studio reveal";
    el.innerHTML = `<div class="who">
        ${t.icon ? `<img src="${esc(t.icon)}" alt="${esc(rs.name)} logo" loading="lazy" />` : ""}
        <div><div class="l">MY STUDIO${rs.since ? " · SINCE " + esc(rs.since) : ""}</div><h3>${esc(rs.name)}</h3><p>${esc(rs.tagline || "")}</p>
        ${t.top ? `<p class="best">🏆 Biggest hit: <b>${esc(rs.best || t.top.name)}</b> · ${fmt(t.top.visits)} visits</p>` : ""}</div>
      </div>
      <div class="score">${tiles.map(([l, v, c]) => `<div><div class="l">${l}</div><div class="v ${c}" data-count="${v}">${fmt(v)}</div></div>`).join("")}</div>
      ${rs.url ? `<a class="studio-link mono" href="${esc(rs.url)}" target="_blank" rel="noopener">View studio on Roblox →</a>` : ""}
      <div class="rbx-note">${esc((rs.note || "Totals across {n} experiences, including older and archived games.").replace("{n}", t.games || "all"))}</div>`;
    $("#rbx-list").before(el);
  }

  // Rotate through each game's thumbnails (crossfade), pausing while off screen
  document.querySelectorAll(".rbx-card .shot").forEach((shot) => {
    const imgs = shot.querySelectorAll("img.thumb"), bds = shot.querySelectorAll(".backdrop");
    if (imgs.length < 2) return;
    let i = 0, visible = false;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(shot);
    const show = (n, on) => { imgs[n].classList.toggle("on", on); bds[n]?.classList.toggle("on", on); };
    setInterval(() => {
      if (!visible || document.hidden) return;
      show(i, false); i = (i + 1) % imgs.length; show(i, true);
    }, 4500);
  });

  // ---------- Code ----------
  $("#code-list").innerHTML = groups.code.map((p) => {
    const slug = (p.id || "project").replace(/[^a-z0-9-_]/gi, "");
    const tags = (p.tags || []).map((t) => `<span class="t">${esc(t)}</span>`).join("");
    const links = [p.url && `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.linkLabel || "open")}</a>`, p.repo && `<a href="${esc(p.repo)}" target="_blank" rel="noopener">source</a>`].filter(Boolean).join("  ");
    return `<article class="term reveal">
      <div class="bar"><i></i><i></i><i></i><span>~/projects/${esc(slug)}</span></div>
      ${p.image ? `<div class="shot${p.imageIsLogo ? " logo" : ""}"><img src="${esc(p.image)}" alt="" loading="lazy" /></div>` : ""}
      <pre><span class="p">$</span> cat README.md
<b>${esc(p.title)}</b>
<span class="c"># ${esc(p.description)}</span>
${tags ? `\n<span class="p">$</span> ls stack/\n${tags}\n` : ""}${links ? `\n<span class="p">$</span> open\n${links}\n` : ""}
<span class="p">$</span> <span class="cur"></span></pre>
    </article>`;
  }).join("");

  // ---------- Events (newest first, upcoming highlighted) ----------
  const today = new Date().toISOString().slice(0, 10);
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  // Event photos: first one is the cover, the rest a thumbnail strip; all open in the lightbox.
  const evPhotos = (p) => {
    const ph = (p.photos || []).length ? p.photos : p.image ? [{ src: p.image, alt: "" }] : [];
    if (!ph.length) return "";
    const cap = (x) => esc((x.alt || p.title) + (p.photoCredit ? " · Photo: " + p.photoCredit : ""));
    const link = (x, cls, w) => `<a href="${esc(x.src)}" class="lb ${cls}" data-gal="${esc(p.id)}" data-cap="${cap(x)}"><img src="${esc(x.thumb || x.src)}" alt="${esc(x.alt || "")}" loading="lazy" /></a>`;
    return `<figure class="ev-photos">
      <div class="reel ${p.photoLayout === "grid" ? "bento" : ""}">${ph.map((x, i) => link(x, i === 0 ? "first" : "", 480)).join("")}</div>
      <figcaption><span>${ph.length} photo${ph.length > 1 ? "s" : ""} · click to view</span>${p.photoCredit ? `<span>📷 ${esc(p.photoCredit)}</span>` : ""}</figcaption>
    </figure>`;
  };
  $("#ev-list").innerHTML = groups.events.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map((p) => {
    const [y, m] = String(p.date || "").split("-");
    const up = (p.date || "") >= today;
    const wm = p.logo ? `<img class="ev-wm logo" src="${esc(p.logo)}" alt="" aria-hidden="true" />` : p.mark ? `<span class="ev-wm mark" aria-hidden="true">${esc(p.mark)}</span>` : "";
    return `<li class="ev reveal ${up ? "upcoming" : ""}"><article class="pass">${wm}
      <div class="date"><span class="m">${esc(months[+m - 1] || "")}</span><span class="y">${esc(y || "")}</span></div>
      <div class="info">
        <span class="role ${up ? "up" : ""}">${up ? "Upcoming · " : ""}${esc(p.role || "Attended")}</span>
        <h3>${esc(p.title)}</h3>
        ${p.location ? `<div class="where"><span>📍 ${esc(p.location)}</span></div>` : ""}
        <p>${esc(p.description)}</p>
        ${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">View event →</a>` : ""}
      </div>
      ${evPhotos(p)}
    </article></li>`;
  }).join("");

  // Zones are hidden until rendered, so jump to a #zone link now that they exist.
  try { if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView(); } catch {}

  // ---------- Experience ----------
  $("#exp-list").innerHTML = groups.experience.map((p) => `<li class="exp reveal">
      <div class="when mono">${esc(p.start || "")}${p.end ? " – " + esc(p.end) : ""}</div>
      <div class="what">${p.logo ? `<img class="exp-logo" src="${esc(p.logo)}" alt="${esc(p.org)} logo" loading="lazy" />` : ""}<h3>${esc(p.role)}</h3><div class="org">${esc(p.org)}${p.location ? ` · <span>${esc(p.location)}</span>` : ""}</div>
      ${(p.points || []).length ? `<ul>${p.points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>
    </li>`).join("");
  $("#experience").hidden = !groups.experience.length;
  $("#certs").innerHTML = (site.certifications || []).map((c) => `<li class="reveal"><b>${esc(c.name)}</b><span>${esc(c.issuer || "")}${c.date ? " · " + esc(c.date) : ""}</span></li>`).join("");

  // ---------- Count-up numbers ----------
  function countUp(el) {
    const target = parseFloat(el.dataset.count);
    if (isNaN(target)) return;
    if (reduced) return (el.textContent = fmt(target));
    const t0 = performance.now(), dur = 1600;
    (function step(t) {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      el.textContent = fmt(target * e);
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }

  // ---------- Scroll reveal ----------
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (!en.isIntersecting) return;
    en.target.classList.add("in");
    en.target.querySelectorAll("[data-count]").forEach(countUp);
    if (en.target.matches("[data-count]")) countUp(en.target);
    io.unobserve(en.target);
  }), { threshold: 0.15 });
  document.querySelectorAll(".reveal").forEach((el, i) => { el.style.transitionDelay = `${(i % 4) * 70}ms`; io.observe(el); });

  // ---------- Cursor glow + tilt (desktop only) ----------
  if (matchMedia("(pointer: fine)").matches && !reduced) {
    const glow = $(".cursor-glow");
    addEventListener("pointermove", (e) => { glow.style.left = e.clientX + "px"; glow.style.top = e.clientY + "px"; }, { passive: true });
    document.querySelectorAll(".tilt").forEach((el) => {
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = `perspective(900px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg)`;
      });
      el.addEventListener("pointerleave", () => (el.style.transform = ""));
    });
  }

  // ---------- Lightbox for photos ----------
  const box = document.createElement("div");
  box.className = "lightbox"; box.hidden = true;
  box.innerHTML = `<button class="lb-x" aria-label="Close">×</button><button class="lb-prev" aria-label="Previous">‹</button><img alt="" /><button class="lb-next" aria-label="Next">›</button><p></p>`;
  document.body.appendChild(box);
  let gal = [], gi = 0;
  const show = () => { const a = gal[gi]; box.querySelector("img").src = a.getAttribute("href"); box.querySelector("img").alt = a.querySelector("img")?.alt || ""; box.querySelector("p").textContent = a.dataset.cap || ""; box.classList.toggle("single", gal.length < 2); };
  const close = () => { box.hidden = true; document.body.style.overflow = ""; };
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a.lb");
    if (!a) return;
    e.preventDefault();
    gal = a.dataset.gal ? [...document.querySelectorAll(`a.lb[data-gal="${CSS.escape(a.dataset.gal)}"]`)] : [a];
    gi = gal.indexOf(a); show(); box.hidden = false; document.body.style.overflow = "hidden";
  });
  const step = (n) => { gi = (gi + n + gal.length) % gal.length; show(); };
  box.querySelector(".lb-prev").onclick = (e) => { e.stopPropagation(); step(-1); };
  box.querySelector(".lb-next").onclick = (e) => { e.stopPropagation(); step(1); };
  box.addEventListener("click", (e) => { if (e.target === box || e.target.classList.contains("lb-x")) close(); });
  addEventListener("keydown", (e) => { if (box.hidden) return; if (e.key === "Escape") close(); if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); });

  // ---------- Smooth mouse-wheel scrolling ----------
  // Touchpads and phones already scroll smoothly, so only notched mouse wheels are eased.
  if (!reduced && matchMedia("(pointer: fine)").matches) {
    let target = scrollY, cur = scrollY, raf = 0;
    const maxY = () => document.documentElement.scrollHeight - innerHeight;
    const step = () => {
      cur += (target - cur) * 0.14;
      if (Math.abs(target - cur) < 0.6) cur = target;
      window.scrollTo({ top: cur, behavior: "instant" });
      raf = cur === target ? 0 : requestAnimationFrame(step);
    };
    addEventListener("wheel", (e) => {
      const notched = e.deltaMode === 1 || (Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY) && !e.deltaX);
      if (!notched || e.ctrlKey || !box.hidden) return;
      e.preventDefault();
      if (!raf) target = cur = scrollY;
      target = Math.max(0, Math.min(maxY(), target + e.deltaY * (e.deltaMode === 1 ? 40 : 1)));
      if (!raf) raf = requestAnimationFrame(step);
    }, { passive: false });
    addEventListener("scroll", () => { if (!raf) target = cur = scrollY; }, { passive: true });
  }
  // ---------- Starfield (drawn once, cheap) ----------
  const sc = $("#stars"), sx = sc.getContext("2d");
  function stars() {
    sc.width = innerWidth; sc.height = innerHeight; sx.clearRect(0, 0, sc.width, sc.height);
    for (let i = 0; i < 120; i++) { sx.fillStyle = `rgba(255,255,255,${Math.random() * 0.5})`; sx.fillRect(Math.random() * sc.width, Math.random() * sc.height, 1.2, 1.2); }
  }
  stars(); addEventListener("resize", stars);

  // ---------- Matrix rain (only while the code zone is on screen) ----------
  const mc = $("#matrix");
  if (mc && groups.code.length && !reduced) {
    const mx = mc.getContext("2d"), chars = "アイウエオカキクケコサシスセソ0123456789{}<>/$#;=".split("");
    let cols = [], run = false, raf;
    const size = () => { mc.width = mc.offsetWidth; mc.height = mc.offsetHeight; cols = Array(Math.ceil(mc.width / 16)).fill(0).map(() => Math.random() * -50); };
    const draw = () => {
      mx.fillStyle = "rgba(2,6,4,.12)"; mx.fillRect(0, 0, mc.width, mc.height);
      mx.fillStyle = "#39ff8a"; mx.font = "14px JetBrains Mono, monospace";
      cols.forEach((y, i) => { mx.fillText(chars[(Math.random() * chars.length) | 0], i * 16, y * 16); cols[i] = y * 16 > mc.height && Math.random() > 0.975 ? 0 : y + 1; });
      if (run) raf = setTimeout(() => requestAnimationFrame(draw), 50);
    };
    size(); addEventListener("resize", size);
    new IntersectionObserver(([e]) => { run = e.isIntersecting; clearTimeout(raf); if (run) draw(); }).observe(mc);
  }
})();
