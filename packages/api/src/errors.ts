/**
 * Every error the API raises is an `ApiError` with a stable `code` from this list (docs/api/errors.md says when each
 * is raised and what to do). An app branches on `code`, never on the message.
 */
export const API_ERROR_CODES = [
  'GAME_NOT_FOUND', 'GAME_BUILD_UNKNOWN', 'PROFILE_INVALID', 'TARGET_INVALID', 'TARGET_MOVE_NOT_IN_KIT',
  'BUILD_CODE_INVALID', 'OBSERVATION_OUT_OF_ORDER', 'RUN_OVER', 'UNKNOWN_SITUATION', 'OPTION_INVALID', 'RUN_CRASHED', 'MAP_INVALID',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  /** The input field at fault (e.g. `league` of a profile), when there is one. */
  readonly field?: string;
  /** The value at fault, when there is one. */
  readonly value?: unknown;

  constructor(code: ApiErrorCode, message: string, at: { field?: string; value?: unknown } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    if (at.field !== undefined) this.field = at.field;
    if (at.value !== undefined) this.value = at.value;
  }
}
