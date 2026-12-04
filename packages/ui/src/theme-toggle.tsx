"use client";

import { useSyncExternalStore } from "react";
import { readThemeChoice, themeCookie, type ThemeChoice } from "./theme";

const CHANGED = "toppa-theme-change";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

function choose(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "device") delete root.dataset.theme;
  else root.dataset.theme = choice;
  document.cookie = themeCookie(choice, window.location.hostname);
  window.dispatchEvent(new Event(CHANGED));
}

const OPTIONS: { value: ThemeChoice; label: string; icon: string }[] = [
  {
    value: "light",
    label: "Light mode",
    icon: "M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z",
  },
  { value: "dark", label: "Dark mode", icon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" },
  { value: "device", label: "Match my device", icon: "M4 5h16v11H4zM9 20h6m-3-4v4" },
];

/** Light / dark / match-device switch. The choice follows the person across Toppa apps. */
export function ThemeToggle() {
  const current = useSyncExternalStore(
    subscribe,
    () => readThemeChoice(document.documentElement),
    () => "device" as ThemeChoice,
  );
  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      style={{
        display: "inline-flex",
        gap: 2,
        padding: 2,
        border: "1px solid var(--border)",
        borderRadius: 999,
        background: "var(--surface)",
      }}
    >
      {OPTIONS.map((option) => {
        const selected = current === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={option.label}
            title={option.label}
            onClick={() => choose(option.value)}
            style={{
              display: "grid",
              placeItems: "center",
              width: 30,
              height: 30,
              border: 0,
              borderRadius: 999,
              cursor: "pointer",
              background: selected ? "var(--surface-2)" : "transparent",
              color: selected ? "var(--text)" : "var(--muted)",
            }}
          >
            <svg viewBox="0 0 24 24" width={16} height={16} aria-hidden="true">
              <path
                d={option.icon}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        );
      })}
    </div>
  );
}
