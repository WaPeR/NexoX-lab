import { getCollection } from 'astro:content';
import { getHomeFeed } from '../lib/home-feed.js';
import { getPage } from '../lib/pagination.js';
import { contentPath } from '../lib/content-types.js';
import { sectionPagePath } from '../lib/section-archive.js';

export const prerender = true;

function escapeXml(value) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
  })[character]);
}

function latestDate(entries) {
  let latest;
  for (const { data } of entries) {
    if (!latest || data.date > latest) latest = data.date;
  }
  return latest;
}

export async function GET({ site }) {
  if (!site) throw new Error('Configura site en astro.config.mjs para generar el sitemap.');
  const [reviews, news, previews] = await Promise.all([
    getCollection('reviews', ({ data }) => !data.draft),
    getCollection('news', ({ data }) => !data.draft),
    getCollection('previews', ({ data }) => !data.draft)
  ]);
  const homePages = getHomeFeed([
    ...reviews.map(entry => ({ entry, type: 'reviews' })),
    ...news.map(entry => ({ entry, type: 'noticias' })),
    ...previews.map(entry => ({ entry, type: 'previews' }))
  ]).totalPages;
  const latest = latestDate([...reviews, ...news, ...previews]);
  const urls = new Map();
  const add = (path, date) => {
    const url = new URL(path, site).href;
    const previous = urls.get(url);
    if (!previous || (date && date > previous)) urls.set(url, date);
  };

  add('/', latest);
  add('/sobre-nexox/');
  add('/privacidad/');
  for (let page = 2; page <= homePages; page += 1) add(`/pagina/${page}/`, latest);

  for (const [type, entries] of [['reviews', reviews], ['previews', previews], ['noticias', news]]) {
    const sectionLatest = latestDate(entries);
    const { totalPages } = getPage(entries);
    add(sectionPagePath(type), sectionLatest);
    for (let page = 2; page <= totalPages; page += 1) add(sectionPagePath(type, page), sectionLatest);
    for (const { id, data } of entries) add(contentPath(type, id), data.date);
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...Array.from(urls.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([url, date]) => `  <url><loc>${escapeXml(url)}</loc>${date ? `<lastmod>${date.toISOString()}</lastmod>` : ''}</url>`),
    '</urlset>'
  ].join('\n') + '\n';
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
