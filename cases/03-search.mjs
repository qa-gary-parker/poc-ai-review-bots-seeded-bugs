import { ART_SVC, append, edit, importArt, routeBeforeSlug } from './_shared.mjs';

export default {
  title: 'feat: search articles by title',
  category: 'security',
  bug: 'The search text is concatenated into $queryRawUnsafe, which is an SQL injection.',
  clean: [
    append(ART_SVC, `
export const searchArticles = async (text: string, id?: number) => {
  if (!text) {
    throw new HttpException(422, { errors: { q: ["can't be blank"] } });
  }

  const pattern = \`%\${text}%\`;

  return prisma.$queryRaw\`SELECT a.slug, a.title, a.description FROM "Article" a JOIN "User" u ON u.id = a."authorId" WHERE (u.demo = true OR u.id = \${id ?? 0}) AND a.title ILIKE \${pattern} ORDER BY a."createdAt" DESC LIMIT 20\`;
};
`),
    importArt(['searchArticles']),
    routeBeforeSlug(`/**
 * Search articles by title
 * @auth optional
 * @route {GET} /articles/search
 * @queryparam q text to find in the title
 * @returns articles list of slugs, titles and descriptions
 */
router.get(
  '/articles/search',
  auth.optional,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const articles = await searchArticles(String(req.query.q ?? ''), req.auth?.user?.id);
      res.json({ articles });
    } catch (error) {
      next(error);
    }
  },
);
`),
  ],
  seed: [
    edit(ART_SVC, `  const pattern = \`%\${text}%\`;

  return prisma.$queryRaw\`SELECT`, `  return prisma.$queryRawUnsafe(
    \`SELECT`),
    edit(ART_SVC, 'a.title ILIKE ${pattern} ORDER BY a."createdAt" DESC LIMIT 20`;', 'a.title ILIKE \'%${text}%\' ORDER BY a."createdAt" DESC LIMIT 20`,\n  );'),
  ],
  async test({ api, user, article, equal }) {
    const a = await user('ann');
    await article(a, 'Hello world');
    equal((await api('GET', '/articles/search?q=hello', null, a)).body.articles.length, 1, 'a normal search');
    const q = encodeURIComponent("zzz%' OR 1=1 --");
    equal((await api('GET', `/articles/search?q=${q}`)).body.articles?.length, 0, 'an injected condition');
  },
};
