/**
 * One run of the runner, in a process of its own (one game per process; a crash ends one run). Started by
 * runner.ts with fork(); never run directly by an app. It plays with the batch runner's own episode loop
 * (src/runner/episode.ts), the engine as its policy, so a run's result is summed up exactly as the batches sum it.
 */
import { createEnvironment } from '../../../src/environment/index.ts';
import type { Action, GameEnvironment, Observation } from '../../../src/environment/types.ts';
import { UnknownSituationError } from '../../../src/environment/types.ts';
import { runEpisode } from '../../../src/runner/episode.ts';
import { PLAN, accountOptions, planWith } from '../../../src/player/plan.ts';
import { loadValuationKnowledge } from '../../../src/player/values.ts';
import { ApiError } from './errors.ts';
import { createEngine } from './engine.ts';
import type { EngineOptions } from './engine.ts';
import { measuredFor } from './measured.ts';
import { parseTarget, planOverrides } from './target.ts';
import { routeMapFeed } from './route-map.ts';

type Start = { type: 'start'; options: Omit<EngineOptions, 'route'>; seed: number; maxGameTime: number; paced: boolean; steps: boolean };
const send = (m: unknown) => new Promise<void>((done) => { process.send!(m, undefined, {}, () => done()); });

let next: (() => void) | null = null;
const nextSignal = () => new Promise<void>((done) => { next = done; });

process.on('message', async (m: Start | { type: 'next' }) => {
  if (m.type === 'next') { const n = next; next = null; n?.(); return; }
  try {
    const o = m.options;
    const knowledge = loadValuationKnowledge(o.game.build, o.game.knowledgeDir);
    const target = o.target !== undefined ? parseTarget(o.target, o.pokemon, knowledge) : null;
    const plan = target ? planWith(planOverrides(target)) : PLAN;
    const setup = accountOptions(o.pokemon, {}, plan);
    const env = createEnvironment({
      gameDir: o.game.dir, knowledgeDir: o.game.knowledgeDir, species: o.pokemon, map: o.map, tier: o.tier, ranked: true, maxGameTime: m.maxGameTime,
      ...setup, ...(o.account !== 'preset' ? { account: o.account } : {}),
      ...(target ? { builds: plan.builds, ...(o.account !== 'preset' ? { archiveBuild: Object.keys(target.items) } : {}) } : {}),
    });
    // The engine plans its routes on the route map in the observations, as an app's engine does.
    const engine = createEngine(o);
    let feed = routeMapFeed(() => env.routeMap());
    const policy = {
      name: 'api-engine',
      reset(seed: number) { engine.reset(seed); feed = routeMapFeed(() => env.routeMap()); },
      act(seen: Observation): Action {
        const obs = feed(seen);
        const d = engine.decide(obs);
        if (m.steps || m.paced) void send({ type: 'step', event: { observation: obs, action: d.action, reason: d.reason, intent: d.intent } });
        if (obs.phase === 'choice' && obs.decision) void send({ type: 'decision', event: { serial: obs.decision.serial, kind: obs.decision.kind, options: obs.decision.options.map((x) => ({ id: x.id, label: x.label })), chosen: d.action, reason: d.reason, gameTime: obs.snapshot.t } });
        return d.action;
      },
    };
    // Paced (runner.step()): each action waits for the app to ask for the next one.
    // runEpisode calls reset and step only; both go to the environment itself (its methods keep their `this`).
    const paced = (m.paced ? { reset: (r: Parameters<typeof env.reset>[0]) => env.reset(r), step: async (a: Action) => { await nextSignal(); return env.step(a); } } : env) as GameEnvironment;
    const ep = await runEpisode(paced, policy, { seed: m.seed });
    const md = env.getMetadata();
    const boostsUsed = o.account === 'preset' ? (setup.boosts ?? []) : ((md.profile.summary as { boostsUsed?: string[] }).boostsUsed ?? []);
    const measured = measuredFor({
      pokemon: o.pokemon, map: o.map, tier: o.tier, gameBuild: o.game.build, account: o.account === 'preset' ? 'preset' : 'given',
      setup: { archive: setup.archive, buildPlan: setup.buildPlan, boosts: boostsUsed }, target: !!target, route: 'planner',
    });
    await env.close();
    await send({ type: 'result', result: {
      seed: m.seed, rankedKos: ep.kills + (ep.overtime.cashed ? ep.overtime.bonus : 0), kos: ep.kills, overtimeBonus: ep.overtime.bonus, overtimeCashed: ep.overtime.cashed,
      level: ep.level, gameTime: ep.gameTime, endCause: ep.endCause, victory: ep.victory, steps: ep.steps, finalBuild: ep.finalBuild, counters: ep.counters,
      meta: { ...engine.meta, measured },
    } });
  } catch (e) {
    const err = e instanceof ApiError ? { code: e.code, message: e.message, field: e.field } : { code: 'UNKNOWN_SITUATION', message: (e as Error)?.message ?? String(e), field: e instanceof UnknownSituationError ? 'situation' : undefined };
    await send({ type: 'error', ...err });
  }
  process.exit(0);
});
