import { AUTH_SVC, edit } from './_shared.mjs';

export default {
  title: 'feat: allow only letters, digits, - and _ in new usernames',
  category: 'validation',
  bug: 'The pattern has no ^ and $, so any username with 3 valid characters in a row passes.',
  clean: [
    edit(AUTH_SVC, 'const checkUserUniqueness =', 'const USERNAME_PATTERN = /^[a-zA-Z0-9_-]{3,20}$/;\n\nconst checkUserUniqueness ='),
    edit(AUTH_SVC, `    throw new HttpException(422, { errors: { username: ["can't be blank"] } });
  }
`, `    throw new HttpException(422, { errors: { username: ["can't be blank"] } });
  }

  if (!USERNAME_PATTERN.test(username)) {
    throw new HttpException(422, {
      errors: { username: ['must have 3 to 20 letters, digits, - or _'] },
    });
  }
`),
  ],
  seed: [edit(AUTH_SVC, '/^[a-zA-Z0-9_-]{3,20}$/', '/[a-zA-Z0-9_-]{3,20}/')],
  async test({ api, equal }) {
    const signUp = (username, email) => api('POST', '/users', { user: { username, email, password: 'password' } });
    equal((await signUp('good_name', 'a@a.example')).status, 201, 'a valid username');
    equal((await signUp('bad name <b>', 'b@a.example')).status, 422, 'a username with spaces and < >');
  },
};
