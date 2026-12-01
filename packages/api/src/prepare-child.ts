/**
 * The export `prepare()` runs on a cache miss, in a process of its own (one game per process): boots the app's game
 * copy headless, reads its tables (src/knowledge/export.ts) and writes them. Never run directly by an app.
 *
 *   node prepare-child.js '{"gameDir":"…","outDir":"…","only":[150]}'
 *
 * Prints `@@RESULT@@<the species dataset's header>` or `@@ERROR@@<message>`.
 */
import { createEnvironment } from '../../../src/environment/index.ts';
import { buildKnowledge, writeKnowledge } from '../../../src/knowledge/export.ts';

const write = (s: string) => new Promise<void>((done) => { process.stdout.write(s + '\n', () => done()); });
try {
  const cfg = JSON.parse(process.argv[2]) as { gameDir: string; outDir: string; only?: number[] };
  const env = createEnvironment({ gameDir: cfg.gameDir });
  const k = await buildKnowledge(env, { only: cfg.only });
  const blocked = env.getMetadata().offline.blocked;
  await env.close();
  if (blocked.length) throw new Error(`network attempts were blocked during the export: ${blocked.join(', ')}`);
  writeKnowledge(cfg.outDir, k);
  await write('@@RESULT@@' + JSON.stringify(k.species.header));
} catch (e) {
  await write('@@ERROR@@' + JSON.stringify((e as Error)?.message ?? String(e)));
}
process.exit(0);
