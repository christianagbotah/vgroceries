/** Encode untrusted report labels as inert spreadsheet text. */
export function reportCsvCell(value: string): string {
  // Spreadsheet programs may interpret a leading formula marker after
  // whitespace or a control character. Quoting alone does not prevent that.
  const formulaLike = /^[\s\u0000-\u001f]*[=+@-]/u.test(value) || /^[\t\r\n]/u.test(value);
  const text = formulaLike ? "'" + value : value;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function serializeReportCsv(rows: ReadonlyArray<{label:string;value:string}>): string {
  return ["Label,Value", ...rows.map(row => [reportCsvCell(row.label),reportCsvCell(row.value)].join(","))].join("\r\n");
}
