import { factLabel, when, type FactSnapshot } from "./api";

/** Facts exactly as recorded from source systems. Missing ones are listed, never filled in. */
export function FactsTable({ snapshot, title, pending }: { snapshot: FactSnapshot; title: string; pending: boolean }) {
  const facts = Object.entries(snapshot.facts);
  return <section className="space-y-2" aria-label={title}>
    <h2 className="text-lg font-semibold">{title}</h2>
    <p className="text-xs text-textSecondary">Taken {when(snapshot.takenAt)} from HR source records. You cannot edit these here.</p>
    {snapshot.missing.length > 0 && <div role="alert" className="rounded-lg border border-red-400 p-3 text-sm space-y-1">
      <p className="font-semibold">Missing employment facts</p>
      <ul className="list-disc pl-5">{snapshot.missing.map((m) => <li key={m}>{factLabel(m)} — not on record</li>)}</ul>
      <p>{pending ? "The letter cannot be approved until these exist in the source records. " : ""}Nothing is ever filled in for missing facts.</p>
    </div>}
    {facts.length > 0 && <table className="w-full text-sm">
      <thead><tr className="text-left text-textSecondary"><th className="py-1 pr-4 font-medium">Fact</th><th className="py-1 pr-4 font-medium">Value</th><th className="py-1 font-medium">Source (as of)</th></tr></thead>
      <tbody>{facts.map(([name, f]) => <tr key={name} className="border-t border-borderPrimary">
        <td className="py-1 pr-4">{factLabel(name)}</td>
        <td className="py-1 pr-4 font-medium">{f.value}</td>
        <td className="py-1 text-textSecondary">{f.source} ({when(f.asOf)})</td>
      </tr>)}</tbody>
    </table>}
  </section>;
}
