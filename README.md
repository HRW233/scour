# SCOUR — eBay + web scourer

**Live:** <https://scour-ou3k8y.freebuff.site> — the deployment currently runs without API keys, so searches explain the missing configuration instead of inventing listings.

Describe what you want in plain English. SCOUR reads your request, searches live **eBay** listings and the **wider web** in parallel, then shows one ranked, de-duplicated board with real prices, shipping, total cost and direct links.

Type things like:

- `cheap used Nikon 50mm lens under $120`
- `vintage Pyrex mixing bowl set`
- `standing desk 60 inch, local pickup near me`
- `rare Nintendo 64 games`

SCOUR is a discovery and comparison tool. It never takes payments, never bids, never buys, and never makes up a listing. Every card comes from a real API response and links back to its source.

---

## What you need

- [Node.js](https://nodejs.org) 20 or newer
- An eBay developer account (free)
- A Brave Search API key (free plan is enough) — optional, the app runs eBay-only without it

No database, no accounts, no paid extras.

---

## 1. Get the two API keys

### eBay (required for eBay results)

1. Go to <https://developer.ebay.com/> and sign in (a normal eBay account works).
2. Open **Hi [name] → Application keys** (or <https://developer.ebay.com/my/keys>).
3. Under **Production**, create an application keyset if you do not have one.
4. Copy two values:
   - **App ID (Client ID)** → this is `EBAY_CLIENT_ID`
   - **Cert ID (Client Secret)** → this is `EBAY_CLIENT_SECRET`

That is all. SCOUR requests its own OAuth token server-side with the client-credentials grant and caches it in memory until two minutes before it expires.

> If you use a Sandbox keyset instead, also set `EBAY_ENV=sandbox`.

### Web search (optional, recommended)

1. Go to <https://api.search.brave.com/app/keys> and create a free account.
2. Subscribe to the **Free** plan and copy the API key.
3. That value is `WEB_SEARCH_API_KEY`.

Without this key SCOUR still works: it searches eBay only and shows a visible banner saying web search is off. It never silently returns an empty page.

---

## 2. Run it on your computer

```bash
git clone <your-repo-url>
cd scour
npm install
cp .env.example .env.local
```

Open `.env.local` and fill in your values:

```dotenv
EBAY_CLIENT_ID=your-client-id
EBAY_CLIENT_SECRET=your-client-secret
WEB_SEARCH_API_KEY=your-brave-key

# optional
EBAY_MARKETPLACE_ID=EBAY_US
EBAY_ENV=production
```

Then:

```bash
npm run dev
```

Open <http://localhost:3000>, type a request, press **Scour**.

### Run without any keys (UI preview only)

```bash
DEMO=1 npm run dev
```

With `DEMO=1` and no keys, SCOUR shows clearly labelled **DEMO DATA** cards so you can work on the interface. This is only for local development. Never set `DEMO` on a public deployment — the cards are generated, not real listings.

Useful checks:

```bash
npm run typecheck   # TypeScript strict, zero errors
npm run lint        # ESLint, zero errors
npm run build       # production build
curl http://localhost:3000/api/health
```

---

## 3. Deploy to Vercel (free tier)

1. Push the project to a GitHub repository (see below if you have not done this yet).
2. Go to <https://vercel.com/new>, choose **Import Git Repository**, and pick the repo.
3. Framework preset: **Next.js**. Leave the build settings alone.
4. Open **Environment Variables** and add these names for **Production** and **Preview**:

   | Name | Value |
   | --- | --- |
   | `EBAY_CLIENT_ID` | your eBay App ID |
   | `EBAY_CLIENT_SECRET` | your eBay Cert ID |
   | `WEB_SEARCH_API_KEY` | your Brave Search key |
   | `EBAY_MARKETPLACE_ID` | `EBAY_US` (or another marketplace) |
   | `EBAY_ENV` | `production` (or `sandbox`) |

   Do **not** add `DEMO`.
5. Click **Deploy**.
6. When it finishes, open `https://your-site.vercel.app/api/health`. You should see:

   ```json
   { "ok": true, "sources": { "ebay": { "configured": true }, "web": { "configured": true } } }
   ```

   Booleans only — the endpoint never exposes key values.

### Push to GitHub for the first time

```bash
git init
git add .
git commit -m "Build SCOUR"
git branch -M main
git remote add origin https://github.com/<you>/scour.git
git push -u origin main
```

Never commit `.env.local`, `.env`, or any real key. The included `.gitignore` already excludes them; `.env.example` only contains names.

---

## How it works

```
Browser (typed query, filters)
        │  POST /api/search
        ▼
Parse plan  →  fetch eBay + web in parallel (6s per source)  →  normalize
        →  de-duplicate  →  relevance + deal score  →  sort  →  JSON
```

- **Query understanding** is rule-based and server-side (no LLM needed). It extracts a price ceiling/floor, condition, buying format, country, exclusions and local pickup, and shows every guess as an editable chip above the results. Nothing is hidden.
- **eBay** uses only the official Browse API (`/buy/browse/v1/item_summary/search`) with a cached OAuth token. No HTML scraping, no browser automation, no login.
- **Web** uses one provider behind an adapter (`src/lib/webClient.ts`), Brave Search by default. eBay domains are filtered out of web results so the board is not flooded with duplicates.
- **Total price** is item price plus known shipping. When shipping is unknown, the total is left empty and the card says "shipping unknown" instead of pretending it is free.
- **Deal score** compares total price against the median of comparable results after removing IQR outliers. Labels only appear when at least four comparable prices exist: *Great deal* (≤80% of median), *Fair price* (80–105%), *Above market* (>105%).
- **Cross-source de-duplication** matches title tokens plus a price within 3% and attaches the web copy to the eBay card as "also seen".
- **Paging** asks eBay for up to 50 items per page and supports Load more via `limit`/`offset`. Web results are fetched for page one only.
- **Caching** keeps identical plans for 60 seconds in memory. **Rate limiting** is 20 searches per minute per IP, returning HTTP 429 with a readable message.
- **Saved searches, recent searches and grid/list preference** live in `localStorage`. CSV export happens in the browser.

### Source limits that are shown, not hidden

- eBay needs a ZIP code for local-pickup radius search. Without one, the pickup toggle shows a note and does not pretend to filter by distance.
- Excluded terms ("not 3D printed") are removed after fetching, because the Browse API has no exclusion parameter. The chip and note say so.
- Currency is displayed as returned. No exchange rate is ever invented, so a GBP listing shows GBP.
- Relevance, deal labels and "why this" chips are computed only from returned fields.

---

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `EBAY_CLIENT_ID` | yes (for eBay) | eBay App ID |
| `EBAY_CLIENT_SECRET` | yes (for eBay) | eBay Cert ID |
| `EBAY_MARKETPLACE_ID` | no | Defaults to `EBAY_US` |
| `EBAY_ENV` | no | `production` (default) or `sandbox` |
| `WEB_SEARCH_API_KEY` | no | Brave Search API key |
| `DEMO` | no | `1` shows labelled fake cards **locally only** |

---

## Project structure

```
src/app/                 layout, single page, API routes (/api/search, /api/health)
src/components/          search form, chips, filter rail, cards, drawer, states
src/lib/queryParse.ts    plain-language → SearchPlan
src/lib/ebayClient.ts    OAuth token cache + Browse API search
src/lib/webClient.ts     Brave Search adapter
src/lib/normalize.ts     one Listing shape, merging, de-duplication
src/lib/rank.ts          relevance, IQR deal score, sorting
src/lib/cache.ts         TTL + LRU cache
src/lib/rateLimit.ts     per-IP fixed window
src/lib/searchService.ts parallel orchestration and typed failures
```

---

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Banner says "No data sources are configured" | Neither key is set. Add them to `.env.local` or your host's environment variables and restart/redeploy. |
| "eBay rejected the API credentials" | Production keys used with `EBAY_ENV=sandbox`, or the wrong keyset. |
| "Web search key was rejected" | The Brave key is wrong or has no active subscription. |
| "You have run 20 searches in the last minute" | The per-IP rate limit. Wait a minute and retry. |
| Results look cached for a minute | Intentional 60-second cache for identical queries. |
| No local pickup results | Add a ZIP code in the filter rail so eBay can apply its pickup radius. |

Prices and availability change constantly. The eBay listing page (or the linked web page) is always the source of truth.
