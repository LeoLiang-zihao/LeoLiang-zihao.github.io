// Loads the YAML lists in src/data/. Each file is a plain list; AGENTS.md lists the fields.
import fs from 'node:fs';
import path from 'node:path';
import { load as parseYaml } from 'js-yaml';

export type Link = { label: string; url: string };

export type Entry = {
  title?: string;
  name?: string;
  org?: string;
  when?: string;
  year?: number | string;
  result?: string;
  status?: 'done' | 'ongoing';
  tag?: string;
  featured?: boolean;
  summary?: string;
  section?: string;
  date?: string;
  text?: string;
  links?: Link[];
};

export function load(name: string): Entry[] {
  const file = path.join(process.cwd(), 'src', 'data', `${name}.yaml`);
  if (!fs.existsSync(file)) return [];
  const data = parseYaml(fs.readFileSync(file, 'utf8'));
  return Array.isArray(data) ? (data as Entry[]) : [];
}

// Order here is the order topics appear on /notes/.
export const topics: Record<string, string> = {
  'foundation-models': 'Single-cell foundation models',
  spatial: 'Spatial transcriptomics',
};
