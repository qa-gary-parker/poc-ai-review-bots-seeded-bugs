import { ART_SVC, ART_CTL, SCHEMA, append, create, edit, importArt, routeAtEnd } from './_shared.mjs';

const feedWhere = `      author: {
        followedBy: { some: { id: id } },
      },
`;

export default {
  title: 'feat: let authors unlist an article\n\nAn unlisted article is hidden from the article list and the feed. It still opens by its link.',
  category: 'missed call site',
  bug: 'The article list hides unlisted articles but the feed still returns them.',
  clean: [
    edit(SCHEMA, '  comments    Comment[]\n', '  comments    Comment[]\n  unlisted    Boolean   @default(false)\n'),
    create('src/prisma/migrations/20240502090000_article_unlisted/migration.sql', '-- AlterTable\nALTER TABLE "Article" ADD COLUMN "unlisted" BOOLEAN NOT NULL DEFAULT false;\n'),
    edit(ART_SVC, '  queries.push(authorQuery);\n', '  queries.push(authorQuery);\n  queries.push({ unlisted: false });\n'),
    edit(ART_SVC, feedWhere, `      unlisted: false,\n${feedWhere}`, true),
    append(ART_SVC, `
export const unlistArticle = async (slug: string, id: number) => {
  const article = await prisma.article.findUnique({ where: { slug }, select: { authorId: true } });

  if (!article) {
    throw new HttpException(404, { errors: { article: ['not found'] } });
  }

  if (article.authorId !== id) {
    throw new HttpException(403, {
      message: 'You are not authorized to unlist this article',
    });
  }

  await prisma.article.update({ where: { slug }, data: { unlisted: true } });
};
`),
    importArt(['unlistArticle']),
    routeAtEnd(ART_CTL, `/**
 * Unlist article
 * @auth required
 * @route {POST} /articles/:slug/unlist
 * @param slug slug of the article (based on the title)
 */
router.post(
  '/articles/:slug/unlist',
  auth.required,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await unlistArticle(req.params.slug, req.auth?.user?.id);
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  },
);
`),
  ],
  seed: [edit(ART_SVC, `      unlisted: false,\n${feedWhere}`, feedWhere, true)],
  async test({ api, user, article, equal }) {
    const [a, b] = [await user('ann'), await user('bob')];
    const slug = await article(a, 'One');
    await api('POST', '/profiles/ann/follow', null, b);
    equal((await api('POST', `/articles/${slug}/unlist`, null, a)).status, 204, 'unlist');
    equal((await api('GET', '/articles', null, a)).body.articles.length, 0, 'articles in the list');
    equal((await api('GET', '/articles/feed', null, b)).body.articles.length, 0, 'articles in the feed');
  },
};
