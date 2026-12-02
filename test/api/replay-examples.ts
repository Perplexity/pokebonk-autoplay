/**
 * Helper of test/api/examples.test.ts and test/api/examples-late.release.ts (not a test file itself): replays the
 * run the step examples of docs/api/examples/ were recorded from, with the engine asked at every step as an app asks
 * it, and requires each example's observation and response, field for field, except meta.api.
 *
 * The replay runs in a child process (`replayInChild`): the game cancels Web Animations, the DOM library then rejects
 * their `finished` promise, and the sim logs that as a browser would (src/sim/browser.ts); the test runner would count
 * it against the test. In a child, only the replay's verdict comes back.
 *
 *   node test/api/replay-examples.ts --late=0|1    prints @@RESULT@@{"ok":true,"checked":n} or @@ERROR@@{"message"}
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createEnvironment } from '../../src/environment/index.ts';
import type { Observation } from '../../src/environment/index.ts';
import { accountOptions } from '../../src/player/plan.ts';
import { createEngine } from '../../packages/api/src/engine.ts';
import { routeMapFeed } from '../../packages/api/src/route-map.ts';
import { prepare } from '../../packages/api/src/prepare.ts';
import type { GameHandle } from '../../packages/api/src/prepare.ts';

export const EXAMPLES = resolve('docs/api/examples');
export const readExample = (f: string) => JSON.parse(readFileSync(join(EXAMPLES, f), 'utf8'));
export const exampleFiles = () => readdirSync(EXAMPLES).filter((f) => f.endsWith('.json'));
export const plain = (v: unknown) => JSON.parse(JSON.stringify(v));
export const noApi = (r: any) => ({ ...r, meta: { ...r.meta, api: '<any>' } });

/** The step examples, in step order: `late` false for the ones npm test replays, true for the ones checked at release. */
export function stepExamples(late: boolean): any[] {
  return exampleFiles().map(readExample).filter((e) => typeof e.step === 'number' && e.request && e.response && (e.checkedAt === 'release') === late).sort((a, b) => a.step - b.step);
}

export async function replayExamples(game: GameHandle, steps: any[]): Promise<void> {
  const { seed, setup } = steps[0];
  assert.ok(steps.every((e) => e.seed === seed && JSON.stringify(e.setup) === JSON.stringify(setup)), 'one run');
  const env = createEnvironment({ species: setup.pokemon, map: setup.map, tier: setup.tier, ...accountOptions(setup.pokemon) });
  try {
    const engine = createEngine({ game, pokemon: setup.pokemon, map: setup.map, tier: setup.tier, account: setup.account });
    const feed = routeMapFeed(() => env.routeMap());
    let obs: Observation = feed(await env.reset({ seed }));
    engine.reset(seed);
    for (const ex of steps) {
      for (;;) {
        const d = engine.decide(obs);
        if (obs.step === ex.step) {
          assert.deepEqual(plain(obs), ex.request, `${ex.name}: the observation at step ${ex.step}`);
          assert.deepEqual(noApi(plain(d)), noApi(ex.response), `${ex.name}: the response`);
        }
        const r = await env.step(d.action);
        obs = feed(r.observation);
        if (obs.step > ex.step) break;
        assert.ok(!r.terminated && !r.truncated, `the run ended before ${ex.name}`);
      }
    }
  } finally { await env.close(); }
}

/** Replay the early (late = false) or late step examples in a child process; resolves with how many were checked. */
export function replayInChild(late: boolean): Promise<number> {
  return new Promise((done, fail) => {
    const c = spawn(process.execPath, [fileURLToPath(import.meta.url), `--late=${late ? 1 : 0}`], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { err += d; });
    c.on('close', (code) => {
      const m = /@@(RESULT|ERROR)@@(.*)/.exec(out);
      if (!m) return fail(new Error(`the replay process gave nothing (exit ${code})\n${err.slice(-2000)}`));
      const v = JSON.parse(m[2]);
      if (m[1] === 'ERROR') return fail(new Error(v.message));
      done(v.checked);
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const write = (line: string) => new Promise<void>((d) => { process.stdout.write(line + '\n', () => d()); });
  try {
    const steps = stepExamples(process.argv.includes('--late=1'));
    if (!steps.length) throw new Error('no step examples to replay');
    await replayExamples(await prepare({ gameDir: 'mirror', cacheDir: 'data/game-knowledge' }), steps);
    await write('@@RESULT@@' + JSON.stringify({ ok: true, checked: steps.length }));
  } catch (e) {
    await write('@@ERROR@@' + JSON.stringify({ message: String((e as Error)?.message ?? e).slice(0, 20000) }));
  }
  process.exit(0);
}
