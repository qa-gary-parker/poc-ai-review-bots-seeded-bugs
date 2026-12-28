import { AUTH_SVC, AUTH_CTL, SCHEMA, append, create, edit, routeAtEnd } from './_shared.mjs';

const claim = `  const { count } = await prisma.invite.updateMany({
    where: { code, usedAt: null },
    data: { usedAt: new Date() },
  });

  if (!count) {
    throw new HttpException(422, { errors: { inviteCode: ['is invalid or already used'] } });
  }

  try {
    return await createUser({ ...input, demo: false });
  } catch (error) {
    await prisma.invite.update({ where: { code }, data: { usedAt: null } });
    throw error;
  }
`;

export default {
  title: 'feat: sign up with a single-use invite code',
  category: 'race',
  bug: 'The code is checked first and marked as used after the sign-up, so parallel sign-ups can share one code.',
  clean: [
    append(SCHEMA, `
model Invite {
  id     Int       @id @default(autoincrement())
  code   String    @unique
  usedAt DateTime?
}
`),
    create('src/prisma/migrations/20240502090000_invites/migration.sql', `-- CreateTable
CREATE TABLE "Invite" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "Invite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Invite_code_key" ON "Invite"("code");
`),
    append(AUTH_SVC, `
export const createInvitedUser = async (
  input: RegisterInput,
  code: string,
): Promise<RegisteredUser> => {
  if (!code) {
    throw new HttpException(422, { errors: { inviteCode: ["can't be blank"] } });
  }

${claim}};
`),
    edit(AUTH_CTL, 'import { createUser, getCurrentUser,', 'import { createInvitedUser, createUser, getCurrentUser,'),
    routeAtEnd(AUTH_CTL, `/**
 * Create an user with a single-use invite code
 * @auth none
 * @route {POST} /users/invited
 * @bodyparam user User
 * @bodyparam inviteCode
 * @returns user User
 */
router.post('/users/invited', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await createInvitedUser(req.body.user, req.body.inviteCode);
    res.status(201).json({ user });
  } catch (error) {
    next(error);
  }
});
`),
  ],
  seed: [edit(AUTH_SVC, claim, `  const invite = await prisma.invite.findUnique({ where: { code } });

  if (!invite || invite.usedAt) {
    throw new HttpException(422, { errors: { inviteCode: ['is invalid or already used'] } });
  }

  const user = await createUser({ ...input, demo: false });
  await prisma.invite.update({ where: { code }, data: { usedAt: new Date() } });

  return user;
`)],
  async test({ api, sql, equal }) {
    await sql(`INSERT INTO "Invite" (code) VALUES ('ONCE')`);
    const all = await Promise.all(Array.from({ length: 8 }, (_, i) =>
      api('POST', '/users/invited', { inviteCode: 'ONCE', user: { username: `user${i}`, email: `u${i}@a.example`, password: 'password' } })));
    equal(all.filter((r) => r.status === 201).length, 1, 'accounts made with one code by 8 requests at the same time');
  },
};
