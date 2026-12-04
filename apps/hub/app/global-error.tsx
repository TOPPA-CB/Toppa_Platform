"use client";

import { ErrorScreen } from "@toppa/ui";

/** Last line of defence: replaces the whole page if even the root layout fails. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en-AU">
      <body style={{ margin: 0 }}>
        <title>Toppa Analysis Hub</title>
        <ErrorScreen product="Toppa Analysis Hub" error={error} retry={retry} />
      </body>
    </html>
  );
}
