import type { MimirResponse } from "./mimir-service";

export interface MimirTable {
  columns: string[];
  labels: string[];
  rows: Record<string, unknown>[];
}

export type MimirBlock =
  | { type: "paragraph" | "heading" | "code"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "table"; table: MimirTable };

/** Payload is authoritative even when a cached response omits the component hint. */
export function responseTable(response?: Partial<MimirResponse>): MimirTable | undefined {
  const rows = response?.payload;
  if (!Array.isArray(rows) || !rows.length) return;
  const columns = response?.colunas?.length ? response.colunas : Array.from(new Set(rows.flatMap(row => Object.keys(row))));
  return { rows, columns, labels: columns.map((column, i) => response?.rotulos?.[i] || column) };
}

function pipeCells(line: string): string[] {
  const cells: string[] = [];
  let cell = "", escaped = false, code = false;
  for (const char of line.trim()) {
    if (escaped) { cell += ["|", "\\", "`"].includes(char) ? char : `\\${char}`; escaped = false; }
    else if (char === "\\") escaped = true;
    else if (char === "`") { code = !code; cell += char; }
    else if (char === "|" && !code) { cells.push(cell.trim()); cell = ""; }
    else cell += char;
  }
  if (escaped) cell += "\\";
  cells.push(cell.trim());
  if (cells[0] === "") cells.shift();
  if (cells[cells.length - 1] === "") cells.pop();
  return cells;
}

const compactLabels: Record<string, string> = {
  Ar: "Área", Mun: "Município", Br: "Bairro", BrOf: "Bairro oficial", Sit: "Situação", Tipo: "Tipo",
  Pop: "População", Analf: "Analfabetismo (15+)", Agua: "Água da rede geral", Esg: "Esgoto da rede geral",
  Lixo: "Coleta de lixo", Esc: "Escolas", Mat: "Matrículas", Aln: "Alunos", IBGE: "Código IBGE", INEP: "Código INEP",
  IDEB_i: "IDEB anos iniciais", IDEB_f: "IDEB anos finais", IDEB_m: "IDEB ensino médio", "Net%": "Escolas com internet",
  "Bib%": "Escolas com biblioteca", Fonte: "Fonte", Dep: "Dependência administrativa", Loc: "Localização",
};

function compactRow(line: string): Record<string, unknown> | undefined {
  const match = line.match(/^\[\d+\]\s+(.+)$/);
  if (!match) return;
  const cells = pipeCells(match[1]);
  if (cells.length < 3) return;
  const row: Record<string, unknown> = { Registro: cells[0] };
  for (const cell of cells.slice(1)) {
    const field = cell.match(/^([^:]+):\s*(.*)$/);
    // A truncated or unrecognised row stays visible as text; never discard fields.
    if (!field || Object.prototype.hasOwnProperty.call(row, field[1])) return;
    Object.defineProperty(row, field[1], { value: field[2], enumerable: true, configurable: true });
  }
  return row;
}

/** Render existing messages too; do not rewrite stored answers or fabricate data. */
export function parseMimirContent(content: string): MimirBlock[] {
  const rawContext = /^(?:#{1,6}\s+(?:SETORES|ESCOLAS|MUNICIPIOS|MUNICÍPIOS|BAIRROS|RESUMOS)\b|===\s*\S.*?===)/im.test(content);
  // Limit compact-context repairs to known raw documents, leaving code untouched.
  let fenced = false;
  const lines = content.replace(/\r\n?/g, "\n").split("\n").flatMap(line => {
    if (/^\s*```/.test(line)) { fenced = !fenced; return [line]; }
    if (!rawContext || fenced) return [line];
    let formatted = line.replace(/([^\n])\s+(?=\[\d+\]\s)/g, "$1\n");
    if (/\[\d+\]\s+#{2,6}\s/.test(formatted)) {
      formatted = formatted.replace(/\[\d+\]\s+(?=#{2,6}\s)/g, "")
        .replace(/\s+(?=#{2,6}\s)/g, "\n")
        .replace(/([^\n])\s+-\s+(?=[A-Za-z\u00C0-\u00FF][^\n:]{0,65}:)/g, "$1\n- ");
    }
    return formatted.split("\n");
  });
  const blocks: MimirBlock[] = [];
  let section = "";
  for (let i = 0; i < lines.length;) {
    const line = lines[i].trim();
    if (!line) { i++; continue; }
    if (/^```/.test(line)) {
      const code: string[] = []; i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) code.push(lines[i++]);
      if (i < lines.length) i++;
      blocks.push({ type: "code", text: code.join("\n") }); continue;
    }
    const heading = line.match(/^#{1,6}\s+(.+)$/) ?? line.match(/^===\s*(.+?)\s*===$/);
    if (heading) { section = heading[1]; blocks.push({ type: "heading", text: section }); i++; continue; }
    if (rawContext && compactRow(line)) {
      const rows: Record<string, unknown>[] = [];
      while (i < lines.length) {
        const row = compactRow(lines[i].trim()); if (!row) break;
        rows.push(row); i++;
      }
      const columns = Array.from(new Set(rows.flatMap(row => Object.keys(row))));
      const recordLabel = /setor/i.test(section) ? "Código do setor" : /escola/i.test(section) ? "Escola" : /bairro/i.test(section) ? "Bairro" : /munic/i.test(section) ? "Município" : "Registro";
      blocks.push({ type: "table", table: { rows, columns, labels: columns.map(key => key === "Registro" ? recordLabel : compactLabels[key] ?? key) } }); continue;
    }
    const headers = pipeCells(line);
    const separator = i + 1 < lines.length ? pipeCells(lines[i + 1]) : [];
    if (line.includes("|") && headers.length > 1 && separator.length === headers.length && separator.every(cell => /^:?-{3,}:?$/.test(cell))) {
      const columns = headers.map((_, index) => `column_${index}`);
      const rows: Record<string, unknown>[] = []; i += 2;
      while (i < lines.length && lines[i].includes("|")) {
        const cells = pipeCells(lines[i]);
        if (cells.length !== columns.length) break;
        rows.push(Object.fromEntries(columns.map((column, index) => [column, cells[index]]))); i++;
      }
      blocks.push({ type: "table", table: { columns, labels: headers, rows } }); continue;
    }
    const bullet = line.match(/^(?:[-*•]\s+|\d+\.\s+)(.*)$/);
    if (bullet) {
      const ordered = /^\d+\./.test(line);
      const items: string[] = [];
      const expression = ordered ? /^\d+\.\s+(.*)$/ : /^[-*•]\s+(.*)$/;
      while (i < lines.length) { const item = lines[i].trim().match(expression); if (!item) break; items.push(item[1]); i++; }
      blocks.push({ type: "list", ordered, items }); continue;
    }
    const previous = blocks[blocks.length - 1];
    if (previous?.type === "paragraph" && i > 0 && lines[i - 1].trim()) previous.text += `\n${lines[i]}`;
    else blocks.push({ type: "paragraph", text: lines[i] });
    i++;
  }
  return blocks;
}
