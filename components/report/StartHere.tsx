type Priority = { anchor: string; title: string; fix?: string | null };

export function StartHere({ items }: { items: Priority[] }) {
  if (!items.length) return null;
  return (
    <section className="start-here" aria-labelledby="start-title">
      <div className="wrap">
        <h2 id="start-title">Start here</h2>
        <ol>
          {items.map(({ anchor, title, fix }) => (
            <li key={anchor}>
              <a href={`#${anchor}`}>{title}</a>
              <p>{fix || "Run a new audit to get a current fix."}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
