import {
  SYMBOL_BLUE,
  SYMBOL_RED,
  SYMBOL_VIEWBOX,
  WORDMARK_LETTERS,
  WORDMARK_SYMBOL_BLUE,
  WORDMARK_SYMBOL_RED,
  WORDMARK_VIEWBOX,
} from "./logo.generated";

const BLUE = "#0899F7";
const RED = "#FB2434";

/**
 * The Toppa logo, drawn inline. The letters follow the text colour (white in dark mode, Carbon
 * Black in light mode); the swirl always keeps the brand azure and red.
 */
export function Logo({ height = 28, title = "Toppa" }: { height?: number; title?: string }) {
  return (
    <svg viewBox={WORDMARK_VIEWBOX} height={height} role="img" aria-label={title}>
      <path fill="currentColor" d={WORDMARK_LETTERS} />
      <path fill={BLUE} d={WORDMARK_SYMBOL_BLUE} />
      <path fill={RED} d={WORDMARK_SYMBOL_RED} />
    </svg>
  );
}

/** The swirl on its own, for tight spaces. Decorative unless given a title. */
export function LogoSymbol({ size = 24, title }: { size?: number; title?: string }) {
  return (
    <svg
      viewBox={SYMBOL_VIEWBOX}
      width={size}
      height={size}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path fill={BLUE} d={SYMBOL_BLUE} />
      <path fill={RED} d={SYMBOL_RED} />
    </svg>
  );
}
