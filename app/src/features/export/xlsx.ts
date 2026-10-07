/**
 * Escritor mínimo de .xlsx (Office Open XML) con `fflate` (JS puro, ~8 KB minificado en el bundle): sin módulos
 * nativos, funciona en Expo Go. Se eligió frente a SheetJS (≈ 1 MB) y exceljs (≈ 1,5 MB) por peso y porque
 * solo necesitamos ESCRIBIR dos hojas sencillas. Un .xlsx es un zip de XML.
 */
import { strToU8, zipSync } from 'fflate';

import { MOVEMENT_HEADERS, type ExportSummary, type MovementRow } from './rows';

const escapeXml = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // Caracteres de control no permitidos en XML 1.0.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

const colName = (i: number): string => String.fromCharCode(65 + i); // A..G

type Cell = string | number;
/** Estilos (índices de cellXfs): 0 normal · 1 encabezado en negrita · 2 número con miles · 3 negrita + miles. */
const S = { normal: 0, header: 1, amount: 2, boldAmount: 3, bold: 1 } as const;

function cellXml(ref: string, value: Cell, style: number): string {
  if (typeof value === 'number') return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function sheetXml(
  rows: { cells: Cell[]; styles: number[] }[],
  widths: number[],
  freezeHeader: boolean,
): string {
  const cols = widths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('');
  const data = rows
    .map(
      (row, r) =>
        `<row r="${r + 1}">${row.cells
          .map((v, c) => cellXml(`${colName(c)}${r + 1}`, v, row.styles[c] ?? S.normal))
          .join('')}</row>`,
    )
    .join('');
  const view = freezeHeader
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${view}<cols>${cols}</cols><sheetData>${data}</sheetData></worksheet>`;
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** Libro con "Movimientos" (encabezado congelado y en negrita) y "Resumen". Devuelve los bytes del .xlsx. */
export function buildXlsx(rows: readonly MovementRow[], summary: ExportSummary): Uint8Array {
  const movements = sheetXml(
    [
      { cells: [...MOVEMENT_HEADERS], styles: MOVEMENT_HEADERS.map(() => S.header) },
      ...rows.map((r) => ({
        cells: [...r] as Cell[],
        styles: [0, 0, 0, 0, 0, S.amount, 0],
      })),
    ],
    [18, 10, 32, 20, 20, 16, 9],
    true,
  );
  const resumen = sheetXml(
    [
      { cells: ['Periodo', summary.label], styles: [S.bold, 0] },
      { cells: ['Movimientos', summary.count], styles: [S.bold, 0] },
      { cells: ['Total de ingresos', summary.income], styles: [S.bold, S.amount] },
      { cells: ['Total de gastos', summary.expense], styles: [S.bold, S.amount] },
      { cells: ['Balance', summary.balance], styles: [S.bold, S.boldAmount] },
    ],
    [24, 36],
    false,
  );
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    ),
    'xl/workbook.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Movimientos" sheetId="1" r:id="rId1"/><sheet name="Resumen" sheetId="2" r:id="rId2"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    ),
    'xl/styles.xml': strToU8(STYLES_XML),
    'xl/worksheets/sheet1.xml': strToU8(movements),
    'xl/worksheets/sheet2.xml': strToU8(resumen),
  };
  return zipSync(files, { level: 6 });
}
