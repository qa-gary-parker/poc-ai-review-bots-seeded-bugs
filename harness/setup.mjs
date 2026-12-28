// Fetches the demo app at a fixed commit and installs only what is needed to run it
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP, UPSTREAM, UPSTREAM_SHA, WORK } from './lib.mjs';

const RUNTIME = ['@prisma/client', 'prisma', 'bcryptjs', 'body-parser', 'cors', 'express', 'express-jwt', 'jsonwebtoken', 'slugify', 'tslib', 'typescript',
  '@ngneat/falso', '@types/bcryptjs', '@types/cors', '@types/express', '@types/node'];

rmSync(APP, { recursive: true, force: true });
mkdirSync(APP, { recursive: true });
const git = (...args) => execFileSync('git', args, { cwd: APP, stdio: 'inherit' });
git('init', '-q');
git('fetch', '-q', '--depth', '1', UPSTREAM, UPSTREAM_SHA);
git('checkout', '-q', 'FETCH_HEAD');

const pkg = JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(APP, 'package-lock.json'), 'utf8'));
const deps = Object.fromEntries(RUNTIME.map((name) => [name, lock.packages[`node_modules/${name}`]?.version ?? pkg.dependencies[name]]));
const runtime = join(WORK, 'runtime');
mkdirSync(runtime, { recursive: true });
writeFileSync(join(runtime, 'package.json'), JSON.stringify({ private: true, dependencies: { ...deps, tsx: '4.20.6' } }, null, 2));
execFileSync('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts=false'], { cwd: runtime, stdio: 'inherit' });
