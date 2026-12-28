import { AUTH_SVC, edit } from './_shared.mjs';

const loginEmail = 'const email = userPayload.email?.trim()';

export default {
  title: 'fix: store emails in lower case\n\nAll emails in the database are already in lower case.',
  category: 'missed call site',
  bug: 'Sign-up and profile update store the email in lower case but login does not, so a user who types capitals cannot log in.',
  clean: [
    edit(AUTH_SVC, 'const email = input.email?.trim();', 'const email = input.email?.trim().toLowerCase();'),
    edit(AUTH_SVC, `${loginEmail};`, `${loginEmail}.toLowerCase();`),
    edit(AUTH_SVC, '      ...(email ? { email } : {}),\n', '      ...(email ? { email: email.trim().toLowerCase() } : {}),\n'),
  ],
  seed: [edit(AUTH_SVC, `${loginEmail}.toLowerCase();`, `${loginEmail};`)],
  async test({ api, equal }) {
    const credentials = { email: 'Ann@A.example', password: 'password' };
    equal((await api('POST', '/users', { user: { username: 'ann', ...credentials } })).status, 201, 'sign-up');
    equal((await api('POST', '/users/login', { user: credentials })).status, 200, 'login with the same email');
  },
};
