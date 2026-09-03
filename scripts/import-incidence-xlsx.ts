/**
 * Catalog importer: turns the curated incidence spreadsheet in `catalog/sources/`
 * into `catalog/tree.json` — the source of truth the validate/publish pipeline
 * consumes.
 *
 * Source: `catalog/sources/guia-incidencia-residencia.xlsx`, sheet
 * "Guia de Incidência", one subject (leaf) per row:
 *
 *   ID | Grande Área | Especialidade | Subtema (Pai Imediato) | Assunto Pai |
 *   Assunto | Importância | Nível (1-4)
 *
 * The hierarchy is `Grande Área → Especialidade → Subtema? → Assunto` (depth 3
 * when `Subtema` is empty; depth 4 otherwise). Intermediate nodes are created
 * once per path; assunto tiers come from `Nível (1-4)`.
 *
 * Run with:  `npx tsx scripts/import-incidence-xlsx.ts`
 * See catalog/AUTHORING.md for the full pattern and how to add rows.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import {
  MAX_DEPTH,
  parseCatalogTree,
  validateCatalogNodes,
} from '../src/modules/catalog/catalog.validator';

const SOURCE = path.resolve(
  process.cwd(),
  'catalog/sources/guia-incidencia-residencia.xlsx',
);
const SHEET_NAME = 'Guia de Incidência';
const TREE_PATH = path.resolve(process.cwd(), 'catalog/tree.json');
const CATALOG_VERSION = 1;

/**
 * Star count / `Nível (1-4)` → the priority signals a subject in that tier
 * receives. Keep in sync with catalog/AUTHORING.md.
 */
const TIER_SIGNALS: Record<number, { weight: number; incidence: number }> = {
  4: { weight: 5, incidence: 4 },
  3: { weight: 4, incidence: 3 },
  2: { weight: 3, incidence: 2 },
  1: { weight: 2, incidence: 1 },
};

/** Stable id prefixes per grande área. Unknown grande áreas fall back to slug. */
const AREA_PREFIXES: Record<string, string> = {
  'clinica-medica': 'cm',
  'clinica-cirurgica': 'cc',
  pediatria: 'ped',
  'ginecologia-e-obstetricia': 'go',
};

interface Node {
  id: string;
  parent_id: string | null;
  name: string;
  weight?: number;
  incidence?: number;
}

/* ---------- xlsx reading (no third-party dep) ---------- */

const XML_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
};

function decodeXml(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10)),
    )
    .replace(/&(amp|lt|gt|quot|apos);/g, (m) => XML_ENTITIES[m]);
}

/** Read one entry inside the zip as UTF-8. */
function readZipEntry(zipPath: string, entry: string): string {
  return execFileSync('unzip', ['-p', zipPath, entry], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** Parse `xl/sharedStrings.xml` into an ordered array of plain strings. */
function readSharedStrings(zipPath: string): string[] {
  let xml: string;
  try {
    xml = readZipEntry(zipPath, 'xl/sharedStrings.xml');
  } catch {
    return [];
  }
  const strings: string[] = [];
  for (const si of xml.match(/<si[\s>][\s\S]*?<\/si>/g) ?? []) {
    // Concatenate every <t>...</t> inside the shared item (handles rich text).
    const runs = si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) ?? [];
    const text = runs
      .map((run) => run.replace(/<t[^>]*>([\s\S]*?)<\/t>/, '$1'))
      .join('');
    strings.push(decodeXml(text));
  }
  return strings;
}

/** Column letters ("A".."H".."AA") → 1-based index. */
function columnIndex(reference: string): number {
  const letters = reference.replace(/[0-9]/g, '');
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

interface SheetRow {
  index: number; // 1-based
  cells: string[]; // 1-based columns; sparse — missing cells are "".
}

function readSheetRows(zipPath: string, sheetXmlPath: string, shared: string[]): SheetRow[] {
  const xml = readZipEntry(zipPath, sheetXmlPath);
  const rows: SheetRow[] = [];
  for (const rowChunk of xml.match(/<row[\s>][\s\S]*?<\/row>/g) ?? []) {
    const rowRef = /<row[^>]*\sr="(\d+)"/.exec(rowChunk);
    if (!rowRef) continue;
    const rowIndex = parseInt(rowRef[1], 10);
    const cells: string[] = [];

    for (const cellChunk of rowChunk.match(/<c[\s>][\s\S]*?(?:<\/c>|\/>)/g) ?? []) {
      const refMatch = /\br="([A-Z]+\d+)"/.exec(cellChunk);
      if (!refMatch) continue;
      const col = columnIndex(refMatch[1]);
      const typeMatch = /\bt="([^"]+)"/.exec(cellChunk);
      const type = typeMatch?.[1] ?? 'n';
      const valueMatch = /<v>([\s\S]*?)<\/v>/.exec(cellChunk);
      const inlineMatch = /<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>[\s\S]*?<\/is>/.exec(cellChunk);
      let value = '';
      if (type === 's' && valueMatch) {
        const idx = parseInt(valueMatch[1], 10);
        value = shared[idx] ?? '';
      } else if (type === 'inlineStr' && inlineMatch) {
        value = decodeXml(inlineMatch[1]);
      } else if (valueMatch) {
        value = decodeXml(valueMatch[1]);
      }
      cells[col] = value;
    }
    rows.push({ index: rowIndex, cells });
  }
  return rows;
}

function resolveSheetPath(zipPath: string, sheetName: string): string {
  const workbook = readZipEntry(zipPath, 'xl/workbook.xml');
  const rels = readZipEntry(zipPath, 'xl/_rels/workbook.xml.rels');
  const sheetMatch = new RegExp(
    `<sheet[^>]*\\sname="${sheetName.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}"[^>]*\\sr:id="([^"]+)"`,
  ).exec(workbook);
  if (!sheetMatch) throw new Error(`sheet "${sheetName}" not found in workbook`);
  const rId = sheetMatch[1];
  const relMatch = new RegExp(
    `<Relationship[^>]*\\sId="${rId}"[^>]*\\sTarget="([^"]+)"`,
  ).exec(rels);
  if (!relMatch) throw new Error(`relationship "${rId}" not resolvable in workbook rels`);
  const target = relMatch[1].replace(/^\/xl\//, '').replace(/^\.\//, '');
  return `xl/${target}`;
}

/* ---------- catalog construction ---------- */

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function areaPrefix(rawName: string): string {
  const slug = slugify(rawName);
  return AREA_PREFIXES[slug] ?? slug.split('-')[0].slice(0, 4);
}

interface Row {
  grandeArea: string;
  especialidade: string;
  subtema: string;
  assunto: string;
  tier: number; // 1..4
  sourceRow: number;
}

function readRows(zipPath: string): Row[] {
  const shared = readSharedStrings(zipPath);
  const sheetPath = resolveSheetPath(zipPath, SHEET_NAME);
  const raw = readSheetRows(zipPath, sheetPath, shared);
  // Columns: A=ID, B=Grande Área, C=Especialidade, D=Subtema, E=Assunto Pai,
  //          F=Assunto, G=Importância, H=Nível (1-4)
  const rows: Row[] = [];
  for (const row of raw) {
    if (row.index === 1) continue; // header
    const grandeArea = (row.cells[2] ?? '').trim();
    const especialidade = (row.cells[3] ?? '').trim();
    const subtema = (row.cells[4] ?? '').trim();
    const assunto = (row.cells[6] ?? '').trim();
    const tierRaw = (row.cells[8] ?? '').trim();
    if (!grandeArea && !especialidade && !assunto) continue;
    if (!grandeArea || !especialidade || !assunto) {
      throw new Error(
        `row ${row.index}: missing Grande Área / Especialidade / Assunto (` +
          `got "${grandeArea}" | "${especialidade}" | "${assunto}")`,
      );
    }
    const tier = parseInt(tierRaw, 10);
    if (!TIER_SIGNALS[tier]) {
      throw new Error(
        `row ${row.index} ("${assunto}"): invalid Nível "${tierRaw}" (expected 1..4)`,
      );
    }
    rows.push({ grandeArea, especialidade, subtema, assunto, tier, sourceRow: row.index });
  }
  return rows;
}

function buildTree(rows: Row[]): Node[] {
  const nodes: Node[] = [];
  const seen = new Map<string, Node>(); // id → node (for dedup)

  const ensure = (
    id: string,
    parent: string | null,
    name: string,
    metrics?: { weight: number; incidence: number },
  ): Node => {
    const existing = seen.get(id);
    if (existing) {
      if (metrics) {
        // Duplicate subject: keep the highest incidence (and matching weight).
        const currentIncidence = existing.incidence ?? -Infinity;
        if (metrics.incidence > currentIncidence) {
          existing.weight = metrics.weight;
          existing.incidence = metrics.incidence;
        }
      }
      return existing;
    }
    const node: Node = { id, parent_id: parent, name, ...(metrics ?? {}) };
    nodes.push(node);
    seen.set(id, node);
    return node;
  };

  for (const row of rows) {
    const prefix = areaPrefix(row.grandeArea);
    const areaId = prefix;
    ensure(areaId, null, row.grandeArea);

    const espSlug = slugify(row.especialidade);
    const especialidadeId = `${prefix}-${espSlug}`;
    ensure(especialidadeId, areaId, row.especialidade);

    let parentForAssunto = especialidadeId;
    if (row.subtema && slugify(row.subtema) !== espSlug) {
      const subSlug = slugify(row.subtema);
      const subtemaId = `${especialidadeId}-${subSlug}`;
      ensure(subtemaId, especialidadeId, row.subtema);
      parentForAssunto = subtemaId;
    }

    const assSlug = slugify(row.assunto);
    const assuntoId = `${parentForAssunto}-${assSlug}`;
    const signals = TIER_SIGNALS[row.tier];
    ensure(assuntoId, parentForAssunto, row.assunto, signals);
  }

  return nodes;
}

/* ---------- entry ---------- */

function main(): void {
  console.log(`reading ${path.relative(process.cwd(), SOURCE)}`);
  const rows = readRows(SOURCE);
  console.log(`  parsed ${rows.length} subject rows`);

  const nodes = buildTree(rows);
  const subjects = nodes.filter((n) => n.weight !== undefined);
  const intermediate = nodes.length - subjects.length;
  console.log(`  built ${nodes.length} nodes (${subjects.length} subjects, ${intermediate} intermediate)`);

  // Self-validate before writing, to fail loudly.
  const tree = { $schema: './tree.schema.json', catalog_version: CATALOG_VERSION, nodes };
  const parsed = parseCatalogTree(tree);
  const validated = validateCatalogNodes(parsed.nodes);
  const maxDepth = validated.reduce((max, n) => Math.max(max, n.level), 0);
  if (maxDepth > MAX_DEPTH) {
    throw new Error(`tree exceeds MAX_DEPTH (${maxDepth} > ${MAX_DEPTH})`);
  }
  console.log(`  validated (max depth ${maxDepth})`);

  const serialized = JSON.stringify(tree, null, 2) + '\n';
  writeFileSync(TREE_PATH, serialized);
  console.log(`wrote ${path.relative(process.cwd(), TREE_PATH)}`);
}

main();
