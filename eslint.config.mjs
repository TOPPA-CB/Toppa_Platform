import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

const config = [
  { ignores: ["**/node_modules/**", "**/.next/**", "**/next-env.d.ts", "coverage/**"] },
  ...nextVitals,
  ...nextTs,
  {
    settings: { next: { rootDir: ["apps/watch/", "apps/hub/", "apps/staff/", "apps/site/"] } },
    rules: {
      // Rule 7: files over 500 lines fail. scripts/check-file-size.mjs warns from 350.
      "max-lines": ["error", { max: 500, skipBlankLines: true, skipComments: true }],
      // Servers run in UTC: a Saturday-morning Sydney game is still Friday there. Use ISO
      // local date strings ("YYYY-MM-DD") or a helper that takes the venue's IANA time zone instead.
      "no-restricted-properties": [
        "error",
        ...["getDate", "getDay", "getMonth", "getFullYear", "getHours"].map((property) => ({
          property,
          message:
            "Local-time Date getters shift dates on UTC servers. Use ISO date strings or a helper that takes the venue's time zone.",
        })),
      ],
      // Rule 2/3: server-only secrets must never be read in client code.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "MemberExpression[object.object.name='process'][object.property.name='env'][property.name=/^(SUPABASE_SERVICE_ROLE_KEY|BUNNY_.*KEY|STRIPE_SECRET_KEY|STRIPE_WEBHOOK_SECRET|PLAYBACK_SESSION_SECRET(_PREVIOUS)?)$/]",
          message:
            "Server secrets may only be read inside packages/*/src/server or app route handlers marked server-only.",
        },
      ],
    },
  },
  {
    // Generated files and tests may be long; tests may use Date freely.
    files: ["**/*.generated.ts", "**/database.types.ts", "**/*.test.ts"],
    rules: { "max-lines": "off", "no-restricted-properties": "off" },
  },
  {
    files: ["packages/*/src/server/**", "packages/integrations/**", "apps/*/app/api/**"],
    rules: { "no-restricted-syntax": "off" },
  },
  {
    // ADR 0004: the public site is static pages and links only. It may use the design system
    // and nothing that touches data, sign-in, video or payments.
    files: ["apps/site/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@toppa/*", "!@toppa/ui", "!@toppa/ui/*"],
              message: "apps/site may only import @toppa/ui (ADR 0004).",
            },
            {
              group: ["@supabase/*", "stripe", "@stripe/*"],
              message: "apps/site never touches the database or payments (ADR 0004).",
            },
          ],
        },
      ],
    },
  },
  prettier,
];

export default config;
