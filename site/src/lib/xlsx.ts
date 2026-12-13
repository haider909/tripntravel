// A small Excel (.xlsx) writer: a few XML files in an uncompressed zip. Every value is written as
// plain text or a number, so nothing a customer typed can ever run as a formula.

export interface Sheet {
  name: string;
  rows: Array<Array<string | number>>;
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';

const escape = (text: string) =>
  text
    // Characters XML does not allow.
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const cell = (value: string | number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? `<c><v>${value}</v></c>`
    : // Excel holds at most 32,767 characters in one cell.
      `<c t="inlineStr"><is><t xml:space="preserve">${escape(String(value).slice(0, 32767))}</t></is></c>`;

const sheetXml = (rows: Sheet['rows']) =>
  `${XML}<worksheet xmlns="${MAIN}"><sheetData>${rows.map((r) => `<row>${r.map(cell).join('')}</row>`).join('')}</sheetData></worksheet>`;

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of data) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Little-endian numbers, each given as [value, bytes]. */
const bytes = (...fields: Array<[number, 2 | 4]>) => {
  const out: number[] = [];
  for (const [value, size] of fields) {
    for (let i = 0; i < size; i++) out.push((value >>> (8 * i)) & 0xff);
  }
  return new Uint8Array(out);
};

function zip(files: Array<[string, string]>): Uint8Array[] {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const [path, text] of files) {
    const name = encoder.encode(path);
    const data = encoder.encode(text);
    const crc = crc32(data);
    // Version 20, no flags, stored, date 1 January 1980.
    const common: Array<[number, 2 | 4]> = [[20, 2], [0, 2], [0, 2], [0, 2], [0x21, 2], [crc, 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
    const header = bytes([0x04034b50, 4], ...common);
    parts.push(header, name, data);
    directory.push(bytes([0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), name);
    offset += header.length + name.length + data.length;
  }
  const size = directory.reduce((sum, d) => sum + d.length, 0);
  return [...parts, ...directory, bytes([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2])];
}

export function makeXlsx(sheets: Sheet[]): Blob {
  const each = <T,>(make: (sheet: Sheet, n: number) => T) => sheets.map((s, i) => make(s, i + 1));
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files: Array<[string, string]> = [
    [
      '[Content_Types].xml',
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/>${each((_, n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${type}.worksheet+xml"/>`).join('')}</Types>`,
    ],
    [
      '_rels/.rels',
      `${XML}<Relationships xmlns="${PACKAGE_REL}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      'xl/workbook.xml',
      `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${each((s, n) => `<sheet name="${escape(s.name.slice(0, 31))}" sheetId="${n}" r:id="rId${n}"/>`).join('')}</sheets></workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `${XML}<Relationships xmlns="${PACKAGE_REL}">${each((_, n) => `<Relationship Id="rId${n}" Type="${REL}/worksheet" Target="worksheets/sheet${n}.xml"/>`).join('')}</Relationships>`,
    ],
    ...each((s, n): [string, string] => [`xl/worksheets/sheet${n}.xml`, sheetXml(s.rows)]),
  ];
  return new Blob(zip(files) as BlobPart[], { type: `${type}.sheet` });
}
