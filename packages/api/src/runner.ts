import { fork } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError } from './errors.ts';
import type { ApiErrorCode } from './errors.ts';
import { MODES } from './engine.ts';
import type { EngineOptions, Meta } from './engine.ts';
import { validateProfile } from './profile.ts';
import { parseTarget } from './target.ts';
import type { TargetBuild } from './target.ts';
import { loadValuationKnowledge } from '../../../src/player/values.ts';
import type { Action, ChoiceAction, Observation } from '../../../src/environment/types.ts';
import type { FinalBuild } from '../../../src/storage/records.ts';
import type { Counters } from '../../../src/observations/state.ts';

/** The runner takes the engine's options; the route is the game's own (from the app's copy). */
export type RunnerOptions = Omit<EngineOptions, 'route'>;

/** One decision of the player: what it saw, what it did and why. */
export interface StepEvent { observation: Observation; action: Action; reason: string; intent: { kind: string; note: string } }

/** One dialog of the game: what was asked, the options, what the player chose and why. */
export interface DecisionEvent { serial: number; kind: string; options: { id: string; label: string }[]; chosen: Action | ChoiceAction; reason: string; gameTime: number }

/** A finished run. `rankedKos` is what the leaderboard shows: the KOs, plus the Overtime bonus when it was cashed. */
export interface RunResult {
  seed: number;
  rankedKos: number;
  kos: number;
  overtimeBonus: number;
  overtimeCashed: boolean;
  level: number;
  /** Seconds of the run's clock. */
  gameTime: number;
  /** Why the run ended (the environment's words: fainted, the time cap, …). */
  endCause: string;
  victory: boolean;
  /** Decisions of the player. */
  steps: number;
  finalBuild: FinalBuild;
  counters: Counters;
  meta: Meta;
}

export interface Runner {
  on(event: 'step', f: (s: StepEvent) => void): Runner;
  on(event: 'decision', f: (d: DecisionEvent) => void): Runner;
  /** Play one whole run in a new game process and return its result. */
  play(o: { seed: number; maxGameTime?: number }): Promise<RunResult>;
  /** Open a run to be played one decision at a time with `step()`. */
  start(o: { seed: number; maxGameTime?: number }): Promise<void>;
  /** The next decision of the open run, or null once it is over (then `result` holds it). */
  step(): Promise<StepEvent | null>;
  /** The result of the last run that ended, or null. */
  readonly result: RunResult | null;
  /** The target build read from `target`, or null. */
  readonly target: TargetBuild | null;
  /** The process id of the open run's game process, or null. */
  readonly pid: number | null;
  /** End the open run's game process, if any, and resolve once it has ended. A `play` or `step` waiting on that run rejects `RUN_CRASHED` with `value: 'closed'`; a run started after it is its own. */
  close(): Promise<void>;
}

/** Default cap on a run's clock: 9000 s, as the batches play (a whole run with every Overtime round). */
export const DEFAULT_MAX_GAME_TIME = 9000;

type FromChild = { type: 'step'; event: StepEvent } | { type: 'decision'; event: DecisionEvent } | { type: 'result'; result: RunResult } | { type: 'error'; code: ApiErrorCode; message: string; field?: string };

/** The runner (spec §4.3): the app's own game copy headless, one run per game process, every step reported. */
export function createRunner(o: RunnerOptions): Runner {
  const mode = o.mode ?? 'ranked-kos';
  if (!MODES.includes(mode)) throw new ApiError('OPTION_INVALID', `mode "${String(mode)}" is not one the package plays (it plays: ${MODES.join(', ')})`, { field: 'mode', value: mode });
  const knowledge = loadValuationKnowledge(o.game.build, o.game.knowledgeDir);
  if (o.account !== 'preset') validateProfile(o.account, o.pokemon, knowledge);
  else if (knowledge.kitOf(o.pokemon).length === 0) throw new ApiError('OPTION_INVALID', `${o.pokemon} is not a League member of game build ${o.game.build}`, { field: 'pokemon', value: o.pokemon });
  const target = o.target !== undefined ? parseTarget(o.target, o.pokemon, knowledge) : null;
  const listeners = { step: [] as ((s: StepEvent) => void)[], decision: [] as ((d: DecisionEvent) => void)[] };
  let child: ChildProcess | null = null, result: RunResult | null = null, closing: ChildProcess | null = null;
  let queue: (StepEvent | null)[] = [], waiting: { done: (s: StepEvent | null) => void; fail: (e: ApiError) => void } | null = null, paced = false, failure: ApiError | null = null;

  const here = fileURLToPath(import.meta.url);
  const childPath = join(dirname(here), `runner-child${here.endsWith('.ts') ? '.ts' : '.js'}`);

  function open(seed: number, maxGameTime: number, pacedRun: boolean): Promise<RunResult> {
    if (child) throw new ApiError('OPTION_INVALID', 'a run is already open on this runner: one run at a time (make another runner for runs in parallel)');
    paced = pacedRun; queue = []; failure = null; result = null;
    const c = child = fork(childPath, [], { serialization: 'advanced', stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    let stderr = '';
    c.stderr?.on('data', (d) => { stderr = (stderr + d).slice(-4000); });
    return new Promise<RunResult>((done, fail) => {
      let settled = false;
      // A run touches the runner's shared state only while it is the open run. close() waits for the process to end, so
      // no process should end after the next run opens; if one did, it would settle its own promise and nothing else.
      const finish = (r: RunResult | null, e: ApiError | null) => {
        if (settled) return; settled = true;
        if (child !== c) { if (e) fail(e); else done(r!); return; }
        child = null;
        if (r) result = r;
        if (e) failure = e;
        if (paced) { if (waiting) { const w = waiting; waiting = null; e ? w.fail(e) : w.done(null); } else queue.push(null); }
        if (e) fail(e); else done(r!);
      };
      c.on('message', (m: FromChild) => {
        if (child !== c) return;
        if (m.type === 'step') { for (const f of listeners.step) f(m.event); if (paced) { if (waiting) { const w = waiting; waiting = null; w.done(m.event); } else queue.push(m.event); } }
        else if (m.type === 'decision') for (const f of listeners.decision) f(m.event);
        else if (m.type === 'result') finish(m.result, null);
        else finish(null, new ApiError(m.code, m.message, { field: m.field }));
      });
      c.on('exit', (code, signal) => finish(null, closing === c ? new ApiError('RUN_CRASHED', 'the run was closed by close() before it ended', { value: 'closed' }) : new ApiError('RUN_CRASHED', `the game process ended before the run did (${signal ? `signal ${signal}` : `exit code ${code}`})${stderr.trim() ? `: ${stderr.trim().split('\n').slice(-3).join(' ')}` : ''}`, { value: signal ?? code })));
      c.send({ type: 'start', options: { ...o, mode }, seed, maxGameTime, paced: pacedRun, steps: listeners.step.length > 0 });
    });
  }

  let pacedRun: Promise<RunResult> | null = null;
  const runner: Runner = {
    on(event: 'step' | 'decision', f: (x: any) => void) { listeners[event].push(f); return runner; },
    play: async ({ seed, maxGameTime = DEFAULT_MAX_GAME_TIME }) => open(seed, maxGameTime, false),
    async start({ seed, maxGameTime = DEFAULT_MAX_GAME_TIME }) { pacedRun = open(seed, maxGameTime, true); pacedRun.catch(() => {}); },
    async step() {
      if (!pacedRun) throw new ApiError('OPTION_INVALID', 'step() needs an open run: call start() first');
      if (failure) throw failure;
      if (!queue.length && failure) throw failure;
      const next = queue.length ? queue.shift()! : child ? await new Promise<StepEvent | null>((done, fail) => { waiting = { done, fail }; }) : null;
      if (next && child) child.send({ type: 'next' });
      return next;
    },
    get result() { return result; },
    get target() { return target; },
    get pid() { return child?.pid ?? null; },
    async close() {
      if (!child) return;
      const c = closing = child;
      const gone = new Promise<void>((done) => c.once('exit', () => done()));
      c.kill('SIGKILL');
      await gone;
    },
  };
  return runner;
}
