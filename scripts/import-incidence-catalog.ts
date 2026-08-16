/**
 * Bootstrap importer: turns the curated incidence documents in `catalog/sources/`
 * into `catalog/tree.json` — the source of truth the validate/publish pipeline
 * already consumes.
 *
 * The source `.docx` files encode the hierarchy purely by font size (`w:sz`),
 * identically across areas:
 *   >= 40  → área  (a root node, parent_id null)
 *      30  → tier  (★ count → weight + incidence; NOT a node)
 *      24  → sistema / sub-área   (child of the área)
 *      20  → subgrupo             (child of the current sistema)
 *      22 + leading "•" → assunto (a subject leaf)
 * Intro/legend lines (size 22 without a bullet) are ignored.
 *
 * The same sistema/subgrupo names recur under several tiers; they are merged into
 * a single node, and each subject carries the incidence of the tier it sits in.
 *
 * Run with: `npx tsx scripts/import-incidence-catalog.ts`
 * See catalog/AUTHORING.md for the full pattern and how to add a new area.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { MAX_DEPTH, parseCatalogTree, validateCatalogNodes } from '../src/modules/catalog/catalog.validator';

const SOURCES_DIR = path.resolve(process.cwd(), 'catalog/sources');
const TREE_PATH = path.resolve(process.cwd(), 'catalog/tree.json');

/** Star count (filled ★) → the priority signals a subject in that tier receives. */
const TIER_SIGNALS: Record<number, { weight: number; incidence: number }> = {
  4: { weight: 5, incidence: 4 },
  3: { weight: 4, incidence: 3 },
  2: { weight: 3, incidence: 2 },
  1: { weight: 2, incidence: 1 },
};

/**
 * Known areas: a short stable id prefix and a title-cased display name (the
 * source styles area titles in ALL CAPS). Unknown areas fall back to their slug
 * prefix and their raw title — add an entry here when introducing a new area.
 */
const AREAS: Record<string, { prefix: string; name: string }> = {
  pediatria: { prefix: 'ped', name: 'Pediatria' },
  'ginecologia-e-obstetricia': { prefix: 'go', name: 'Ginecologia e Obstetrícia' },
};

interface Node {
  id: string;
  parent_id: string | null;
  name: string;
  weight?: number;
  incidence?: number;
}

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function resolveArea(rawName: string): { prefix: string; name: string } {
  const slug = slugify(rawName);
  return AREAS[slug] ?? { prefix: slug.split('-')[0].slice(0, 4), name: rawName };
}

const XML_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
};

function decodeXml(value: string): string {
  return value.replace(/&(amp|lt|gt|quot|apos);/g, (match) => XML_ENTITIES[match]);
}

interface Paragraph {
  text: string;
  size: number;
  bullet: boolean;
}

function readParagraphs(docxPath: string): Paragraph[] {
  const xml = execFileSync('unzip', ['-p', docxPath, 'word/document.xml'], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });

  const paragraphs: Paragraph[] = [];
  for (const chunk of xml.split('</w:p>')) {
    const runs = chunk.match(/<w:t[ >][\s\S]*?<\/w:t>/g) ?? [];
    const text = decodeXml(
      runs
        .map((run) => run.replace(/<w:t[^>]*>([\s\S]*?)<\/w:t>/, '$1'))
        .join(''),
    ).trim();
    if (!text) continue;

    const sizes = [...chunk.matchAll(/<w:sz w:val="(\d+)"/g)].map((m) => Number(m[1]));
    const size = sizes.length > 0 ? Math.max(...sizes) : 0;
    paragraphs.push({ text, size, bullet: text.startsWith('•') });
  }
  return paragraphs;
}

function buildTree(docxPaths: string[]): Node[] {
  const nodes: Node[] = [];
  const byId = new Map<string, Node>();

  const getOrCreateIntermediate = (id: string, parentId: string | null, name: string): Node => {
    const existing = byId.get(id);
    if (existing) return existing;
    const node: Node = { id, parent_id: parentId, name };
    byId.set(id, node);
    nodes.push(node);
    return node;
  };

  for (const docxPath of docxPaths) {
    let area: Node | null = null;
    let prefix = '';
    let tier: { weight: number; incidence: number } | null = null;
    let sistema: Node | null = null;
    let subgrupo: Node | null = null;

    for (const para of readParagraphs(docxPath)) {
      // Área (root).
      if (para.size >= 40) {
        const resolved = resolveArea(para.text);
        prefix = resolved.prefix;
        area = getOrCreateIntermediate(prefix, null, resolved.name);
        tier = null;
        sistema = null;
        subgrupo = null;
        continue;
      }

      // Tier marker — not a node; sets the signals for the subjects that follow.
      if (para.size === 30) {
        const stars = (para.text.match(/★/g) ?? []).length;
        tier = TIER_SIGNALS[stars] ?? null;
        if (!tier) throw new Error(`Unrecognized tier line: "${para.text}"`);
        sistema = null;
        subgrupo = null;
        continue;
      }

      // Sistema / sub-área (child of the área).
      if (para.size === 24) {
        if (!area) throw new Error(`Sistema "${para.text}" before any área`);
        sistema = getOrCreateIntermediate(`${prefix}-${slugify(para.text)}`, area.id, para.text);
        subgrupo = null;
        continue;
      }

      // Subgrupo (child of the current sistema).
      if (para.size === 20) {
        if (!sistema) throw new Error(`Subgrupo "${para.text}" before any sistema`);
        subgrupo = getOrCreateIntermediate(`${sistema.id}-${slugify(para.text)}`, sistema.id, para.text);
        continue;
      }

      // Assunto (subject leaf).
      if (para.size === 22 && para.bullet) {
        const parent = subgrupo ?? sistema;
        if (!parent) throw new Error(`Assunto "${para.text}" has no sistema/subgrupo parent`);
        if (!tier) throw new Error(`Assunto "${para.text}" has no tier`);

        const name = para.text.replace(/^•\s*/, '').trim();
        let id = `${parent.id}-${slugify(name)}`;

        const clash = byId.get(id);
        if (clash) {
          if (clash.name === name && clash.parent_id === parent.id) {
            // Same subject in another tier: keep the higher incidence.
            if (tier.incidence > (clash.incidence ?? 0)) {
              clash.weight = tier.weight;
              clash.incidence = tier.incidence;
            }
            console.warn(`· duplicate subject "${name}" under ${parent.id} — kept highest incidence`);
            continue;
          }
          let suffix = 2;
          while (byId.has(`${id}-${suffix}`)) suffix += 1;
          id = `${id}-${suffix}`;
        }

        const node: Node = { id, parent_id: parent.id, name, weight: tier.weight, incidence: tier.incidence };
        byId.set(id, node);
        nodes.push(node);
        continue;
      }

      // Everything else (intro/legend, size-22 non-bullet) is ignored.
    }
  }

  return nodes;
}

function serialize(nodes: Node[]): string {
  const lines = nodes.map((node) => {
    const parts = [
      `"id": ${JSON.stringify(node.id)}`,
      `"parent_id": ${JSON.stringify(node.parent_id)}`,
      `"name": ${JSON.stringify(node.name)}`,
    ];
    if (node.weight !== undefined) parts.push(`"weight": ${node.weight}`);
    if (node.incidence !== undefined) parts.push(`"incidence": ${node.incidence}`);
    return `    { ${parts.join(', ')} }`;
  });
  return `{\n  "$schema": "./tree.schema.json",\n  "catalog_version": 1,\n  "nodes": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

function main(): void {
  const docxPaths = readdirSync(SOURCES_DIR)
    .filter((file) => file.toLowerCase().endsWith('.docx'))
    .sort()
    .map((file) => path.join(SOURCES_DIR, file));

  if (docxPaths.length === 0) {
    throw new Error(`No .docx sources found in ${SOURCES_DIR}`);
  }

  const nodes = buildTree(docxPaths);

  // Validate through the same rules the pipeline enforces before writing.
  const validated = validateCatalogNodes(parseCatalogTree({ catalog_version: 1, nodes }).nodes);
  const subjects = validated.filter((node) => node.isSubject);
  const maxDepth = Math.max(...validated.map((node) => node.level));
  if (maxDepth > MAX_DEPTH) throw new Error(`Tree depth ${maxDepth} exceeds MAX_DEPTH ${MAX_DEPTH}`);

  writeFileSync(TREE_PATH, serialize(nodes), 'utf8');

  const perTier = new Map<number, number>();
  for (const subject of subjects) {
    perTier.set(subject.incidence!, (perTier.get(subject.incidence!) ?? 0) + 1);
  }
  console.log(`✓ wrote ${nodes.length} nodes to catalog/tree.json`);
  console.log(`  areas: ${validated.filter((n) => n.parent_id === null).length}`);
  console.log(`  intermediate: ${validated.length - subjects.length}`);
  console.log(`  subjects: ${subjects.length} (max depth ${maxDepth})`);
  for (const inc of [4, 3, 2, 1]) {
    console.log(`  · incidence ${inc}: ${perTier.get(inc) ?? 0} subjects`);
  }
}

main();
