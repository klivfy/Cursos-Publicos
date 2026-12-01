function cell(value: string | number | null) {
  let text = value === null ? "" : String(value);
  // Spreadsheet applications may interpret leading characters as formulae.
  if (/^[\p{C}\s]*[=+@-]|^[\t\r\n]/u.test(text.normalize("NFKC"))) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function csv(rows: (string | number | null)[][]) {
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
