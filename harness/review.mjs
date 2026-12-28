// Usage: node harness/review.mjs <bot> [round]. Reviews every change that has no saved result yet
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, VARIANTS, cases, makeRepo, pool, readJson, writeJson } from './lib.mjs';

const exec = (cmd, args, options) => new Promise((done) => {
  const started = Date.now();
  const p = spawn(cmd, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'], timeout: 15 * 60_000 });
  let stdout = '';
  let stderr = '';
  p.stdout.on('data', (d) => (stdout += d));
  p.stderr.on('data', (d) => (stderr += d));
  p.on('error', (e) => (stderr += e.message));
  p.on('close', (code) => done({ code, stdout, stderr, seconds: Math.round((Date.now() - started) / 1000) }));
});

const BOTS = {
  codex: {
    jobs: 1,
    // An empty config folder, so that no personal instructions, plugins or model choice reach the review
    async review(cwd, tmp) {
      const CODEX_HOME = join(tmp, 'codex-home');
      mkdirSync(CODEX_HOME);
      symlinkSync(join(homedir(), '.codex/auth.json'), join(CODEX_HOME, 'auth.json'));
      let r;
      for (let i = 0; i < 6; i++) {
        r = await exec('codex', ['review', '--base', 'main'], { cwd, env: { ...process.env, CODEX_HOME } });
        if (!r.stderr.includes('429 Too Many Requests')) break;
        await new Promise((done) => setTimeout(done, 60_000));
      }
      if (r.code !== 0 || !r.stdout.trim() || r.stdout.includes('Review was interrupted')) throw new Error(r.stderr.slice(-600));
      return { seconds: r.seconds, tool: r.stderr.match(/OpenAI Codex (v\S+)/)?.[1], model: r.stderr.match(/^model: (.+)$/m)?.[1], text: r.stdout.trim() };
    },
  },
  claude: {
    jobs: 6,
    // The level is explicit: without it the command reuses the last level typed on this machine
    async review(cwd) {
      const r = await exec('claude', ['-p', '/code-review medium', '--model', 'sonnet', '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence', '--output-format', 'json'], { cwd });
      const out = r.code === 0 ? JSON.parse(r.stdout) : {};
      if (out.is_error !== false || !out.result) throw new Error((r.stderr || r.stdout).slice(-600));
      return { seconds: r.seconds, model: Object.keys(out.modelUsage).join(', '), costUsd: out.total_cost_usd, text: out.result };
    },
  },
  coderabbit: {
    jobs: 1,
    async review(cwd) {
      let r, events;
      // The free plan allows 3 CLI reviews an hour, so a rate limit means wait, not fail
      for (;;) {
        r = await exec(process.env.CODERABBIT_BIN ?? 'coderabbit', ['review', '--agent', '--committed', '--base', 'main'], { cwd });
        events = r.stdout.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
        if (r.code === 0 || !/rate.?limit/i.test(JSON.stringify(events.at(-1) ?? ''))) break;
        await new Promise((done) => setTimeout(done, 10 * 60_000));
      }
      if (r.code !== 0) throw new Error(JSON.stringify(events.at(-1) ?? r.stderr.slice(-600)));
      const findings = events.filter((e) => e.type === 'finding');
      return { seconds: r.seconds, findings, text: findings.map((f) => `[${f.severity}] ${f.fileName}:${f.startLine ?? ''} ${f.title ?? ''}\n${f.comment ?? f.codegenInstructions ?? ''}`).join('\n\n') || 'No findings.' };
    },
  },
};

const [name, round = '1'] = process.argv.slice(2);
const bot = BOTS[name];
if (!bot) throw new Error(`bot must be one of ${Object.keys(BOTS).join(', ')}`);
const file = (c, v) => join(ROOT, 'results/raw', name, `${c.id}.${v}.${round}.json`);
// All seeded changes first, so a slow bot gives its catch rate before the clean changes
const todo = VARIANTS.flatMap((v) => cases.map((c) => [c, v])).filter(([c, v]) => !readJson(file(c, v)));
let errors = 0;
await pool(todo, bot.jobs, async ([c, v]) => {
  if (errors >= 3) return;
  // A neutral path outside this repo: a reviewer that looks around must not find the case files
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'review-')));
  const cwd = join(tmp, 'app');
  try {
    makeRepo(cwd, c, v);
    const r = await bot.review(cwd, tmp);
    writeJson(file(c, v), JSON.parse(JSON.stringify({ at: new Date().toISOString(), ...r }).replaceAll(`${cwd}/`, '').replaceAll(cwd, '.')));
    console.log(`ok  ${name} ${c.id} ${v} r${round} ${r.seconds}s`);
  } catch (e) {
    errors++;
    console.log(`ERR ${name} ${c.id} ${v} r${round}: ${e.message.slice(0, 500)}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
process.exitCode = errors ? 1 : 0;
