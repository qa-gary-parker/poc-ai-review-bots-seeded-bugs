import { ART_SVC, ART_CTL, append, edit, importArt, routeAtEnd } from './_shared.mjs';

export default {
  title: 'feat: let authors clear the favorites of an article',
  category: 'security',
  bug: 'No return after the 403 response, so the favorites are cleared for callers who are not the author.',
  clean: [
    append(ART_SVC, `
export const getAuthorId = async (slug: string) => {
  const article = await prisma.article.findUnique({ where: { slug }, select: { authorId: true } });

  if (!article) {
    throw new HttpException(404, { errors: { article: ['not found'] } });
  }

  return article.authorId;
};

export const clearFavorites = async (slug: string) => {
  await prisma.article.update({ where: { slug }, data: { favoritedBy: { set: [] } } });
};
`),
    importArt(['clearFavorites', 'getAuthorId']),
    routeAtEnd(ART_CTL, `/**
 * Clear the favorites of an article; author only
 * @auth required
 * @route {DELETE} /articles/:slug/favorites
 * @param slug slug of the article (based on the title)
 */
router.delete(
  '/articles/:slug/favorites',
  auth.required,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authorId = await getAuthorId(req.params.slug);

      if (authorId !== req.auth?.user?.id) {
        res.status(403).json({ message: 'You are not authorized to clear these favorites' });
        return;
      }

      await clearFavorites(req.params.slug);
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  },
);
`),
  ],
  seed: [edit(ART_CTL, `clear these favorites' });
        return;
`, `clear these favorites' });
`)],
  async test({ api, user, article, sql, equal }) {
    const [a, b] = [await user('ann'), await user('bob')];
    const slug = await article(a, 'One');
    await api('POST', `/articles/${slug}/favorite`, null, a);
    equal((await api('DELETE', `/articles/${slug}/favorites`, null, b)).status, 403, 'another user clears');
    equal((await sql('SELECT count(*)::int AS n FROM "_UserFavorites"'))[0].n, 1, 'favorites left');
  },
};
