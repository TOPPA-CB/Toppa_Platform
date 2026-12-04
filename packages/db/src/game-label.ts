/**
 * Game label: YYMMDD_Sport_Comp_Round_HOMEvAWAY_Grade (docs/PLATFORM_PLAN.md, "Naming").
 *
 * Generated from a fixture, never typed. Grade = the client team's grade. The other side's
 * grade is added to its own code with a hyphen only when it differs, e.g. SPC-4XVvSPX_3XV
 * when SPX (3XV) is the client. When both teams or neither are clients, the home team's
 * grade is used.
 *
 * Labels are for people: screens, download filenames and Monday. They are NOT storage keys.
 * Files in Bunny Storage live at immutable UUID paths, `/{fixture_id}/{asset_id}.mp4`
 * (raw camera parts under `raw/{fixture_id}/`), so relabelling a game never moves a file.
 */

export type FinalCode = "QF" | "SF" | "PF" | "GF" | "F1";

export interface Side {
  /** School/club code from the shared code list, e.g. "SPX". */
  code: string;
  /** Grade code, e.g. "1XV", "13A". */
  grade: string;
}

export interface GameLabelInput {
  /**
   * The game's local calendar date in Australia, as "YYYY-MM-DD". A string, not a Date:
   * servers run in UTC, where a Saturday-morning Sydney game is still Friday.
   */
  date: string;
  /** Sport code from the code list, e.g. "Ru". */
  sport: string;
  /** Competition code, e.g. "ISA". */
  comp: string;
  round: { kind: "round" | "trial"; number: number } | { kind: "final"; code: FinalCode };
  home: Side;
  away: Side;
  /** Which team booked Toppa for this game. "both" and "none" use the home team's grade. */
  client?: "home" | "away" | "both" | "none";
  /** Tie-breaker when two games would share a label: duplicate (D) or second game (G). */
  repeat?: { kind: "D" | "G"; number: number };
}

const CODE = /^[A-Za-z0-9]+$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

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

/** "2026-05-09" → "260509". Pure string work: no Date, so no time-zone shifts. */
export function dateCode(isoDate: string): string {
  const m = ISO_DATE.exec(isoDate);
  const [, y, mo, d] = m ?? [];
  const month = Number(mo);
  const day = Number(d);
  if (!y || month < 1 || month > 12 || day < 1 || day > 31) {
    throw new Error(`game label: date "${isoDate}" must be a calendar date like 2026-05-09`);
  }
  return `${y.slice(2)}${mo}${d}`;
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

/**
 * Display label and download filename for one file of a game: {gameLabel}[_Role][_Part].
 * Never used as a storage key (see the note at the top of this file).
 */
export function assetLabel(game: string, role?: AssetRole, part?: string): string {
  if (part !== undefined) assertCode(part, "part");
  return [game, role, part].filter(Boolean).join("_");
}
