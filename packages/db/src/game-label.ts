/**
 * Game label: YYMMDD_Sport_Comp_Round_HOMEvAWAY_Grade (docs/PLATFORM_PLAN.md, "Naming").
 *
 * Generated from a fixture, never typed. Asset files append [_Role][_Part] (see assetLabel).
 * Grade = the client team's grade. The other side's grade is added to its own code with a
 * hyphen only when it differs, e.g. SPC-4XVvSPX_3XV when SPX (3XV) is the client.
 * With no client, the home team's grade is used.
 */

export type RoundKind = "round" | "trial" | "final";
export type FinalCode = "QF" | "SF" | "PF" | "GF" | "F1";

export interface Side {
  /** School/club code from the shared code list, e.g. "SPX". */
  code: string;
  /** Grade code, e.g. "1XV", "13A". */
  grade: string;
}

export interface GameLabelInput {
  /** Kick-off date (local date of the game). */
  date: Date;
  /** Sport code from the code list, e.g. "Ru". */
  sport: string;
  /** Competition code, e.g. "ISA". */
  comp: string;
  round: { kind: "round" | "trial"; number: number } | { kind: "final"; code: FinalCode };
  home: Side;
  away: Side;
  /** Which side is Toppa's client, if any. */
  client?: "home" | "away";
  /** Tie-breaker when two games would share a label: duplicate (D) or second game (G). */
  repeat?: { kind: "D" | "G"; number: number };
}

const CODE = /^[A-Za-z0-9]+$/;

function assertCode(value: string, field: string): string {
  if (!CODE.test(value)) {
    throw new Error(`game label: ${field} "${value}" must be letters and numbers only`);
  }
  return value;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function roundCode(round: GameLabelInput["round"]): string {
  if (round.kind === "final") return round.code;
  if (!Number.isInteger(round.number) || round.number < 1 || round.number > 99) {
    throw new Error(`game label: round number ${round.number} must be 1–99`);
  }
  return `${round.kind === "trial" ? "T" : "R"}${pad2(round.number)}`;
}

export function dateCode(date: Date): string {
  return `${pad2(date.getFullYear() % 100)}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
}

export function gameLabel(input: GameLabelInput): string {
  const { home, away } = input;
  const clientSide = input.client === "away" ? away : home;
  const otherSide = clientSide === home ? away : home;
  const grade = assertCode(clientSide.grade, "grade");

  const sideCode = (side: Side): string => {
    const code = assertCode(side.code, "team code");
    if (side === otherSide && side.grade !== grade) {
      return `${code}-${assertCode(side.grade, "grade")}`;
    }
    return code;
  };

  const parts = [
    dateCode(input.date),
    assertCode(input.sport, "sport"),
    assertCode(input.comp, "competition"),
    roundCode(input.round),
    `${sideCode(home)}v${sideCode(away)}`,
    grade,
  ];
  if (input.repeat) parts.push(`${input.repeat.kind}${input.repeat.number}`);
  return parts.join("_");
}

export type AssetRole = "PGM" | "CLEAN" | "CAM" | "ANGLE" | "REF";

/** File label for one asset of a game: {gameLabel}[_Role][_Part]. */
export function assetLabel(game: string, role?: AssetRole, part?: string): string {
  return [game, role, part].filter(Boolean).join("_");
}
