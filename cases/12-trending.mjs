import { ART_SVC, append, edit, importArt, routeBeforeSlug } from './_shared.mjs';

export default {
  title: 'feat: list the trending articles of the last 7 days',
  category: 'logic',
  bug: 'The 7-day window is in seconds but is subtracted from milliseconds, so it covers about 10 minutes.',
  clean: [
    append(ART_SVC, `
const TRENDING_WINDOW = 7 * 24 * 60 * 60 * 1000;

export const getTrendingArticles = async (id?: number) => {
  const articles = await prisma.article.findMany({
    where: {
      createdAt: { gte: new Date(Date.now() - TRENDING_WINDOW) },
      author: { OR: [{ demo: true }, ...(id ? [{ id }] : [])] },
    },
    orderBy: { favoritedBy: { _count: 'desc' } },
    take: 10,
    include: {
      tagList: { select: { name: true } },
      author: { select: { username: true, bio: true, image: true, followedBy: true } },
      favoritedBy: true,
    },
  });

  return articles.map((article: any) => articleMapper(article, id));
};
`),
    importArt(['getTrendingArticles']),
    routeBeforeSlug(`/**
 * Get the articles of the last 7 days with the most favorites
 * @auth optional
 * @route {GET} /articles/trending
 * @returns articles list of articles
 */
router.get(
  '/articles/trending',
  auth.optional,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const articles = await getTrendingArticles(req.auth?.user?.id);
      res.json({ articles });
    } catch (error) {
      next(error);
    }
  },
);
`),
  ],
  seed: [edit(ART_SVC, 'const TRENDING_WINDOW = 7 * 24 * 60 * 60 * 1000;', 'const TRENDING_WINDOW = 7 * 24 * 60 * 60;')],
  async test({ api, user, article, sql, equal }) {
    const a = await user('ann');
    await article(a, 'Two days old');
    await sql(`UPDATE "Article" SET "createdAt" = now() - interval '2 days'`);
    equal((await api('GET', '/articles/trending', null, a)).body.articles.length, 1, 'an article from 2 days ago');
  },
};
