# ADHN

**Hacker News, calm and clear.** An unofficial, ADHD-friendly reader for [Hacker News](https://news.ycombinator.com).

Not affiliated with Hacker News or Y Combinator.

## How it works

A GitHub Action runs every 30 minutes. It fetches the top stories from the
[official HN API](https://github.com/HackerNews/API), reads each linked article
and the top comments, and asks [Groq](https://groq.com) for a one-sentence summary,
a topic and a short summary of the discussion, in every supported language.
Summaries are cached, so each post is only summarized once. Then it builds a static
[Astro](https://astro.build) site and deploys it to GitHub Pages.

The Action needs a repository secret `GROQ_API_KEY`. Without it, the site works
without summaries. Optional: a repository variable `GROQ_MODEL` (default `openai/gpt-oss-120b`).

"Worth reading the comments" is only shown when the AI says so **and** a fixed rule agrees
(at least 15 different commenters and reply chains at least 4 levels deep).

## Development

Put your Groq key into `.env` (never committed):

```
GROQ_API_KEY=...
```

```sh
npm install
npm run dev     # fetches the feed, then starts the dev server
npm run build   # builds the site into dist/ (run `npm run feed` first)
```

## Adding a language

1. Copy `src/i18n/en.json` to `src/i18n/<code>.json` (for example `fr.json`) and translate it.
2. Add the code to `locales` in `i18n.config.mjs`.
3. Open a pull request.

## License

MIT
