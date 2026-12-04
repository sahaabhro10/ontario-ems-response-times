import type { ReactNode } from "react";

interface Props {
  id: string;
  kicker: string;
  question: string;
  answer: ReactNode;
  caveat?: ReactNode;
  children: ReactNode;
}

/** One research question: the chart, a one-sentence answer, and its caveat. */
export function Section({ id, kicker, question, answer, caveat, children }: Props) {
  return (
    <section id={id} className="section">
      <p className="kicker">{kicker}</p>
      <h2>{question}</h2>
      <p className="answer">{answer}</p>
      <div className="figure">{children}</div>
      {caveat && (
        <p className="caveat">
          <span className="caveat-label">Caveat</span>
          {caveat}
        </p>
      )}
    </section>
  );
}

export function Definition() {
  return (
    <p className="definition">
      <strong>Average response time</strong> runs from when an ambulance is assigned to when it arrives
      on scene, for the highest-priority calls only. It excludes call processing at the dispatch centre.
    </p>
  );
}

export function Legend({ items }: { items: { label: string; color: string; shape?: "dot" | "line" | "band" }[] }) {
  return (
    <ul className="legend">
      {items.map((it) => (
        <li key={it.label}>
          <span className={`swatch swatch-${it.shape ?? "dot"}`} style={{ background: it.color }} />
          {it.label}
        </li>
      ))}
    </ul>
  );
}
