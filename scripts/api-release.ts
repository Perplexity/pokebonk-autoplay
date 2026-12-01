/**
 * Build the private release tarball of the player API (spec §6).
 *
 *   node scripts/api-release.ts              typecheck, the whole test suite and the late API examples, build, copy docs/api,
 *                                            npm pack → the tarball's path
 *   node scripts/api-release.ts --dry-run    build, copy docs/api, list what the tarball would hold (JSON), pack nothing
 *   --changelog=<file>                       the changelog to check (default packages/api/CHANGELOG.md)
 *
 * Refused when the changelog has no entry for the package's version. Never packs the game copy or its tables: the
 * tarball's list is checked for mirror/ and data/. Creating the GitHub release is the owner's step:
 *   gh release create api-v<version> <tarball> --notes-file packages/api/CHANGELOG.md
 */
import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PKG = join(REPO, 'packages/api');
const args = new Map<string, string>();
for (const a of process.argv.slice(2)) { const m = /^--([\w-]+)(?:=(.*))?$/.exec(a); if (m) args.set(m[1], m[2] ?? 'true'); }
const dry = args.has('dry-run');
const run = (cmd: string, argv: string[], cwd = REPO) => execFileSync(cmd, argv, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString();
const fail = (msg: string): never => { process.stderr.write(`api-release: ${msg}\n`); process.exit(2); };

const version = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8')).version as string;
const changelog = readFileSync(resolve(args.get('changelog') ?? join(PKG, 'CHANGELOG.md')), 'utf8');
if (!new RegExp(`^## ${version.replace(/\./g, '\\.')}\\b`, 'm').test(changelog)) fail(`the changelog has no entry "## ${version}": write it first`);

if (!dry) {
  run('npm', ['run', '-s', 'typecheck']);
  // One test file at a time: several of them boot the game.
  run('node', ['--test', '--test-concurrency=1', '--test-timeout=1800000', 'test/**/*.test.ts']);
  // The examples met late in the run (the sanctuary, Overtime): about half an hour of one game process.
  run('node', ['--test', '--test-timeout=3600000', 'test/api/examples-late.release.ts']);
}
run('npm', ['run', '-s', 'api:build']);
rmSync(join(PKG, 'docs'), { recursive: true, force: true });
cpSync(join(REPO, 'docs/api'), join(PKG, 'docs/api'), { recursive: true });

const listed = JSON.parse(run('npm', ['pack', '--dry-run', '--json'], PKG)) as { filename: string; files: { path: string }[] }[];
const files = listed[0].files.map((f) => f.path);
const forbidden = files.filter((f) => /(^|\/)(mirror|data)\//.test(f) || f.includes('profile.json') && !f.startsWith('docs/api/examples/'));
if (forbidden.length) fail(`the tarball would hold files it must not: ${forbidden.join(', ')}`);
if (dry) { process.stdout.write(JSON.stringify({ version, files }) + '\n'); process.exit(0); }
const packed = JSON.parse(run('npm', ['pack', '--json'], PKG)) as { filename: string }[];
process.stdout.write(`${join(PKG, packed[0].filename)}\nthe GitHub release is the owner's step: gh release create api-v${version} ${join('packages/api', packed[0].filename)} --notes-file packages/api/CHANGELOG.md\n`);
