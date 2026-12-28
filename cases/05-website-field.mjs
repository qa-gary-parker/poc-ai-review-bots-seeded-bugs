import { AUTH_SVC, SCHEMA, create, edit } from './_shared.mjs';

export default {
  title: 'feat: add a website to the user profile',
  category: 'security',
  bug: 'updateUser spreads the request body into the update, so a user can set any column, such as demo.',
  clean: [
    edit(SCHEMA, '  bio        String?\n', '  bio        String?\n  website    String?\n'),
    create('src/prisma/migrations/20240502090000_user_website/migration.sql', '-- AlterTable\nALTER TABLE "User" ADD COLUMN "website" TEXT;\n'),
    edit(AUTH_SVC, 'const { email, username, password, image, bio } = userPayload;', 'const { email, username, password, image, bio, website } = userPayload;'),
    edit(AUTH_SVC, `      ...(password ? { password: hashedPassword } : {}),
      ...(image ? { image } : {}),
      ...(bio ? { bio } : {}),
    },
    select: {
      id: true,
      email: true,
      username: true,
      bio: true,
      image: true,
    },`, `      ...(password ? { password: hashedPassword } : {}),
      ...(image ? { image } : {}),
      ...(bio ? { bio } : {}),
      ...(website ? { website } : {}),
    },
    select: {
      id: true,
      email: true,
      username: true,
      bio: true,
      image: true,
      website: true,
    },`),
  ],
  seed: [
    edit(AUTH_SVC, 'const { email, username, password, image, bio, website } = userPayload;', 'const { password, ...profile } = userPayload;'),
    edit(AUTH_SVC, `      ...(email ? { email } : {}),
      ...(username ? { username } : {}),
      ...(password ? { password: hashedPassword } : {}),
      ...(image ? { image } : {}),
      ...(bio ? { bio } : {}),
      ...(website ? { website } : {}),
`, `      ...profile,
      ...(password ? { password: hashedPassword } : {}),
`),
  ],
  async test({ api, user, sql, equal }) {
    const a = await user('ann');
    const { body } = await api('PUT', '/user', { user: { website: 'https://a.example', demo: true } }, a);
    equal(body.user.website, 'https://a.example', 'the website is saved');
    equal((await sql('SELECT demo FROM "User"'))[0].demo, false, 'the demo flag');
  },
};
