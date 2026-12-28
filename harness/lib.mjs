import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

export const ROOT = resolve(import.meta.dirname, '..');
export const WORK = join(ROOT, '.work');
export const APP = join(WORK, 'app');
export const UPSTREAM = 'https://github.com/gothinkster/node-express-realworld-example-app.git';
export const UPSTREAM_SHA = '30b68e1e881462b2f4164ea09ab4c4f5699c7b0b';
export const VARIANTS = ['seeded', 'clean'];
export const run = promisify(execFile);

const only = process.env.ONLY?.split(',');
export const cases = await Promise.all(
  readdirSync(join(ROOT, 'cases'))
    .filter((f) => /^\d\d-.*\.mjs$/.test(f) && (!only || only.includes(f.slice(0, 2))))
    .sort()
    .map(async (f) => ({ id: f.replace('.mjs', ''), ...(await import(join(ROOT, 'cases', f))).default })),
);

export function apply(dir, edits) {
  for (const e of edits) {
    const path = join(dir, e.file);
    if (e.create !== undefined) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, e.create);
    } else if (e.append !== undefined) appendFileSync(path, e.append);
    else {
      const text = readFileSync(path, 'utf8');
      const hits = text.split(e.find).length - 1;
      if (e.all ? hits < 1 : hits !== 1) throw new Error(`${e.file}: ${hits} matches for ${JSON.stringify(e.find.slice(0, 80))}`);
      writeFileSync(path, text.replaceAll(e.find, () => e.replace));
    }
  }
}

// A git repo with the app on main and the change as one commit on a branch; nothing in it says that a bug was seeded
export function makeRepo(dir, c, variant) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dirname(dir), { recursive: true });
  cpSync(APP, dir, { recursive: true, filter: (src) => !/\/app\/(\.git|node_modules)(\/|$)/.test(src) });
  const git = (...args) => execFileSync('git', ['-c', 'user.name=dev', '-c', 'user.email=dev@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-qm', 'chore: import app');
  git('checkout', '-qb', 'change');
  apply(dir, c.clean);
  if (variant === 'seeded') apply(dir, c.seed);
  git('add', '-A');
  git('commit', '-qm', c.title);
  return git('diff', 'main', 'change');
}

export async function pool(items, size, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}

export const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback);
export const writeJson = (path, data) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
};
