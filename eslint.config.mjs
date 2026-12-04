import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

const config = [
  { ignores: ["**/node_modules/**", "**/.next/**", "**/next-env.d.ts", "coverage/**"] },
  ...nextVitals,
  ...nextTs,
  {
    settings: { next: { rootDir: ["apps/watch/", "apps/hub/", "apps/staff/"] } },
    rules: {
      // Rule 7: keep files small. Warn early, the CI fails on warnings.
      "max-lines": ["warn", { max: 400, skipBlankLines: true, skipComments: true }],
      // Rule 2/3: server-only secrets must never be read in client code.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "MemberExpression[object.object.name='process'][object.property.name='env'][property.name=/^(SUPABASE_SERVICE_ROLE_KEY|BUNNY_.*KEY|STRIPE_SECRET_KEY|STRIPE_WEBHOOK_SECRET)$/]",
          message:
            "Server secrets may only be read inside packages/*/src/server or app route handlers marked server-only.",
        },
      ],
    },
  },
  {
    files: ["packages/*/src/server/**", "apps/*/app/api/**"],
    rules: { "no-restricted-syntax": "off" },
  },
  prettier,
];

export default config;
