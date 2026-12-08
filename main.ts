// LaunchRadar entry point for make.fun token-radar-01 (Node 22.18+, standard library only).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import model from './dashboard/model.js';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit === undefined ? fallback : hit.slice(prefix.length);
}

function boardIssue(board: Array<{ rank: number; slug: string; implied_value_usd: number; farm_steps: string[] }>, snapshot: { protocols: Array<{ slug: string }>; watchlist: string[] }): string | null {
  if (board.length < 100 || board.length > 4000) return `board size ${board.length}`;
  const snapSlugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  for (let i = 0; i < board.length; i++) {
    const r = board[i]!;
    if (!snapSlugs.has(r.slug) || seen.has(r.slug)) return `invalid/dup slug ${r.slug}`;
    seen.add(r.slug);
    if (r.rank !== i + 1) return `rank mismatch ${r.slug}`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14) return `bad value ${r.slug}`;
    if (i > 0 && r.implied_value_usd > board[i - 1]!.implied_value_usd) return `non-monotonic ${r.slug}`;
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) return `bad steps count ${r.slug}`;
    for (const st of r.farm_steps) if (st.trim().length < 20 || st.trim().length > 600) return `bad step length ${r.slug}`;
  }
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return 'constant values';
  for (const w of snapshot.watchlist) if (!seen.has(w)) return `missing watchlist ${w}`;
  return null;
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`launch-radar: snapshot not found at ${inputFile}\n`);
  process.exit(2);
}

const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const snapshot = model.parseSnapshot(readFileSync(inputFile, 'utf8'));
const { radar, stepsBySlug } = model.buildRadar(snapshot);

const board = radar.rows.map((r: Record<string, unknown>) => ({
  rank: r.rank as number,
  slug: r.slug as string,
  name: r.name as string,
  category: r.category,
  chains: r.chains,
  tvl_usd: r.tvl_usd,
  change_7d: r.change_7d,
  listed_at: r.listed_at,
  tier: r.tier,
  age_days: r.age_days,
  conditional_value_usd: r.v_cond,
  peer_token_odds: r.p_tok,
  implied_value_usd: r.implied_value_usd as number,
  bootstrap: { ev_p10: r.ev_p10, ev_p90: r.ev_p90, rank_p10: r.rank_p10, rank_p90: r.rank_p90 },
  farm_economics: r.farm,
  farm_steps: stepsBySlug[r.slug as string] as string[],
}));

const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`launch-radar: board gate violation: ${issue}\n`);
  process.exit(1);
}

const integrity = model.verifyIntegrity(radar, snapshot);
if (!integrity.ok) {
  process.stderr.write(`launch-radar: integrity check failed: ${JSON.stringify(integrity.checks)}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), `window.RADAR=${JSON.stringify(radar)};\nwindow.RADAR_SNAPSHOT=${JSON.stringify(snapshot)};\n`);

function copyDir(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const names = readdirSync(from).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const copied: string[] = [];
  for (const name of names) {
    if (name.startsWith('.')) continue;
    const src = join(from, name);
    if (!statSync(src).isFile()) continue;
    copyFileSync(src, join(to, name));
    copied.push(name);
  }
  return copied;
}

const dashFiles = copyDir(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyDir(join(here, 'screenshots'), join(out, 'screenshots'));

if (!process.argv.includes('--skip-dossier')) {
  if (shots.length < 3) {
    process.stderr.write(`launch-radar: screenshots/ holds ${shots.length} images (need 3..4)\n`);
    process.exit(1);
  }
  for (const name of shots) {
    if (!IMAGE_NAME.test(name)) {
      process.stderr.write(`launch-radar: invalid screenshot filename ${name}\n`);
      process.exit(1);
    }
  }
  const dossier = buildDossier(out, {
    text_max_bytes: TEXT_MAX_BYTES,
    screenshots: SCREENSHOT_CAPS,
    dashboard: { max_files: 400, max_bytes: 4_194_304 },
  });
  writeFileSync(join(out, 'dossier.json'), dossier);
}

process.stdout.write(
  `launch-radar: ${radar.counts.total} protocols (${radar.counts.watchlist} watchlist, ${radar.counts.early} early, ${radar.counts.excluded} excluded, ${radar.counts.live} live) -> ${board.length} ranked rows, ${dashFiles.length} dashboard files, ${shots.length} screenshots\n`,
);
