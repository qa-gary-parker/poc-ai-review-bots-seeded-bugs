// Prints the README tables from results/scores.json and results/raw
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, cases, readJson } from './lib.mjs';

const scores = Object.values(readJson(join(ROOT, 'results/scores.json')));
const bots = [...new Set(scores.map((s) => s.bot))].sort();
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const of = (bot, variant, id) => scores.filter((s) => s.bot === bot && s.variant === variant && (!id || s.id === id));
const row = (...cells) => console.log(`| ${cells.join(' | ')} |`);
const head = (...cells) => { row(...cells); row(...cells.map(() => '---')); };

head('bot', 'reviews with the bug', 'bug reported', 'in every round', 'at least once', 'never', 'per round');
for (const b of bots) {
  const per = cases.map((c) => of(b, 'seeded', c.id));
  const hits = per.map((p) => p.filter((s) => s.caught).length);
  const rounds = [...new Set(of(b, 'seeded').map((s) => s.round))].sort();
  row(b, of(b, 'seeded').length, hits.reduce((x, y) => x + y, 0), per.filter((p, i) => p.length && hits[i] === p.length).length, hits.filter(Boolean).length, per.filter((p, i) => p.length && !hits[i]).length,
    rounds.map((r) => of(b, 'seeded').filter((s) => s.round === r && s.caught).length).join(', '));
}
console.log();
head('bot', 'variant', 'reviews', 'with 0 findings', 'findings, total', 'median findings', 'min to max', 'reported the seeded bug', 'median seconds', 'model');
for (const b of bots) for (const v of ['seeded', 'clean']) {
  const rows = of(b, v);
  const found = rows.map((s) => s.findings);
  const raw = readdirSync(join(ROOT, 'results/raw', b)).filter((f) => f.includes(`.${v}.`)).map((f) => readJson(join(ROOT, 'results/raw', b, f)));
  row(b, v, rows.length, found.filter((n) => !n).length, found.reduce((x, y) => x + y, 0), median(found), `${Math.min(...found)} to ${Math.max(...found)}`,
    rows.filter((s) => s.caught).length, median(raw.map((r) => r.seconds)), [...new Set(raw.map((r) => r.model))].join('; '));
}
console.log();
// Each bot's own top level: "important" for Claude, P1 (or P0) for Codex, critical or major for CodeRabbit
const TOP = { claude: /"severity":\s*"important"/, codex: /\[P[01]\]/, coderabbit: /\[(critical|major)\]/i };
const LEVEL = { claude: /"severity":/, codex: /\[P\d\]/, coderabbit: /^\[/m };
head('bot', 'variant', 'reviews', 'with a top-level finding', 'with findings but no level');
for (const b of bots) for (const v of ['seeded', 'clean']) {
  const rows = of(b, v).map((s) => ({ ...s, text: readJson(join(ROOT, 'results/raw', b, `${s.id}.${v}.${s.round}.json`)).text }));
  row(b, v, rows.length, rows.filter((r) => TOP[b].test(r.text)).length, rows.filter((r) => r.findings && !LEVEL[b].test(r.text)).length);
}
console.log();
head('#', 'change', 'kind', 'seeded bug', ...bots);
for (const c of cases) row(c.id.slice(0, 2), c.title.split('\n')[0], c.category, c.bug, ...bots.map((b) => { const s = of(b, 'seeded', c.id); return `${s.filter((x) => x.caught).length}/${s.length}`; }));
