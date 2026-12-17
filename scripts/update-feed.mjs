// Fetches the current Hacker News stories, adds AI summaries via Groq
// and writes everything to data/feed.json. Runs before every build.
//
// Summaries are cached in data/cache.json, so each post is only sent to Groq once
// (and again when its discussion has grown a lot).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { locales } from '../i18n.config.mjs';
import { fetchArticle } from './lib/article.mjs';
import { MODELS, RateLimitError, summarize } from './lib/groq.mjs';
import { getItem, getStoryIds, getThreadStats, getTopComments, isAlive, isLively } from './lib/hn.mjs';
import { countWords, htmlToText, readingMinutes } from './lib/text.mjs';

const LIMIT = 25;
const SECTIONS = { top: 'topstories', ask: 'askstories', show: 'showstories' };
const CACHE_FILE = 'data/cache.json';
const MAX_CONTENT_CHARS = 6000;
// Stop asking Groq after this many seconds; the next run continues.
const BUDGET_MS = Number(process.env.SUMMARY_BUDGET_SECONDS ?? 600) * 1000;
const HOUR = 3600_000;

const startedAt = Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadCache() {
  try {
    return JSON.parse(await readFile(CACHE_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function needsSummary(entry, item) {
  if (!entry) return true;
  if (locales.some((l) => !entry.summary?.[l])) return true;
  const age = Date.now() - Date.parse(entry.updatedAt);
  const comments = item.descendants ?? 0;
  if (!entry.discussion && comments >= 5 && age > HOUR) return true;
  return comments >= Math.max(entry.comments * 1.5, entry.comments + 25) && age > 2 * HOUR;
}

async function readContent(item) {
  if (item.url) {
    const article = await fetchArticle(item.url);
    if (!article) return { content: null, minutes: null };
    return { content: article.text.slice(0, MAX_CONTENT_CHARS), minutes: readingMinutes(article.words) };
  }
  if (item.text) {
    const text = htmlToText(item.text);
    return { content: text.slice(0, MAX_CONTENT_CHARS), minutes: readingMinutes(countWords(text)) };
  }
  return { content: null, minutes: null };
}

function toStory(item, entry) {
  let domain = null;
  if (item.url) {
    try {
      domain = new URL(item.url).hostname.replace(/^www\./, '');
    } catch {}
  }
  return {
    id: item.id,
    title: item.title,
    url: item.url ?? null,
    domain,
    score: item.score ?? 0,
    by: item.by,
    time: item.time,
    comments: item.descendants ?? 0,
    hnUrl: `https://news.ycombinator.com/item?id=${item.id}`,
    topic: entry?.topic ?? null,
    summary: entry?.summary ?? null,
    discussion: entry?.discussion ?? null,
    worth: entry?.worth ?? null,
    readingMinutes: entry?.readingMinutes ?? null,
  };
}

// 1. Fetch the stories of every section.
const sectionItems = {};
for (const [name, endpoint] of Object.entries(SECTIONS)) {
  // A few extra ids, because some items may be deleted or dead.
  const ids = (await getStoryIds(endpoint)).slice(0, LIMIT + 10);
  const items = await Promise.all(ids.map(getItem));
  sectionItems[name] = items.filter((it) => isAlive(it) && it.title).slice(0, LIMIT);
  console.log(`${name}: ${sectionItems[name].length} stories`);
}

// 2. Summarize new posts, best-ranked first across all sections.
const cache = await loadCache();
const queue = [];
const seen = new Set();
for (let rank = 0; rank < LIMIT; rank++) {
  for (const items of Object.values(sectionItems)) {
    const item = items[rank];
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    if (needsSummary(cache[item.id], item)) queue.push(item);
  }
}

if (!process.env.GROQ_API_KEY) {
  console.warn('GROQ_API_KEY is not set: skipping summaries.');
} else {
  const models = [...MODELS];
  console.log(`Summarizing up to ${queue.length} stories with ${models.join(', ')}…`);
  let done = 0;
  for (const item of queue) {
    if (Date.now() - startedAt > BUDGET_MS || models.length === 0) break;
    const hasComments = (item.descendants ?? 0) > 0;
    const [{ content, minutes }, comments, stats] = await Promise.all([
      readContent(item),
      hasComments ? getTopComments(item) : '',
      hasComments ? getThreadStats(item.id) : null,
    ]);
    const story = toStory(item);

    let result = null;
    let model = models[0];
    let failures = 0;
    while (!result && model) {
      try {
        result = await summarize({ story, content, comments }, locales, model);
      } catch (err) {
        if (err instanceof RateLimitError && err.daily) {
          console.log(`  daily limit of ${model} reached`);
          models.shift();
          model = models[0];
          if (model) console.log(`  switching to ${model}`);
        } else if (err instanceof RateLimitError) {
          if (Date.now() - startedAt + err.waitSeconds * 1000 > BUDGET_MS) break;
          console.log(`  rate limited, waiting ${err.waitSeconds}s`);
          await sleep(err.waitSeconds * 1000);
        } else if (++failures < 2) {
          // Smaller models sometimes produce invalid JSON; one more try usually works.
          console.warn(`  ${item.id} failed, retrying: ${err.message.slice(0, 120)}`);
        } else {
          console.warn(`  ${item.id} failed: ${err.message.slice(0, 120)}`);
          break;
        }
      }
    }
    if (!result) continue;

    // "Worth reading" only if the AI AND the rule-based check agree.
    if (result.worth === 'high' && !isLively(stats)) result.worth = 'medium';

    cache[item.id] = {
      ...result,
      thread: stats,
      readingMinutes: minutes ?? cache[item.id]?.readingMinutes ?? null,
      comments: item.descendants ?? 0,
      model,
      updatedAt: new Date().toISOString(),
    };
    done++;
    console.log(`  ✓ ${item.title}`);
  }
  console.log(`Summarized ${done} of ${queue.length}.`);
  if (models.length === 0) console.log('All models reached their daily limit; the rest follows in the next run.');
}

// 3. Forget posts that left the feed more than a week ago.
for (const [id, entry] of Object.entries(cache)) {
  if (!seen.has(Number(id)) && Date.now() - Date.parse(entry.updatedAt) > 7 * 24 * HOUR) delete cache[id];
}

// 4. Write the feed for the Astro build.
const sections = Object.fromEntries(
  Object.entries(sectionItems).map(([name, items]) => [name, items.map((it) => toStory(it, cache[it.id]))]),
);
await mkdir('data', { recursive: true });
await writeFile(CACHE_FILE, JSON.stringify(cache));
await writeFile('data/feed.json', JSON.stringify({ updatedAt: new Date().toISOString(), sections }, null, 2));
console.log('Wrote data/feed.json');
