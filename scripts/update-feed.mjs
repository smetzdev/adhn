// Fetches the current Hacker News stories and writes them to data/feed.json.
// Runs before every build (locally and in the GitHub Action).
import { mkdir, writeFile } from 'node:fs/promises';

const API = 'https://hacker-news.firebaseio.com/v0';
const LIMIT = 25;
const SECTIONS = { top: 'topstories', ask: 'askstories', show: 'showstories' };

async function getJson(path, tries = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${API}/${path}.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt >= tries) throw new Error(`Failed to fetch ${path}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }
}

const itemCache = new Map();
function getItem(id) {
  if (!itemCache.has(id)) itemCache.set(id, getJson(`item/${id}`).catch(() => null));
  return itemCache.get(id);
}

function toStory(item) {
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
  };
}

const sections = {};
for (const [name, endpoint] of Object.entries(SECTIONS)) {
  // Fetch a few extra ids, because some items may be deleted or dead.
  const ids = (await getJson(endpoint)).slice(0, LIMIT + 10);
  const items = await Promise.all(ids.map(getItem));
  sections[name] = items
    .filter((it) => it && !it.deleted && !it.dead && it.title)
    .slice(0, LIMIT)
    .map(toStory);
  console.log(`${name}: ${sections[name].length} stories`);
}

await mkdir('data', { recursive: true });
await writeFile(
  'data/feed.json',
  JSON.stringify({ updatedAt: new Date().toISOString(), sections }, null, 2),
);
console.log('Wrote data/feed.json');
