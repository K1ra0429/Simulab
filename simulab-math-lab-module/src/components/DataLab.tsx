import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { Activity, Database, Download, FileText, Upload, XCircle } from "lucide-react";

type Dataset = { name: string; headers: string[]; rows: string[][] };
type Delimiter = "," | ";" | "\t";

const SAMPLE_DATASET: Dataset = {
  name: "motion-measurements.csv",
  headers: ["trial", "time_s", "displacement_m"],
  rows: [
    ["1", "0", "0"],
    ["2", "1", "1.2"],
    ["3", "2", "2.8"],
    ["4", "3", "5.1"],
    ["5", "4", "7.9"],
    ["6", "5", "11.2"],
    ["7", "6", "15.0"],
    ["8", "7", "19.4"],
  ],
};

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 20_000;
const PREVIEW_ROWS = 200;

function chooseDelimiter(firstLine: string): Delimiter {
  const counts: Array<{ delimiter: Delimiter; count: number }> = [
    { delimiter: ",", count: 0 },
    { delimiter: ";", count: 0 },
    { delimiter: "\t", count: 0 },
  ];
  let quoted = false;
  for (let index = 0; index < firstLine.length; index++) {
    const character = firstLine[index];
    if (character === '"' && firstLine[index + 1] === '"' && quoted) {
      index++;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (!quoted) {
      const match = counts.find((item) => item.delimiter === character);
      if (match) match.count++;
    }
  }
  return counts.sort((left, right) => right.count - left.count)[0].delimiter;
}

function parseDelimitedText(source: string): { headers: string[]; rows: string[][] } {
  const text = source.replace(/^\uFEFF/, "");
  if (!text.trim()) throw new Error("The selected file is empty.");
  const firstLine = text.split(/\r?\n/, 1)[0];
  const delimiter = chooseDelimiter(firstLine);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === '"' && cell.length === 0) {
      quoted = true;
    } else if (character === delimiter) {
      row.push(cell);
      cell = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index++;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
      if (rows.length > MAX_ROWS + 1) throw new Error(`The file exceeds the ${MAX_ROWS.toLocaleString()} row limit.`);
    } else {
      cell += character;
    }
  }

  if (quoted) throw new Error("A quoted CSV cell was not closed.");
  if (cell.length || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim())) rows.push(row);
  }
  if (!rows.length) throw new Error("No header row was found in the selected file.");

  const width = Math.max(...rows.map((item) => item.length));
  const headers = Array.from({ length: width }, (_, index) => rows[0][index]?.trim() || `Column ${index + 1}`);
  const data = rows.slice(1).map((item) => Array.from({ length: width }, (_, index) => item[index] ?? ""));
  return { headers, rows: data };
}

function escapeCsvCell(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export default function DataLab() {
  const [dataset, setDataset] = useState<Dataset>(SAMPLE_DATASET);
  const [selectedColumn, setSelectedColumn] = useState(2);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const numericColumns = useMemo(() => dataset.headers.map((name, index) => {
    const values = dataset.rows
      .map((row) => row[index]?.trim() ?? "")
      .filter(Boolean)
      .map(Number)
      .filter(Number.isFinite);
    return { name, index, values };
  }).filter((column) => column.values.length > 0), [dataset]);
  const activeColumn = numericColumns.find((column) => column.index === selectedColumn) ?? numericColumns[0];
  const summary = useMemo(() => {
    if (!activeColumn?.values.length) return null;
    const sorted = [...activeColumn.values].sort((left, right) => left - right);
    const mean = sorted.reduce((total, value) => total + value, 0) / sorted.length;
    const middle = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    const variance = sorted.reduce((total, value) => total + (value - mean) ** 2, 0) / sorted.length;
    return {
      values: activeColumn.values,
      count: sorted.length,
      mean,
      median,
      minimum: sorted[0],
      maximum: sorted[sorted.length - 1],
      deviation: Math.sqrt(variance),
    };
  }, [activeColumn]);

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error("Choose a CSV or TSV file smaller than 5 MB.");
      const parsed = parseDelimitedText(await file.text());
      setDataset({ name: file.name, ...parsed });
      setSelectedColumn(0);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      event.target.value = "";
    }
  };

  const exportCsv = () => {
    const content = [dataset.headers, ...dataset.rows].map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = dataset.name.toLowerCase().endsWith(".csv") ? dataset.name : "simulab-data.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const chartValues = summary?.values.slice(0, 80) ?? [];
  const chartMin = Math.min(0, ...(summary?.values ?? []));
  const chartMax = Math.max(0, ...(summary?.values ?? []));
  const chartRange = chartMax - chartMin || 1;
  const chartPoints = chartValues.map((value, index) => {
    const x = chartValues.length < 2 ? 320 : 24 + index * 592 / (chartValues.length - 1);
    const y = 142 - (value - chartMin) / chartRange * 112;
    return `${x},${y}`;
  }).join(" ");

  return <div className="page-wrap data-lab-page">
    <header className="data-lab-hero panel">
      <div><span className="eyebrow-label">SIMULAB / DATA WORKSPACE</span><h1>SIMULAB <span>Data</span></h1><p>Import a local CSV or TSV file, inspect measurements, and calculate descriptive statistics.</p></div>
      <div className="data-lab-actions">
        <input ref={fileInputRef} className="data-file-input" type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" aria-label="Import CSV or TSV file" onChange={importFile} />
        <button className="button button-primary" onClick={() => fileInputRef.current?.click()}><Upload size={14} />Import data</button>
        <button className="button button-quiet" onClick={exportCsv} disabled={!dataset.headers.length}><Download size={14} />Export CSV</button>
      </div>
    </header>

    <section className="panel data-planet-panel">
      <div className="panel-heading"><div><span className="eyebrow-label">DATA / INTERACTIVE VISUALIZATION</span><h2>Planet Earth</h2><p>Drag to rotate the planet; adjust rotation speed, glow, depth, and color. Click the surface to create a light wave.</p></div></div>
      <iframe className="data-planet-frame" src="/earth-planet.html" title="Interactive red Earth planet visualization" sandbox="allow-scripts" />
    </section>

    {error && <div className="error-banner data-error" role="alert"><XCircle size={16} /><span>{error}</span></div>}

    <section className="data-stat-grid" aria-label="Dataset summary">
      <article className="panel data-stat-card"><span><Database size={14} />DATASET</span><strong title={dataset.name}>{dataset.name}</strong><small>Loaded in this browser only</small></article>
      <article className="panel data-stat-card"><span><FileText size={14} />ROWS</span><strong>{dataset.rows.length.toLocaleString()}</strong><small>{dataset.headers.length} columns · {dataset.rows.length > PREVIEW_ROWS ? `first ${PREVIEW_ROWS} shown` : "all rows shown"}</small></article>
      <article className="panel data-stat-card"><span><Activity size={14} />NUMERIC COLUMNS</span><strong>{numericColumns.length}</strong><small>Available for analysis</small></article>
    </section>

    <section className="data-analysis-grid">
      <article className="panel data-chart-panel">
        <div className="panel-heading"><div><span className="eyebrow-label">DESCRIPTIVE ANALYSIS</span><h2>Numeric distribution</h2></div>
          {numericColumns.length > 0 && <label className="data-column-select"><span>Column</span><select value={activeColumn?.index ?? ""} onChange={(event) => setSelectedColumn(Number(event.target.value))} aria-label="Column to analyze">{numericColumns.map((column) => <option value={column.index} key={column.index}>{column.name}</option>)}</select></label>}
        </div>
        {summary ? <div className="data-chart-wrap"><svg viewBox="0 0 640 170" role="img" aria-label={`Line plot of ${activeColumn?.name}`}>
          {[30, 86, 142].map((y) => <line key={y} x1="24" x2="616" y1={y} y2={y} className="data-chart-gridline" />)}
          {chartValues.length > 1 && <polyline points={chartPoints} className="data-chart-line" />}
          {chartValues.map((value, index) => {
            const x = chartValues.length < 2 ? 320 : 24 + index * 592 / (chartValues.length - 1);
            const y = 142 - (value - chartMin) / chartRange * 112;
            return <circle key={`${index}-${value}`} cx={x} cy={y} r="3" className="data-chart-point"><title>{`${activeColumn?.name}: ${value}`}</title></circle>;
          })}
          <text x="24" y="164" className="data-chart-label">1</text><text x="616" y="164" textAnchor="end" className="data-chart-label">{chartValues.length} observations</text>
        </svg><p>First {chartValues.length} numeric values · {activeColumn?.name}</p></div> : <div className="data-empty-chart"><Activity size={19} /><span>No numeric values found in this dataset.</span></div>}
      </article>
      <article className="panel data-summary-panel">
        <div className="panel-heading"><div><span className="eyebrow-label">COLUMN SUMMARY</span><h2>{activeColumn?.name ?? "No numeric column"}</h2></div></div>
        {summary ? <div className="data-summary-grid">{[
          ["Count", summary.count],
          ["Mean", summary.mean],
          ["Median", summary.median],
          ["Minimum", summary.minimum],
          ["Maximum", summary.maximum],
          ["Std. deviation", summary.deviation],
        ].map(([label, value]) => <div key={label}><span>{label}</span><b>{typeof value === "number" ? value.toLocaleString(undefined, { maximumFractionDigits: 5 }) : value}</b></div>)}</div> : <p className="data-empty-summary">Import a dataset containing numeric columns to calculate statistics.</p>}
      </article>
    </section>

    <section className="panel data-table-panel">
      <div className="panel-heading"><div><span className="eyebrow-label">DATA PREVIEW</span><h2>{dataset.name}</h2></div><span className="data-preview-count">{Math.min(dataset.rows.length, PREVIEW_ROWS).toLocaleString()} / {dataset.rows.length.toLocaleString()} rows</span></div>
      <div className="data-table-scroll"><table><thead><tr><th>#</th>{dataset.headers.map((header, index) => <th key={`${header}-${index}`}>{header}</th>)}</tr></thead><tbody>
        {dataset.rows.slice(0, PREVIEW_ROWS).map((row, rowIndex) => <tr key={rowIndex}><td>{rowIndex + 1}</td>{dataset.headers.map((header, columnIndex) => <td key={`${header}-${columnIndex}`}>{row[columnIndex]}</td>)}</tr>)}
      </tbody></table></div>
      {!dataset.rows.length && <p className="data-empty-table">The file contains headers but no data rows.</p>}
      {dataset.rows.length > PREVIEW_ROWS && <p className="data-preview-note">Preview is limited to {PREVIEW_ROWS} rows; analysis and export include the complete dataset.</p>}
      <p className="data-privacy-note">Files are read and analyzed in your browser. SIMULAB does not upload this dataset.</p>
    </section>
  </div>;
}
