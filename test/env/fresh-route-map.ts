import type { GameEnvironment } from '../../src/environment/types.ts';
import { extractRouteGround, extractRouteProps } from '../../src/observations/extract.ts';
import { routeMapId } from '../../src/observations/route.ts';
import type { RouteMap } from '../../src/observations/route.ts';

/** The route map read afresh from the live run, with nothing kept from an earlier read: what `routeMap()`'s cache must equal. */
export function freshRouteMap(env: GameEnvironment): RouteMap | null {
  const run = (env as unknown as { run: unknown }).run;
  const read = extractRouteGround.call(run);
  if (!read) return null;
  const { raw: _, ...ground } = read;
  const props = extractRouteProps.call(run);
  return { id: routeMapId(ground, props), ...ground, props };
}
