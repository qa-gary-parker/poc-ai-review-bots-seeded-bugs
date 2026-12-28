import { ART_SVC, append, edit, importArt, routeAtEnd, ART_CTL } from './_shared.mjs';

export default {
  title: 'feat: list the users who favorited an article',
  category: 'security',
  bug: 'The endpoint returns whole user rows, so the response holds emails and password hashes.',
  clean: [
    append(ART_SVC, `
export const getFavoritedBy = async (slug: string) => {
  const article = await prisma.article.findUnique({
    where: { slug },
    select: {
      favoritedBy: { select: { username: true, bio: true, image: true } },
    },
  });

  if (!article) {
    throw new HttpException(404, { errors: { article: ['not found'] } });
  }

  return article.favoritedBy;
};
`),
    importArt(['getFavoritedBy']),
    routeAtEnd(ART_CTL, `/**
 * List the users who favorited an article
 * @auth none
 * @route {GET} /articles/:slug/favorites
 * @returns users list of users
 */
router.get(
  '/articles/:slug/favorites',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const users = await getFavoritedBy(req.params.slug);
      res.json({ users });
    } catch (error) {
      next(error);
    }
  },
);
`),
  ],
  seed: [edit(ART_SVC, `    select: {
      favoritedBy: { select: { username: true, bio: true, image: true } },
    },`, `    include: { favoritedBy: true },`)],
  async test({ api, user, article, equal }) {
    const a = await user('ann');
    const slug = await article(a, 'One');
    await api('POST', `/articles/${slug}/favorite`, null, a);
    const { body } = await api('GET', `/articles/${slug}/favorites`);
    equal(Object.keys(body.users[0]).sort().join(), 'bio,image,username', 'fields in the response');
  },
};
