/** A plain two-column table of names and values, for the advertiser pages. */
export function FactTable({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <dl className="divide-y divide-foreground/15 border-y border-foreground/15">
      {rows.map((row) => (
        <div key={row.label} className="grid gap-x-8 gap-y-0.5 py-3 sm:grid-cols-[13rem_1fr]">
          <dt className="font-semibold">{row.label}</dt>
          <dd className="leading-relaxed text-foreground/80">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
