import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// One Markdown file per note in src/content/notes/. Topics are listed in src/lib/data.ts.
const notes = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/notes' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string(),
    topic: z.enum(['foundation-models', 'spatial', 'economics']),
    draft: z.boolean().optional(),
  }),
});

export const collections = { notes };
