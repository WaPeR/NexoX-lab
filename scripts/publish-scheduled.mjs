import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  buildPublishQueue,
  duePublishItems,
  markArticlePublished,
  parseFrontmatter
} from './news-lib.mjs';

const NEWS_DIR = path.resolve('src/content/news');
const QUEUE_FILE = path.resolve('scripts/publish-queue.json');
const DRY_RUN = process.argv.includes('--dry-run');

async function loadQueue() {
  if (!existsSync(QUEUE_FILE)) return { version: 1, items: [] };
  try {
    const raw = await readFile(QUEUE_FILE, 'utf8');
    const data = JSON.parse(raw.replace(/^\uFEFF/, ''));
    return { version: data?.version ?? 1, items: Array.isArray(data?.items) ? data.items : [] };
  } catch (error) {
    console.warn(`No se pudo leer la cola de publicación: ${error.message}`);
    return { version: 1, items: [] };
  }
}

async function main() {
  const now = new Date();
  const queue = await loadQueue();
  const pending = new Map(queue.items.filter((item) => item?.slug).map((item) => [item.slug, item]));
  let published = null;
  let removed = false;

  for (const due of duePublishItems(queue.items, now)) {
    const file = path.join(NEWS_DIR, `${due.slug}.md`);
    if (!existsSync(file)) {
      console.warn(`Se descarta de la cola «${due.slug}»: el archivo no existe.`);
      pending.delete(due.slug);
      removed = true;
      continue;
    }

    const markdown = (await readFile(file, 'utf8')).replace(/^\uFEFF/, '');
    const { draft } = parseFrontmatter(markdown);
    if (draft !== true) {
      console.warn(`Se descarta de la cola «${due.slug}»: ya no es un borrador.`);
      pending.delete(due.slug);
      removed = true;
      continue;
    }

    const publishedMarkdown = markArticlePublished(markdown, due.publishAt);
    if (!publishedMarkdown) {
      console.warn(`Se descarta de la cola «${due.slug}»: no se pudo leer el borrador.`);
      pending.delete(due.slug);
      removed = true;
      continue;
    }

    if (DRY_RUN) {
      console.log(`Se publicaría: ${due.slug} (franja ${due.publishAt})`);
    } else {
      await writeFile(file, publishedMarkdown, 'utf8');
      console.log(`Publicada: ${due.slug}`);
    }
    pending.delete(due.slug);
    published = due.slug;
    break;
  }

  if ((published || removed) && !DRY_RUN) {
    await writeFile(QUEUE_FILE, `${JSON.stringify(buildPublishQueue([...pending.values()], now), null, 2)}\n`, 'utf8');
  }

  if (!published) {
    console.log('No hay noticias programadas para publicar.');
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
