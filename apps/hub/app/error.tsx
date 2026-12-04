"use client";

import { ErrorScreen } from "@toppa/ui";

/** A failed page shows this instead of a blank screen; the rest of the app keeps working. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen product="Toppa Analysis Hub" error={error} retry={retry} />;
}
