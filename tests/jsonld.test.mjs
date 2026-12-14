import test from 'node:test';
import assert from 'node:assert/strict';
import {
  absoluteImage,
  buildBreadcrumb,
  buildCollection,
  buildNewsArticle,
  buildReview,
  buildWebsite,
  graph
} from '../src/lib/jsonld.js';

const site = new URL('https://nexox.eu');
const entry = {
  id: 'noticia',
  data: {
    title: 'Una noticia',
    description: 'Resumen de la noticia.',
    date: new Date('2026-12-14T10:00:00.000Z'),
    image: '/images/uploads/portada.webp',
    imageAlt: 'Portada'
  }
};

test('la noticia no incluye fecha de modificación', () => {
  const jsonld = buildNewsArticle({ entry, url: 'https://nexox.eu/noticias/noticia/', site });
  assert.equal(jsonld.datePublished, '2026-12-14T10:00:00.000Z');
  assert.equal('dateModified' in jsonld, false);
});

test('construye URLs absolutas para imágenes y autor', () => {
  assert.equal(absoluteImage('/images/uploads/portada.webp', site), 'https://nexox.eu/images/uploads/portada.webp');
  const review = buildReview({
    entry: {
      id: 'review',
      data: {
        title: 'Duskfade: una aventura',
        description: 'Resumen',
        date: new Date('2026-12-14T10:00:00.000Z'),
        image: '/images/uploads/portada.webp',
        platforms: ['PC'],
        genre: 'Aventura'
      }
    },
    url: 'https://nexox.eu/reviews/review/',
    site
  });
  assert.equal(review.author.url, 'https://nexox.eu/sobre-nexox/');
  assert.equal(review.itemReviewed.gamePlatform, 'PC');
});

test('incluye migas de pan ordenadas', () => {
  const breadcrumb = buildBreadcrumb(
    [
      { name: 'Inicio', path: '/' },
      { name: 'Noticias', path: '/noticias/' }
    ],
    site
  );
  assert.deepEqual(breadcrumb.itemListElement.map((item) => item.position), [1, 2]);
  assert.equal(breadcrumb.itemListElement[1].item, 'https://nexox.eu/noticias/');
});

test('el sitio declara la acción de búsqueda', () => {
  const website = buildWebsite(site);
  assert.equal(website['@type'], 'WebSite');
  assert.match(website.potentialAction.target, /buscar\/\?q=/);
});

test('las colecciones incluyen un ItemList con sus elementos', () => {
  const collection = buildCollection({
    name: 'Juegos',
    description: 'Todos los juegos',
    url: 'https://nexox.eu/juegos/',
    site,
    items: [{ path: '/juegos/duskfade/', name: 'Duskfade' }]
  });
  assert.equal(collection.mainEntity['@type'], 'ItemList');
  assert.equal(collection.mainEntity.itemListElement[0].url, 'https://nexox.eu/juegos/duskfade/');
});

test('graph envuelve los nodos en un contexto Schema.org', () => {
  const value = graph(buildWebsite(site), null);
  assert.equal(value['@context'], 'https://schema.org');
  assert.equal(value['@graph'].length, 1);
});
