import "server-only";

/**
 * Deputy rosters: which operator is assigned to which fixture. Staff personal data stays in
 * Deputy; Toppa keeps only the user id ↔ fixture assignment.
 */
export interface DeputyClient {
  assignedFixtureIds(userId: string, fromDate: string, toDate: string): Promise<string[]>;
}
