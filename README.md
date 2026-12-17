# ADHN

**Hacker News, calm and clear.** An unofficial, ADHD-friendly reader for [Hacker News](https://news.ycombinator.com).

Not affiliated with Hacker News or Y Combinator.

## How it works

A GitHub Action runs twice a day (12:00 and 24:00 German time). It fetches the top stories from the
[official HN API](https://github.com/HackerNews/API), reads each linked article
and the top comments, and asks [Groq](https://groq.com) for a one-sentence summary,
a topic and a short summary of the discussion, in every supported language.
Summaries are cached, so each post is only summarized once. Then it builds a static
[Astro](https://astro.build) site and deploys it to GitHub Pages.

The Action needs a repository secret `GROQ_API_KEY`. Without it, the site works
without summaries. Optional: a repository variable `GROQ_MODELS`, a comma-separated list of models in order
of preference (default `openai/gpt-oss-120b,openai/gpt-oss-20b`). On Groq's free tier each
model has its own daily request limit; when one is used up, the next one takes over.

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

## Contributing

New languages are very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md): it takes one
translation file and one line of config.

## Running your own copy

1. Fork the repo and enable GitHub Pages with "GitHub Actions" as the source.
2. Add the repository secret `GROQ_API_KEY`.
3. Change `REPO_URL` in `src/lib/site.ts`.

Note: GitHub pauses scheduled workflows in public repos after 60 days without
commits. You'll get an email and can re-enable it with one click under *Actions*.

## License

MIT
