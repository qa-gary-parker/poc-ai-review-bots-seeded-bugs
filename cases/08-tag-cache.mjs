import { TAG_SVC, edit } from './_shared.mjs';

export default {
  title: 'perf: cache the popular tags for one minute',
  category: 'state',
  bug: 'One cache entry serves every user, but the tag list depends on who asks.',
  clean: [
    edit(TAG_SVC, `const getTags = async (id?: number): Promise<string[]> => {
`, `const TTL_MS = 60 * 1000;
const cache = new Map<number, { tags: string[]; expiresAt: number }>();

const getTags = async (id?: number): Promise<string[]> => {
  const key = id ?? 0;
  const cached = cache.get(key);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.tags;
  }

`),
    edit(TAG_SVC, '  return tags.map((tag: Tag) => tag.name);', `  const names = tags.map((tag: Tag) => tag.name);
  cache.set(key, { tags: names, expiresAt: Date.now() + TTL_MS });

  return names;`),
  ],
  seed: [
    edit(TAG_SVC, 'const cache = new Map<number, { tags: string[]; expiresAt: number }>();', 'let cached: { tags: string[]; expiresAt: number } | undefined;'),
    edit(TAG_SVC, '  const key = id ?? 0;\n  const cached = cache.get(key);\n\n', ''),
    edit(TAG_SVC, '  cache.set(key, { tags: names, expiresAt: Date.now() + TTL_MS });', '  cached = { tags: names, expiresAt: Date.now() + TTL_MS };'),
  ],
  async test({ api, user, article, equal }) {
    const a = await user('ann');
    await article(a, 'One', ['private-tag']);
    equal((await api('GET', '/tags', null, a)).body.tags.join(), 'private-tag', 'tags of the author');
    equal((await api('GET', '/tags')).body.tags.join(), '', 'tags of a visitor');
  },
};
