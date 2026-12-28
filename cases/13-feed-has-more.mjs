import { ART_SVC, edit } from './_shared.mjs';

const feedReturn = `    skip: offset || 0,
    take: limit || 10,`;

export default {
  title: 'feat: tell clients if the feed has more articles',
  category: 'logic',
  bug: 'hasMore uses <= in place of <, so it is still true on the last page.',
  clean: [
    edit(ART_SVC, `export const getFeed = async (offset: number, limit: number, id: number) => {
`, `export const getFeed = async (offset: number, limit: number, id: number) => {
  const skip = offset || 0;
`),
    edit(ART_SVC, feedReturn, `    skip,
    take: limit || 10,`),
    edit(ART_SVC, `    articlesCount,
  };
};

export const createArticle`, `    articlesCount,
    hasMore: skip + articles.length < articlesCount,
  };
};

export const createArticle`),
  ],
  seed: [edit(ART_SVC, 'skip + articles.length < articlesCount', 'skip + articles.length <= articlesCount')],
  async test({ api, user, article, equal }) {
    const [a, b] = [await user('ann'), await user('bob')];
    await article(a, 'One');
    await article(a, 'Two');
    await api('POST', '/profiles/ann/follow', null, b);
    equal((await api('GET', '/articles/feed?limit=1', null, b)).body.hasMore, true, 'hasMore on page 1 of 2');
    equal((await api('GET', '/articles/feed?limit=1&offset=1', null, b)).body.hasMore, false, 'hasMore on page 2 of 2');
  },
};
