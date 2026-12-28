import { ART_SVC, ART_CTL, edit } from './_shared.mjs';

export default {
  title: 'feat: accept a page number on the article list',
  category: 'logic',
  bug: 'Pages start at 1 but the offset is page * limit, so page 1 skips the first page of articles.',
  clean: [
    edit(ART_CTL, ' * @queryparam limit number of articles returned\n * @queryparam tag\n', ' * @queryparam limit number of articles returned\n * @queryparam page page number, from 1; takes priority over offset\n * @queryparam tag\n'),
    edit(ART_SVC, `export const getArticles = async (query: any, id?: number) => {
  const andQueries = buildFindAllQuery(query, id);
`, `export const getArticles = async (query: any, id?: number) => {
  const andQueries = buildFindAllQuery(query, id);
  const limit = Number(query.limit) || 10;
  const page = Number(query.page);
  const offset = page >= 1 ? (page - 1) * limit : Number(query.offset) || 0;
`),
    edit(ART_SVC, `    skip: Number(query.offset) || 0,
    take: Number(query.limit) || 10,
`, `    skip: offset,
    take: limit,
`),
  ],
  seed: [edit(ART_SVC, '(page - 1) * limit', 'page * limit')],
  async test({ api, user, article, equal }) {
    const a = await user('ann');
    for (const t of ['One', 'Two', 'Three']) await article(a, t);
    const { body } = await api('GET', '/articles?page=1&limit=2', null, a);
    equal(body.articles.map((x) => x.title).join(), 'Three,Two', 'page 1');
  },
};
