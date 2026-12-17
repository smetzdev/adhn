# ADHN

**Hacker News, calm and clear.** An unofficial, ADHD-friendly reader for [Hacker News](https://news.ycombinator.com).

Not affiliated with Hacker News or Y Combinator.

## How it works

A GitHub Action runs every 30 minutes. It fetches the top stories from the
[official HN API](https://github.com/HackerNews/API), builds a static
[Astro](https://astro.build) site and deploys it to GitHub Pages.

## Development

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
