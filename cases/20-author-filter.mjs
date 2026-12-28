import { ART_SVC, edit } from './_shared.mjs';

export default {
  title: 'refactor: name the filter for public authors',
  category: 'state',
  bug: 'Each signed-in request pushes its user into a shared array, so later visitors see that user\'s articles.',
  clean: [
    edit(ART_SVC, 'const buildFindAllQuery = (query: any, id: number | undefined) => {', `const PUBLIC_AUTHORS: any[] = [{ demo: { equals: true } }];

const buildFindAllQuery = (query: any, id: number | undefined) => {`),
    edit(ART_SVC, `  const orAuthorQuery = [];
  const andAuthorQuery = [];

  orAuthorQuery.push({
    demo: {
      equals: true,
    },
  });
`, `  const orAuthorQuery = [...PUBLIC_AUTHORS];
  const andAuthorQuery = [];
`),
  ],
  seed: [edit(ART_SVC, 'const orAuthorQuery = [...PUBLIC_AUTHORS];', 'const orAuthorQuery = PUBLIC_AUTHORS;')],
  async test({ api, user, article, equal }) {
    const a = await user('ann');
    await article(a, 'One');
    equal((await api('GET', '/articles', null, a)).body.articles.length, 1, 'articles the author sees');
    equal((await api('GET', '/articles')).body.articles.length, 0, 'articles a visitor sees');
  },
};
