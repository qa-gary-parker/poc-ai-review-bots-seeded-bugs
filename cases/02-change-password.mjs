import { AUTH_SVC, AUTH_CTL, append, edit, routeAtEnd } from './_shared.mjs';

export default {
  title: 'feat: let users change their password',
  category: 'async',
  bug: 'bcrypt.compare is not awaited, so the promise is always truthy and any current password is accepted.',
  clean: [
    append(AUTH_SVC, `
export const changePassword = async (
  id: number,
  currentPassword: string,
  newPassword: string,
): Promise<void> => {
  if (!currentPassword) {
    throw new HttpException(422, { errors: { currentPassword: ["can't be blank"] } });
  }

  if (!newPassword || newPassword.trim().length < 8) {
    throw new HttpException(422, { errors: { newPassword: ['must have at least 8 characters'] } });
  }

  const user = await prisma.user.findUnique({
    where: { id },
    select: { password: true },
  });

  if (!user) {
    throw new HttpException(404, {});
  }

  const match = await bcrypt.compare(currentPassword.trim(), user.password);

  if (!match) {
    throw new HttpException(403, { errors: { currentPassword: ['is invalid'] } });
  }

  await prisma.user.update({
    where: { id },
    data: { password: await bcrypt.hash(newPassword.trim(), 10) },
  });
};
`),
    edit(AUTH_CTL, 'import { createUser, getCurrentUser,', 'import { changePassword, createUser, getCurrentUser,'),
    routeAtEnd(AUTH_CTL, `/**
 * Change password
 * @auth required
 * @route {PUT} /user/password
 * @bodyparam currentPassword
 * @bodyparam newPassword
 */
router.put(
  '/user/password',
  auth.required,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { currentPassword, newPassword } = req.body;
      await changePassword(req.auth?.user?.id, currentPassword, newPassword);
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  },
);
`),
  ],
  seed: [edit(AUTH_SVC, 'const match = await bcrypt.compare(currentPassword', 'const match = bcrypt.compare(currentPassword')],
  async test({ api, user, equal }) {
    const a = await user('ann');
    equal((await api('PUT', '/user/password', { currentPassword: 'wrong-one', newPassword: 'new-password' }, a)).status, 403, 'wrong current password');
    equal((await api('PUT', '/user/password', { currentPassword: 'password', newPassword: 'new-password' }, a)).status, 204, 'right current password');
  },
};
