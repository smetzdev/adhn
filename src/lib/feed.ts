import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const SECTIONS = ['top', 'ask', 'show'] as const;
export type Section = (typeof SECTIONS)[number];

export interface Story {
  id: number;
  title: string;
  url: string | null;
  domain: string | null;
  score: number;
  by: string;
  time: number;
  comments: number;
  hnUrl: string;
}

export interface Feed {
  updatedAt: string | null;
  sections: Record<Section, Story[]>;
}

let cached: Feed | undefined;

/** Reads data/feed.json, written by scripts/update-feed.mjs. */
export function loadFeed(): Feed {
  if (cached) return cached;
  const file = join(process.cwd(), 'data', 'feed.json');
  if (!existsSync(file)) {
    console.warn('data/feed.json not found. Run `npm run feed` first.');
    return (cached = { updatedAt: null, sections: { top: [], ask: [], show: [] } });
  }
  return (cached = JSON.parse(readFileSync(file, 'utf8')));
}

/** Prefixes a path with the configured base path. */
export function url(path = '') {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${path.replace(/^\//, '')}`;
}

export function sectionPath(lang: string, section: Section) {
  return url(section === 'top' ? `${lang}/` : `${lang}/${section}/`);
}
