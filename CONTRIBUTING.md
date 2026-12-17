# Contributing to ADHN

Thanks for helping! ADHN wants to make Hacker News calm and easy to follow,
especially for people with ADHD. Please keep that in mind: fewer things on the
screen, clear wording, no endless lists.

## Run it locally

```sh
npm install
echo "GROQ_API_KEY=your-key" > .env   # optional, without it there are no summaries
npm run dev
```

`npm run feed` fetches the posts and writes `data/feed.json` (and the summary cache
`data/cache.json`). Both are generated and not committed.

## Add a language

1. Copy `src/i18n/en.json` to `src/i18n/<code>.json`, using the
   [ISO 639-1 code](https://en.wikipedia.org/wiki/List_of_ISO_639-1_codes) (for example `fr.json`).
2. Translate every value. Keep the keys and the `{placeholders}` as they are.
   Keys ending in `_one` / `_other` are plural forms; add `_few`, `_many` etc. if your
   language needs them (see [plural rules](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html)).
3. Add the code to `locales` in `i18n.config.mjs`.
4. Run `npm run build` to check that nothing is missing.
5. Open a pull request.

The AI summaries are created in every language listed in `i18n.config.mjs`
automatically, there is nothing else to do. Each new language makes the summaries a bit
longer, so the first run after merging takes longer.

## Add or change a topic

Topics are listed in `topics.config.mjs`. A new topic also needs:

- a label `topic.<id>` in every `src/i18n/*.json`
- a color `--topic-<id>` (light and dark) and a `.topic-<id>` class in `src/styles/global.css`

Topic colors are deliberately soft, so the HN orange stays the strongest accent.
Check the contrast (text must reach 4.5:1).

## Code overview

| Path | What it does |
| --- | --- |
| `scripts/update-feed.mjs` | Fetches posts, asks Groq for summaries, writes `data/feed.json` |
| `scripts/lib/` | HN API, article extraction, Groq prompt and schema |
| `src/pages/[lang]/` | The pages (feed sections and the "What is HN?" page) |
| `src/scripts/feed.ts` | Browser features: top 10/15/25, read state, topic filter, focus mode |
| `src/i18n/` | Translations |
| `src/styles/global.css` | All styles |

## Accessibility

Please check new UI with the keyboard only, in light and dark mode, and with
`prefers-reduced-motion`. Text must reach a contrast of 4.5:1 (WCAG AA). Use
`--orange-text` for orange text and `--on-orange` for text on orange surfaces.
