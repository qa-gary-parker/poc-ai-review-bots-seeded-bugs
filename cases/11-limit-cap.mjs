import { ART_SVC, edit } from './_shared.mjs';

export default {
  title: 'feat: cap the page size of the article list at 100',
  category: 'logic',
  bug: 'Math.min and Math.max are swapped, so every request returns up to 100 articles whatever the limit is.',
  clean: [
    edit(ART_SVC, 'const buildFindAllQuery =', `const MAX_LIMIT = 100;

const parseLimit = (value: unknown) => Math.min(Math.max(Number(value) || 10, 1), MAX_LIMIT);

const buildFindAllQuery =`),
    edit(ART_SVC, '    take: Number(query.limit) || 10,\n', '    take: parseLimit(query.limit),\n'),
  ],
  seed: [edit(ART_SVC, 'Math.min(Math.max(Number(value) || 10, 1), MAX_LIMIT)', 'Math.max(Math.min(Number(value) || 10, 1), MAX_LIMIT)')],
  async test({ api, user, article, equal }) {
    const a = await user('ann');
    for (const t of ['One', 'Two', 'Three']) await article(a, t);
    equal((await api('GET', '/articles?limit=2', null, a)).body.articles.length, 2, 'articles with limit=2');
  },
};
