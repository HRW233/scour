# SCOUR — eBay + web scourer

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
matching .env.example` only contains names.
---

## How it works
