type PrintEntry = {
  index: number;
  number: number;
  word: string;
  length: number;
  row: number;
  col: number;
  direction: "H" | "V";
};

/**
 * Print-only layout: page 1 = filled grid with numbers, page 2+ = clue lists
 * with the answer in a right-hand column (NYT submission style).
 */
export function PrintableCrossword({
  grid,
  entries,
  clues,
  title,
}: {
  grid: string[][];
  entries: PrintEntry[];
  clues: Record<number, string>;
  title: string;
}) {
  const numbersByCell = new Map<string, number>();
  for (const entry of entries) {
    const key = `${entry.row}-${entry.col}`;
    if (!numbersByCell.has(key)) numbersByCell.set(key, entry.number);
  }

  const across = entries.filter((e) => e.direction === "H").sort((a, b) => a.number - b.number);
  const down = entries.filter((e) => e.direction === "V").sort((a, b) => a.number - b.number);

  return (
    <div className="print-only" aria-hidden="true">
      <header className="print-header">
        <p className="print-title">CRySOL · Crucigrama críptico</p>
        <p className="print-sub">{title}</p>
      </header>

      <div className="print-grid-wrap">
        <table className="print-grid">
          <tbody>
            {grid.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => {
                  const isBlock = cell === "#";
                  const number = numbersByCell.get(`${r}-${c}`);
                  return (
                    <td key={c} className={isBlock ? "print-cell print-block" : "print-cell"}>
                      {!isBlock && number ? <span className="print-num">{number}</span> : null}
                      <span className="print-letter">{isBlock ? "" : cell.trim()}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="print-clues-page">
        <PrintClueList heading="HORIZONTALES" entries={across} clues={clues} />
        <PrintClueList heading="VERTICALES" entries={down} clues={clues} />
      </div>
    </div>
  );
}

function PrintClueList({
  heading,
  entries,
  clues,
}: {
  heading: string;
  entries: PrintEntry[];
  clues: Record<number, string>;
}) {
  return (
    <section className="print-cluelist">
      <h2 className="print-cluehead">{heading}</h2>
      <table className="print-cluetable">
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.index}>
              <td className="print-clue-text">
                {entry.number} {clues[entry.index]?.trim() || "—"}
              </td>
              <td className="print-clue-answer">{entry.word}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
