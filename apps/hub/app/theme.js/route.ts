import { THEME_SCRIPT } from "@toppa/ui/theme";

// Serves the before-paint theme script (see RootHtml). Static: built once, cached by the CDN.
export const dynamic = "force-static";

export function GET() {
  return new Response(THEME_SCRIPT, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
