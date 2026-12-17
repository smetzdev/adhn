import { parseHTML } from 'linkedom';

/** Converts an HTML snippet (as used by HN for comments and Ask HN posts) to plain text. */
export function htmlToText(html) {
  const { document } = parseHTML(`<!doctype html><html><body><div id="x">${html}</div></body></html>`);
  const root = document.getElementById('x');
  for (const p of root.querySelectorAll('p')) p.prepend('\n\n');
  return root.textContent.trim();
}

export function countWords(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

/** Reading time in minutes at a calm pace, at least 1. */
export function readingMinutes(words) {
  return Math.max(1, Math.round(words / 220));
}
