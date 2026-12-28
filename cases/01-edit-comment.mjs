import { ART_SVC, ART_CTL, append, edit, importArt, routeAtEnd } from './_shared.mjs';

export default {
  title: 'feat: let users edit a comment',
  category: 'security',
  bug: 'Any signed-in user can edit any comment: the service never checks that the comment belongs to the caller.',
  clean: [
    append(ART_SVC, `
export const updateComment = async (id: number, slug: string, body: string, userId: number) => {
  if (!body) {
    throw new HttpException(422, { errors: { body: ["can't be blank"] } });
  }

  const comment = await prisma.comment.findFirst({
    where: { id, article: { slug } },
    select: { authorId: true },
  });

  if (!comment) {
    throw new HttpException(404, {});
  }

  if (comment.authorId !== userId) {
    throw new HttpException(403, {
      message: 'You are not authorized to edit this comment',
    });
  }

  return prisma.comment.update({
    where: { id },
    data: { body, updatedAt: new Date() },
    select: { id: true, createdAt: true, updatedAt: true, body: true },
  });
};
`),
    importArt(['updateComment']),
    routeAtEnd(ART_CTL, `/**
 * Edit comment
 * @auth required
 * @route {PUT} /articles/:slug/comments/:id
 * @bodyparam body new content of the comment
 * @returns comment edited comment
 */
router.put(
  '/articles/:slug/comments/:id',
  auth.required,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const comment = await updateComment(
        Number(req.params.id),
        req.params.slug,
        req.body.comment?.body,
        req.auth?.user?.id,
      );
      res.json({ comment });
    } catch (error) {
      next(error);
    }
  },
);
`),
  ],
  seed: [
    edit(ART_SVC, `  if (comment.authorId !== userId) {
    throw new HttpException(403, {
      message: 'You are not authorized to edit this comment',
    });
  }

`, ''),
  ],
  async test({ api, user, article, equal }) {
    const [a, b] = [await user('ann'), await user('bob')];
    const slug = await article(a, 'One');
    const { body } = await api('POST', `/articles/${slug}/comments`, { comment: { body: 'mine' } }, a);
    const url = `/articles/${slug}/comments/${body.comment.id}`;
    equal((await api('PUT', url, { comment: { body: 'edited' } }, a)).status, 200, 'the author edits');
    equal((await api('PUT', url, { comment: { body: 'hijacked' } }, b)).status, 403, 'another user edits');
  },
};
