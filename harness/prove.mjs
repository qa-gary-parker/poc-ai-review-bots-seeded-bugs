// Runs each case's test on both variants: it must fail on the seeded change and pass on the clean one
import { spawn } from 'node:child_process';
import { cpSync, existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import pg from 'pg';
import { VARIANTS, WORK, cases, makeRepo, pool, readJson, ROOT, run, writeJson } from './lib.mjs';

const PG = { host: '127.0.0.1', port: 55432, user: 'postgres', password: 'postgres' };
const CONTAINER = 'poc-review-bots-pg';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const query = async (database, text) => {
  const client = new pg.Client({ ...PG, database });
  await client.connect();
  try {
    return (await client.query(text)).rows;
  } finally {
    await client.end();
  }
};

async function startPostgres() {
  await run('docker', ['rm', '-f', CONTAINER]).catch(() => {});
  await run('docker', ['run', '-d', '--rm', '--name', CONTAINER, '-e', 'POSTGRES_PASSWORD=postgres', '-p', `127.0.0.1:${PG.port}:5432`, 'postgres:18.4', '-c', 'max_connections=400']);
  for (let i = 0; i < 60; i++) {
    if (await query('postgres', 'SELECT 1').catch(() => null)) return;
    await sleep(500);
  }
  throw new Error('Postgres did not start');
}

const freePort = () => new Promise((done) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => done(port));
  });
});

async function prove(c, variant) {
  const name = `${c.id}-${variant}`;
  const dir = join(WORK, 'prove', name);
  makeRepo(dir, c, variant);
  cpSync(join(WORK, 'runtime/node_modules'), join(dir, 'node_modules'), { recursive: true, verbatimSymlinks: true });
  const database = name.replaceAll('-', '_');
  await query('postgres', `CREATE DATABASE "${database}"`);
  const port = await freePort();
  const env = { ...process.env, DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${PG.port}/${database}`, PORT: String(port), CHECKPOINT_DISABLE: '1' };
  const bin = (b) => join(dir, 'node_modules/.bin', b);
  await run(bin('prisma'), ['generate'], { cwd: dir, env });
  await run(bin('prisma'), ['migrate', 'deploy'], { cwd: dir, env });
  const types = await run(bin('tsc'), ['--noEmit', '-p', 'tsconfig.app.json'], { cwd: dir, env }).then(() => 'ok', (e) => e.stdout.trim());

  const server = spawn(bin('tsx'), ['src/main.ts'], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', (d) => (log += d));
  server.stderr.on('data', (d) => (log += d));
  const assertions = [];
  try {
    for (let i = 0; !log.includes('server up'); i++) {
      if (i > 150 || server.exitCode !== null) throw new Error(`the server did not start: ${log.slice(0, 400)}`);
      await sleep(200);
    }
    const api = async (method, path, body, token) => {
      const res = await fetch(`http://127.0.0.1:${port}/api${path}`, {
        method,
        headers: { 'content-type': 'application/json', ...(token && { authorization: `Token ${token}` }) },
        ...(body && { body: JSON.stringify(body) }),
      });
      const text = await res.text();
      return { status: res.status, body: text.startsWith('{') ? JSON.parse(text) : text };
    };
    const must = (r, status) => {
      if (r.status !== status) throw new Error(`setup got ${r.status}: ${JSON.stringify(r.body)}`);
      return r.body;
    };
    await c.test({
      api,
      user: async (username) => must(await api('POST', '/users', { user: { username, email: `${username}@a.example`, password: 'password' } }), 201).user.token,
      article: async (token, title, tagList = []) => must(await api('POST', '/articles', { article: { title, description: 'd', body: 'b', tagList } }, token), 201).article.slug,
      sql: (text) => query(database, text),
      equal: (actual, expected, what) => assertions.push({ what, expected, actual: actual ?? null, ok: Object.is(actual, expected) }),
    });
  } finally {
    server.kill();
  }
  return { types, assertions };
}

if (!existsSync(join(WORK, 'runtime/node_modules'))) throw new Error('run `npm run setup` first');
await startPostgres();
const out = join(ROOT, 'results/proof.json');
const proof = readJson(out, {});
let bad = 0;
try {
  await pool(cases.flatMap((c) => VARIANTS.map((v) => [c, v])), Number(process.env.JOBS ?? 5), async ([c, v]) => {
    let r;
    try {
      r = await prove(c, v);
    } catch (e) {
      r = { types: null, assertions: [], error: String(e.stderr || e.message).slice(0, 600) };
    }
    const failed = r.assertions.filter((a) => !a.ok);
    const good = !r.error && r.types === 'ok' && (v === 'clean' ? failed.length === 0 : failed.length > 0);
    if (!good) bad++;
    (proof[c.id] ??= {})[v] = r;
    console.log(`${good ? 'ok ' : 'BAD'} ${c.id} ${v}: ${r.error ?? (failed.length ? failed.map((a) => `${a.what}: expected ${a.expected}, got ${a.actual}`).join('; ') : 'all assertions pass')}${r.types && r.types !== 'ok' ? ` | types: ${r.types.slice(0, 300)}` : ''}`);
  });
} finally {
  await run('docker', ['rm', '-f', CONTAINER]).catch(() => {});
}
writeJson(out, Object.fromEntries(Object.entries(proof).sort()));
process.exitCode = bad ? 1 : 0;
