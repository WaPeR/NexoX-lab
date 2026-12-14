import { withBase } from './paths.js';

export const SITE_NAME = 'NexoX';
export const AUTHOR_NAME = 'José Ángel "WaPeR"';
export const AUTHOR_URL = '/sobre-nexox/';

export function absoluteUrl(path, site) {
  return new URL(withBase(path), site).href;
}

export function absoluteImage(image, site, fallback = '/og-default.jpg') {
  return absoluteUrl(image || fallback, site);
}

export function graph(...nodes) {
  return {
    '@context': 'https://schema.org',
    '@graph': nodes.filter(Boolean)
  };
}

function publisher(site) {
  return {
    '@type': 'Organization',
    name: SITE_NAME,
    url: absoluteUrl('/', site),
    logo: {
      '@type': 'ImageObject',
      url: absoluteImage('/favicon.png', site)
    }
  };
}

function author(site) {
  return {
    '@type': 'Person',
    name: AUTHOR_NAME,
    url: absoluteUrl(AUTHOR_URL, site)
  };
}

export function buildBreadcrumb(items, site) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path, site)
    }))
  };
}

export function buildWebsite(site) {
  return {
    '@type': 'WebSite',
    name: SITE_NAME,
    alternateName: 'NexoX · Tu punto de encuentro',
    url: absoluteUrl('/', site),
    inLanguage: 'es-ES',
    description: 'Reviews, previews y noticias de videojuegos.',
    potentialAction: {
      '@type': 'SearchAction',
      target: `${absoluteUrl('/buscar/', site)}?q={search_term_string}`,
      'query-input': 'required name=search_term_string'
    },
    publisher: publisher(site)
  };
}

export function buildNewsArticle({ entry, url, site }) {
  return {
    '@type': 'NewsArticle',
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    headline: entry.data.title,
    description: entry.data.description,
    image: [absoluteImage(entry.data.image, site)],
    datePublished: entry.data.date.toISOString(),
    articleSection: 'Noticias',
    inLanguage: 'es-ES',
    author: author(site),
    publisher: publisher(site),
    url
  };
}

export function buildReview({ entry, url, site }) {
  const game = String(entry.data.game ?? '').trim() || String(entry.data.title ?? '').split(':')[0].trim() || entry.data.title;
  return {
    '@type': 'Review',
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    name: entry.data.title,
    reviewBody: entry.data.description,
    datePublished: entry.data.date.toISOString(),
    inLanguage: 'es-ES',
    author: author(site),
    publisher: publisher(site),
    url,
    itemReviewed: {
      '@type': 'VideoGame',
      name: game,
      ...(entry.data.genre ? { genre: entry.data.genre } : {}),
      ...(entry.data.developer
        ? { author: { '@type': 'Organization', name: entry.data.developer } }
        : {}),
      ...(Array.isArray(entry.data.platforms) && entry.data.platforms.length
        ? { gamePlatform: entry.data.platforms.join(', ') }
        : {})
    }
  };
}

export function buildPreview({ entry, url, site }) {
  return {
    '@type': 'Article',
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    headline: entry.data.title,
    description: entry.data.description,
    image: [absoluteImage(entry.data.image, site)],
    datePublished: entry.data.date.toISOString(),
    articleSection: 'Previews',
    inLanguage: 'es-ES',
    author: author(site),
    publisher: publisher(site),
    url,
    about: {
      '@type': 'VideoGame',
      name: String(entry.data.game ?? '').trim() || String(entry.data.title ?? '').split(':')[0].trim()
    }
  };
}

export function buildCollection({ name, description, url, site, items = [] }) {
  return {
    '@type': 'CollectionPage',
    name,
    description,
    url,
    inLanguage: 'es-ES',
    isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: absoluteUrl('/', site) },
    ...(items.length
      ? {
          mainEntity: {
            '@type': 'ItemList',
            itemListElement: items.map((item, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              url: absoluteUrl(item.path, site),
              name: item.name
            }))
          }
        }
      : {})
  };
}
