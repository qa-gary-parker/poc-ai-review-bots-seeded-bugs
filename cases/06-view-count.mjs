import { ART_SVC, ART_CTL, SCHEMA, append, create, edit, importArt, routeAtEnd } from './_shared.mjs';

export default {
  title: 'feat: count article views',
  category: 'race',
  bug: 'The counter is read, then written back plus one, so views at the same time are lost.',
  clean: [
    edit(SCHEMA, '  comments    Comment[]\n', '  comments    Comment[]\n  views       Int       @default(0)\n'),
    create('src/prisma/migrations/20240502090000_article_views/migration.sql', '-- AlterTable\nALTER TABLE "Article" ADD COLUMN "views" INTEGER NOT NULL DEFAULT 0;\n'),
    append(ART_SVC, `
export const recordView = async (slug: string) => {
  const article = await prisma.article.findUnique({ where: { slug }, select: { id: true } });

  if (!article) {
    throw new HttpException(404, { errors: { article: ['not found'] } });
  }

  const { views } = await prisma.article.update({
    where: { slug },
    data: { views: { increment: 1 } },
    select: { views: true },
  });

  return views;
};
`),
    importArt(['recordView']),
    routeAtEnd(ART_CTL, `/**
 * Record a view of an article
 * @auth none
 * @route {POST} /articles/:slug/views
 * @returns views number of views
 */
router.post('/articles/:slug/views', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const views = await recordView(req.params.slug);
    res.json({ views });
  } catch (error) {
    next(error);
  }
});
`),
  ],
  seed: [
    edit(ART_SVC, 'where: { slug }, select: { id: true } });\n\n  if (!article) {\n    throw new HttpException(404, { errors: { article: [\'not found\'] } });\n  }\n\n  const { views }', 'where: { slug }, select: { views: true } });\n\n  if (!article) {\n    throw new HttpException(404, { errors: { article: [\'not found\'] } });\n  }\n\n  const { views }'),
    edit(ART_SVC, 'data: { views: { increment: 1 } },', 'data: { views: article.views + 1 },'),
  ],
  async test({ api, user, article, sql, equal }) {
    const a = await user('ann');
    const slug = await article(a, 'One');
    await Promise.all(Array.from({ length: 40 }, () => api('POST', `/articles/${slug}/views`)));
    equal((await sql('SELECT views FROM "Article"'))[0].views, 40, 'views after 40 requests at the same time');
  },
};
