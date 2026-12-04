import Link from "next/link";

// Content to come from the redesigned landing page on the old repo's
// cursor/local-lead-ux-backup branch, trimmed to these sections.
const SECTIONS = [
  { title: "Film", body: "Trained Toppa operators film and score your games." },
  { title: "Toppa Live", body: "Live streams and replays for families and fans." },
  { title: "Toppa Analysis Hub", body: "Coaching review, sharing and stats for your teams." },
] as const;

export default function Home() {
  return (
    <>
      <h1>School and club sport, filmed, streamed and analysed.</h1>
      <p>For schools, clubs and leagues.</p>
      <Link href="/demo">Book a demo</Link>
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "calc(var(--space) * 3)",
          marginTop: "calc(var(--space) * 5)",
        }}
      >
        {SECTIONS.map((s) => (
          <div key={s.title}>
            <h2>{s.title}</h2>
            <p>{s.body}</p>
          </div>
        ))}
      </section>
    </>
  );
}
