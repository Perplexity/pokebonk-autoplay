/** The player API: see docs/api/README.md. */
export { ApiError, API_ERROR_CODES } from './errors.ts';
export type { ApiErrorCode } from './errors.ts';
export { API_VERSION } from './version.ts';
export { prepare } from './prepare.ts';
export type { GameHandle } from './prepare.ts';
export { PROFILE_FIELDS_READ } from './profile.ts';
export type { TargetBuild, TargetInput } from './target.ts';
export { createEngine, measuredFor, MODES } from './engine.ts';
export type { Decision, Engine, EngineOptions, Measured, Meta, Mode, RunSetup, Setup, SetupInput } from './engine.ts';
export type { Action, Observation } from '../../../src/environment/types.ts';
export { routeMapFeed } from './route-map.ts';
export type { RouteMap, RouteProp } from '../../../src/observations/route.ts';
export { createRunner, DEFAULT_MAX_GAME_TIME } from './runner.ts';
export type { DecisionEvent, RunResult, Runner, RunnerOptions, StepEvent } from './runner.ts';
