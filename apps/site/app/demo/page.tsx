export const metadata = { title: "Book a demo · Toppa" };

// Shell. The form arrives in a later task: it posts to this app's own small route,
// which creates a lead in Monday. If that route fails, only the form shows an error.
export default function DemoPage() {
  return (
    <>
      <h1>Book a demo</h1>
      <p>Tell us about your school or club and we&apos;ll be in touch.</p>
    </>
  );
}
