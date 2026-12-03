# Personal website

A fast, static portfolio with themed zones and live stats. No frameworks, no build step, free to host forever on GitHub Pages.

## How to update it

Almost everything lives in **`data/site.json`**. Edit it on github.com (pencil icon), commit, and the site redeploys in about a minute.

- `name`, `tagline` (parts separated by `·` get typed out one by one), `bio`, `location`, `skills`, `links`
- `avatar`: put an image in `assets/` and point to it, e.g. `"assets/me.jpg"`
- `projects`: a list. The `type` decides which themed zone it appears in:

| type      | Zone             | Required fields                         | Live stats                                    |
|-----------|------------------|-----------------------------------------|-----------------------------------------------|
| `youtube` | Creator Studio   | `id`, `title`, `channelId` (or `handle`), `url` | subscribers, total views, video count, avatar, banner |
| `roblox`  | Game Lobby       | `id`, `title`, `placeId` (number in the game URL) | visits, playing now, favorites, like %, thumbnail, icon |
| `event`   | Events timeline  | `id`, `title`, `date` (`YYYY-MM-DD`)    | none (future dates show as "Upcoming")         |
| anything else (`code`, `personal`, …) | Projects Lab (terminal) | `id`, `title` | none |

Optional on any project: `description`, `url`, `image`, `tags` (list), `repo`, `role` and `location` (events).

Event photos: put compressed JPEGs in `assets/events/` and add `"photos": [{"src": "assets/events/x.jpg", "thumb": "assets/events/x-sm.jpg", "alt": "..."}]` plus an optional `"photoCredit"`. Photos show as a scrolling strip; add `"photoLayout": "grid"` for a mosaic (best with 7 photos, first one tall). All open full-size when clicked. Add `"logo": "assets/events/x.png"` (transparent PNG) or `"mark": "TEXT"` for a faint watermark behind the event card. `aboutPhoto` (`src`, `alt`, `caption`, `credit`) adds a photo card to About.

Every `id` must be unique.

## How live stats work

`.github/workflows/deploy.yml` runs on every push and every 6 hours. It runs `scripts/fetch-stats.mjs`, which calls the YouTube and Roblox APIs and writes `data/stats.json`, then deploys the site. The browser only ever reads that JSON, so no API key is exposed. If an API call fails, the last good numbers are kept.

### One-time setup

1. **Pages**: repo Settings → Pages → Source: **GitHub Actions**.
2. **YouTube key** (free): Google Cloud Console → new project → enable *YouTube Data API v3* → Credentials → *API key*. Restrict it to the YouTube Data API. Then in the repo: Settings → Secrets and variables → Actions → New secret named `YT_API_KEY`.
3. Roblox needs no key.

Note: GitHub pauses scheduled workflows after 60 days with no commits. Any small edit (or running the workflow manually from the Actions tab) restarts it.

## Custom domain

Add a file named `CNAME` containing your domain (e.g. `yourname.is-a.dev`), point the domain's DNS at `<username>.github.io`, then tick *Enforce HTTPS* in Settings → Pages.

## Preview locally

```
python3 -m http.server 8000
```
then open http://localhost:8000. `data/stats.json` ships with sample numbers until the first real run.
