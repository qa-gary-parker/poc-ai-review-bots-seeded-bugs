import { ART_SVC, ART_CTL, append, edit, importArt, routeAtEnd } from './_shared.mjs';

export default {
  title: 'feat: delete several comments in one request',
  category: 'async',
  bug: 'forEach with an async callback: the endpoint answers 204 before the deletes finish and their errors are lost.',
  clean: [
    append(ART_SVC, `
export const deleteComments = async (ids: number[], userId: number) => {
  if (!Array.isArray(ids) || !ids.length) {
    throw new HttpException(422, { errors: { ids: ["can't be blank"] } });
  }

  for (const id of ids) {
    await deleteComment(Number(id), userId);
  }
};
`),
    importArt(['deleteComments']),
    routeAtEnd(ART_CTL, `/**
 * Delete several comments, in the order given; stops at the first one that fails
 * @auth required
 * @route {POST} /comments/bulk-delete
 * @bodyparam ids ids of the comments
 */
router.post(
  '/comments/bulk-delete',
  auth.required,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await deleteComments(req.body.ids, req.auth?.user?.id);
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  },
);
`),
  ],
  seed: [edit(ART_SVC, `  for (const id of ids) {
    await deleteComment(Number(id), userId);
  }`, `  ids.forEach(async (id) => {
    await deleteComment(Number(id), userId);
  });`)],
  async test({ api, user, article, equal }) {
    const [a, b] = [await user('ann'), await user('bob')];
    const slug = await article(a, 'One');
    const { body } = await api('POST', `/articles/${slug}/comments`, { comment: { body: 'mine' } }, a);
    equal((await api('POST', '/comments/bulk-delete', { ids: [body.comment.id] }, b)).status, 404, "deleting someone else's comment");
  },
};
