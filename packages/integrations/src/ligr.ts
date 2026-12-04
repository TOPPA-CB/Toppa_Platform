import "server-only";

/** LIGR live graphics: push score and clock updates during a live window. */
export interface LigrClient {
  pushScore(matchId: string, home: number, away: number): Promise<void>;
}
