/** The player API: see docs/api/README.md. */
export { ApiError, API_ERROR_CODES } from './errors.ts';
export type { ApiErrorCode } from './errors.ts';
export { API_VERSION } from './version.ts';
export { prepare } from './prepare.ts';
export type { GameHandle } from './prepare.ts';
export { PROFILE_FIELDS_READ, validateProfile } from './profile.ts';
