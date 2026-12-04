/**
 * Shared keys from the data spine (docs/PLATFORM_PLAN.md). Branded so a fixture ID can't be
 * passed where a player ID is expected. Generated Supabase row types will live beside these.
 */
type Brand<T, B extends string> = T & { readonly __brand: B };

export type FixtureId = Brand<string, "FixtureId">;
export type ClubId = Brand<string, "ClubId">;
export type TeamId = Brand<string, "TeamId">;
export type PlayerId = Brand<string, "PlayerId">;
export type AssetId = Brand<string, "AssetId">;
/** Monday item ID for a job (one per camera). Monday is the master. */
export type JobId = Brand<string, "JobId">;
/** Ground code from the ops engine's Grounds Directory. Monday is the master. */
export type GroundCode = Brand<string, "GroundCode">;
