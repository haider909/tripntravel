export default function Loading() {
  return (
    <section className="sec page-loading">
      <div className="wrap" role="status">
        <span className="spinner" aria-hidden="true" />
        Loading…
      </div>
    </section>
  );
}
