import { verdicts, type VerdictCheck } from "@/lib/report/verdicts";
import { CATALOG_BY_ID } from "@/lib/engine/catalog";

type Row = VerdictCheck & { measurement?: string };
export function Verdicts({
  checks,
  samplePreview = false,
  legacy = false,
}: {
  checks: Row[];
  samplePreview?: boolean;
  legacy?: boolean;
}) {
  return (
    <section
      className={samplePreview ? "answers preview" : "answers"}
      aria-label="Four questions about this site"
    >
      <div className="wrap">
        {verdicts(checks).map(({ group, question, state, sentence, checks: rows }) => {
          const line = (
            <>
              <span className="question">{question}</span>
              <span className="answer-text">
                {legacy
                  ? "This older report did not store the checks needed to answer this question."
                  : sentence}
              </span>
            </>
          );
          const badge = (
            <span className={`answer-state ${state}`}>
              {state === "not_measured" ? "Not measured" : state}
            </span>
          );
          if (samplePreview || legacy)
            return (
              <div key={group} className="answer">
                {badge}
                {line}
              </div>
            );
          return (
            <details className="answer" key={group} id={`answer-${group}`}>
              <summary>
                {badge}
                {line}
              </summary>
              <ul>
                {rows.map((c) => (
                  <li key={c.checkId}>
                    <a href={`#check-${c.checkId}`}>{CATALOG_BY_ID.get(c.checkId)?.title ?? c.checkId}</a>
                    <span>
                      {c.status.replaceAll("_", " ")} · {c.measurement}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </div>
    </section>
  );
}
