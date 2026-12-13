import { Verdicts } from "@/components/report/Verdicts";
import { presentReport } from "@/lib/report/measurement";
import type { EvidenceReport } from "@/lib/report/load";
import sample from "@/lib/engine/sample.json";
import Link from "next/link";
import type { ReportFinding } from "@/lib/report/load";

export const questions = [
  [
    "Do I need an account?",
    "No. You can run one free audit per IP address each day. Sign in for ten a day.",
  ],
  [
    "What does Krillo check?",
    "Krillo checks how search engines and AI crawlers can reach your pages, what slows them down and which trust signals are missing.",
  ],
  [
    "Can I see the evidence?",
    "Yes. Open a finding to see what Krillo measured, the response it came from and how to fix it.",
  ],
  [
    "What does “not measured” mean?",
    "Krillo couldn’t get enough evidence for that check. It doesn’t count as a pass or a failure.",
  ],
  ["Can Krillo predict AI citations?", "No. Each assistant selects its sources."],
];

export function ExampleReport() {
  return (
    <aside className="example-report">
      <p className="proof-label">Example report: a real audit of nodejs.org</p>
      <Verdicts checks={presentReport(sample as unknown as EvidenceReport, true).checks} samplePreview />
    </aside>
  );
}

export function Sections({ findings }: { findings: ReportFinding[] }) {
  const examples = [
    ["search.duplicate-titles", "Three pages shared a title"],
    ["speed.large-html", "The homepage sent 500 KB of HTML"],
  ];
  // The proof block quotes the saved sample by check id. If the sample no longer
  // carries both findings, show nothing rather than render a headline without
  // the evidence under it.
  const proof = examples.flatMap(([id, title]) => {
    const finding = findings.find((f) => f.checkId === id);
    return finding ? [{ id, title, finding }] : [];
  });
  const showProof = proof.length === examples.length;
  return (
    <>
      {showProof ? (
      <section className="proof">
        <div className="wrap">
          <h2>Two findings from one scan</h2>
          <div className="proof-list">
            {proof.map(({ id, title, finding }, i) => (
              <article key={id}>
                <h3>
                  <span>0{i + 1}</span> {title}
                </h3>
                <code>{finding.check?.evidence[0]?.excerpt}</code>
                <p>{finding.fix[0]}</p>
                <Link href={`/sample#f-${id}`}>View evidence ↗</Link>
              </article>
            ))}
          </div>
        </div>
      </section>
      ) : null}
      <div className="plan-note">
        <div className="wrap">
          <p>Every check, finding and fix is free. Paid plans let you compare scans over time.</p>
          <Link href="/pricing">See pricing →</Link>
        </div>
      </div>
      <section id="faq" className="home-faq">
        <div className="wrap">
          <h2>Frequently asked questions</h2>
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
