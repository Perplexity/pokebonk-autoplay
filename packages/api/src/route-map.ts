import type { Observation } from '../../../src/environment/types.ts';
import type { RouteMap } from '../../../src/observations/route.ts';

/**
 * How the runner puts the route map into its observations, the way docs/api/observation.md#the-route-map asks an app
 * to: the whole map on the first observation of a run and whenever it changes to one not sent before in the run;
 * `{ id }` alone when it changes back to one already sent; nothing while it stays the same. One feed per run.
 */
export function routeMapFeed(read: () => RouteMap | null): (obs: Observation) => Observation {
  const sent = new Set<string>();
  let current: string | null = null;
  return (obs) => {
    const map = read();
    if (!map || map.id === current) return obs;
    current = map.id;
    if (sent.has(map.id)) return { ...obs, map: { id: map.id } };
    sent.add(map.id);
    return { ...obs, map };
  };
}
