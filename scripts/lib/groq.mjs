// Summarizes a post with Groq: one call returns every language at once.
import { topics } from '../../topics.config.mjs';

const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

// Models in order of preference. On Groq's free tier every model has its own daily
// request limit, so when the first one is used up, the next one takes over.
export const MODELS = (process.env.GROQ_MODELS || 'openai/gpt-oss-120b,openai/gpt-oss-20b')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean);

export class RateLimitError extends Error {
  /** daily = the model's daily quota is used up (switch model), otherwise wait a bit. */
  constructor(waitSeconds, daily) {
    super(daily ? 'Daily limit reached' : `Rate limited, retry in ${waitSeconds}s`);
    this.waitSeconds = waitSeconds;
    this.daily = daily;
  }
}

function languageObject(locales, description) {
  return {
    type: 'object',
    description,
    properties: Object.fromEntries(locales.map((l) => [l, { type: 'string' }])),
    required: locales,
    additionalProperties: false,
  };
}

function schema(locales) {
  return {
    type: 'object',
    properties: {
      topic: { type: 'string', enum: topics },
      summary: languageObject(locales, 'One sentence per language.'),
      discussion: {
        anyOf: [languageObject(locales, 'Max 30 words per language.'), { type: 'null' }],
      },
      worth: { type: 'string', enum: ['high', 'medium', 'low'] },
    },
    required: ['topic', 'summary', 'discussion', 'worth'],
    additionalProperties: false,
  };
}

function systemPrompt(locales) {
  const names = new Intl.DisplayNames(['en'], { type: 'language' });
  const languages = locales.map((l) => `${l} (${names.of(l)})`).join(', ');
  return `You write short guides to Hacker News posts for people with ADHD and for newcomers to tech.
Write calm, plain language. Avoid jargon; if a technical term is essential, explain it in a few words.
Never use clickbait or hype. Do not start with "This article" or "The post".

Return JSON with:
- topic: the best matching topic.
- summary: ONE sentence (max 25 words) per language: what this is about and why someone might care.
- discussion: if comments are given, max 30 words per language describing how the community reacts:
  the main opinion and the main disagreement. null if there are no comments.
- worth: are the comments worth reading? high = insightful, experts, real debate; medium = some value;
  low = few, repetitive or off-topic.

Languages (use these keys): ${languages}. Write natural, idiomatic text in each language, not word-for-word translations.`;
}

function userPrompt({ story, content, comments }) {
  return [
    `Title: ${story.title}`,
    story.domain ? `Website: ${story.domain}` : 'Type: text post on Hacker News',
    `Points: ${story.score}, comments: ${story.comments}`,
    content ? `\nContent (shortened):\n${content}` : '\nContent: not available, use the title.',
    comments ? `\nTop comments (shortened):\n${comments}` : '\nComments: none.',
  ].join('\n');
}

/** Returns { topic, summary, discussion, worth }. Throws RateLimitError on HTTP 429. */
export async function summarize(input, locales, model) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      reasoning_effort: 'low',
      max_completion_tokens: 1500,
      messages: [
        { role: 'system', content: systemPrompt(locales) },
        { role: 'user', content: userPrompt(input) },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'post_guide', strict: true, schema: schema(locales) },
      },
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (res.status === 429) {
    const wait = Number(res.headers.get('retry-after')) || 20;
    const daily = res.headers.get('x-ratelimit-remaining-requests') === '0' || wait > 120;
    throw new RateLimitError(wait, daily);
  }
  const body = await res.json();
  if (!res.ok) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
  return JSON.parse(body.choices[0].message.content);
}
