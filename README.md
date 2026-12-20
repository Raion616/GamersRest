# GamersRest

GamersRest is a gaming-news and game-offers web application. It collects gaming news from an RSS feed, enriches articles with an LLM, stores articles and offers in SQLite, and displays them through a responsive browser interface.

## Features

- Browse current gaming-news articles.
- Open a full article page with category, date, image, summary, and source link.
- Filter articles by category and search article titles, summaries, and categories.
- Browse game offers and compare store prices, discounts, and coupons.
- Create an account and log in with client-side and server-side input validation.
- Persist articles, games, offers, and users in SQLite.
- Use JSON API responses between the browser and the Node.js backend.

## Technology

- Frontend: XHTML5, CSS, and vanilla JavaScript.
- Backend: Node.js and Express.
- Database: SQLite through `better-sqlite3`.
- Article source: IGN Games RSS feed.
- Offer source: IsThereAnyDeal RSS feed.
- Enrichment: OpenAI-compatible LLM API.

## Project layout

```text
View/                     Browser interface
  index.html              News homepage
  article.html            Single-article page
  offers.html             Game-offers page
  login.html              Login page
  signup.html             Account-registration page
  script.js               Browser behavior and API requests
  style.css               Site styling

Model/                    Server, database, and data jobs
  server.js               Main API server on port 3000
  db.js                   SQLite schema and article helpers
  Articles_Getter.js      Downloads the article RSS feed
  LLM_ENRICH.js           Enriches downloaded articles and saves them
  Offers_Getter.js        Downloads and saves game offers
  gamerrest.db            SQLite database, created/updated automatically
  llm/.env                Local API configuration, not committed to Git
```

## Requirements

- Node.js 24 or later.
- Internet access for article and offer refreshes.
- An OpenAI-compatible LLM endpoint, unless stub mode is used.
- An IDE or local static-file server to open the pages in `View/`.

## Install

From the project root:

```powershell
npm install axios cheerio dotenv express jsonwebtoken better-sqlite3 openai robots-parser zod
```

## Configure the LLM and JWT secret

Create or update `Model/llm/.env`. Keep this file private; it is ignored by Git.

```dotenv
LLM_BASE_URL=[https://your-llm-provider.example/v1](https://your-llm-provider.example/v1)
LLM_API_KEY=your-api-key
LLM_MODEL=your-model-name
JWT_SECRET=use-a-long-random-secret
```

For a no-cost local test of the enrichment flow, add this line instead of calling a real LLM:

```dotenv
LLM_STUB=1
```

Stub mode saves a sample summary and category. Remove `LLM_STUB=1` to use the configured LLM.

## Refresh the application data

Run these commands **from the `Model` folder**. This is important because `Articles_Getter.js` writes `enrich-feed.json` to the current folder and `LLM_ENRICH.js` reads it from `Model/`.

```powershell
cd Model
node Articles_Getter.js
node LLM_ENRICH.js
node Offers_Getter.js
```

What each command does:

1. `Articles_Getter.js` downloads the IGN Games RSS feed and writes `enrich-feed.json`.
2. `LLM_ENRICH.js` reads that feed, enriches new articles, and saves them to SQLite. Existing articles are skipped.
3. `Offers_Getter.js` downloads game offers from IsThereAnyDeal and saves or updates them in SQLite.

Each of these commands finishes and exits. The enrichment step can take time and may use LLM API quota when stub mode is disabled.

## Start the application

After refreshing data, keep the following command running from the `Model` folder:

```powershell
node server.js
```

The API starts at:

```text
http://localhost:3000
```

Then open `View/index.html` through your IDE's built-in local server. For example, in JetBrains IDEs, use the browser option for `View/index.html`. The frontend is configured to call the API at `http://localhost:3000`.

## API routes

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/articles` | Return all saved articles. |
| GET | `/articles/:id` | Return one article by numeric ID. |
| GET | `/games` | Return all games with offer summaries. |
| GET | `/offers` | Return all offers. |
| GET | `/offers?game_id=:id` | Return offers for one game. |
| POST | `/auth/signup` | Create an account after validation. |
| POST | `/auth/login` | Authenticate an existing account. |

## Validation

Signup validates all fields in the browser and on the server:

- Username: 3 to 20 characters; letters, numbers, and underscores only.
- Email: valid email format.
- Password: at least 6 characters, including uppercase, lowercase, and a number.
- Confirm password: must match the password.
- Username and email: must not already exist.

Login checks that both fields are supplied before querying the database and returns a clear error for invalid credentials.

## Troubleshooting

### The page says it cannot reach the API

Start the main server from `Model/` with `node server.js`, then reload the page.

### Enrichment cannot find `enrich-feed.json`

Run `Articles_Getter.js` from inside `Model/`, not from the repository root.

### The LLM enrichment fails

Check the `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL