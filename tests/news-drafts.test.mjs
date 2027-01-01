import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublishQueue,
  detectPlatforms,
  duePublishItems,
  editorialRank,
  extractArticleText,
  extractJson,
  findSameStory,
  hasSponsoredMarker,
  isBlockedCommercialTopic,
  isEditorialContent,
  isFresh,
  isGameRequirements,
  isHardwareException,
  isNearDuplicate,
  isPromotionalContent,
  isSameStory,
  markArticlePublished,
  nextPublishSlots,
  parseFrontmatter,
  recoverArticle,
  renderDraft,
  slugify,
  validateArticle
} from '../scripts/news-lib.mjs';

test('slugify limpia acentos, signos y espacios', () => {
  assert.equal(
    slugify('Ananta llegará a PS5 el 15 de enero: ¡exclusivo!'),
    'ananta-llegara-a-ps5-el-15-de-enero-exclusivo'
  );
  assert.equal(slugify('  ¿Qué?  '), 'que');
  assert.equal(slugify(''), '');
});

test('detectPlatforms reconoce plataformas y evita duplicados', () => {
  assert.deepEqual(
    detectPlatforms('El juego llegará a PS5, Xbox Series X y PC el próximo año'),
    ['PlayStation 5', 'Xbox Series X|S', 'PC']
  );
  assert.deepEqual(
    detectPlatforms('Disponible en Nintendo Switch 2 y PC'),
    ['Nintendo Switch 2', 'PC']
  );
  assert.deepEqual(
    detectPlatforms('La versión de Steam Deck funciona mejor que en PC'),
    ['PC']
  );
  assert.deepEqual(detectPlatforms('Professor Layton and the New World of Steam'), []);
  assert.deepEqual(detectPlatforms('El juego ya está disponible en Steam'), ['PC']);
  assert.deepEqual(detectPlatforms('El juego se podrá jugar en VR y en PC'), ['PC']);
  assert.deepEqual(detectPlatforms('Una noticia sin plataformas'), []);
});

test('isNearDuplicate detecta el mismo titular reescrito', () => {
  const previous = ['Warframe will run on your 2012 hardware amid GPU shortages'];
  assert.equal(
    isNearDuplicate('Warframe director says the game will run on 2012 hardware', previous),
    true
  );
  assert.equal(isNearDuplicate('Blizzard anuncia la BlizzCon 2028', previous), false);
});

test('isNearDuplicate detecta la misma noticia con otra redacción', () => {
  const previous = ['Power Rangers: Battle For The Grid Is Getting Delisted From The eShop'];
  assert.equal(
    isNearDuplicate('Power Rangers: Battle for the Grid Delisting Delayed a Few Days', previous),
    true
  );
});

test('detecta los requisitos de un juego contados por otro medio', () => {
  const published = ['Final Fantasy 7 Revelation requiere 250GB o más en SSD'];
  assert.equal(
    isNearDuplicate(
      'Final Fantasy VII: Revelation wants a whopping 250GB of SSD space, which sucks when these Shinra-esque corps are making memory so expensive',
      published
    ),
    true
  );
});

test('isFresh descarta fechas antiguas o inválidas', () => {
  const now = Date.parse('2026-12-09T12:00:00.000Z');
  assert.equal(isFresh('2026-12-08T12:00:00.000Z', now, 5), true);
  assert.equal(isFresh('2026-11-01T12:00:00.000Z', now, 5), false);
  assert.equal(isFresh('no-es-fecha', now, 5), false);
});

test('extractJson tolera bloques de código y texto alrededor', () => {
  const raw = 'Claro:\n```json\n{"title":"Hola","description":"Mundo","body":"Texto"}\n```\n';
  assert.deepEqual(extractJson(raw), { title: 'Hola', description: 'Mundo', body: 'Texto' });
});

test('extractJson repara saltos de línea reales dentro de las cadenas', () => {
  const raw = '{"title":"Título","description":"Descripción","body":"Primer párrafo.\n\nSegundo párrafo."}';
  const parsed = extractJson(raw);
  assert.equal(parsed.body, 'Primer párrafo.\n\nSegundo párrafo.');
});

test('recoverArticle recupera un "body" sin comillas y con saltos reales', () => {
  const raw =
    '{"title":"Warhammer: nueva clase","description":"Llega un parche con cambios.","body": \nPrimer párrafo del artículo con datos concretos.\n\nSegundo párrafo con más detalles.\n}';
  const parsed = recoverArticle(raw);
  assert.equal(parsed.title, 'Warhammer: nueva clase');
  assert.equal(parsed.description, 'Llega un parche con cambios.');
  assert.match(parsed.body, /Primer párrafo/);
  assert.match(parsed.body, /Segundo párrafo/);
  assert.equal(parsed.body.endsWith('}'), false);
});

test('recoverArticle devuelve null si falta algún campo', () => {
  assert.equal(recoverArticle('texto suelto sin JSON'), null);
});

test('validateArticle rechaza titulares y descripciones demasiado largos', () => {
  const body = `Primer párrafo con suficiente contenido para pasar la validación. ${'x'.repeat(200)}\n\nSegundo párrafo.`;
  const description = 'Una descripción con un dato concreto sobre el lanzamiento del juego en PlayStation 5 y PC el próximo mes de enero.';
  assert.throws(
    () =>
      validateArticle({
        title: 'Titular de prueba muy largo con muchas palabras para superar con claridad el límite máximo permitido en las tarjetas',
        description,
        body
      }),
    /demasiado largo/
  );
  assert.throws(
    () =>
      validateArticle({
        title: 'Un titular correcto con sujeto y hecho concreto para la noticia',
        description: `Descripción con un dato concreto. ${'d'.repeat(230)}`,
        body
      }),
    /demasiado larga/
  );

  assert.throws(() => validateArticle({ title: 'Corto', description: 'x', body: 'y' }));
});

test('validateArticle añade el artículo cuando el titular empieza por un rol sin artículo', () => {
  const description =
    'La comunidad y el estudio explican los cambios del juego y su impacto en la próxima actualización para PC y consolas.';
  const body = [
    `El desarrollador ha explicado los detalles de la actualización y sus planes para las próximas semanas. ${'x'.repeat(120)}`,
    'La comunidad ha recibido la noticia con interés y espera nuevos datos sobre el lanzamiento.'
  ].join('\n\n');
  const cases = [
    [
      'Desarrollador de Tabletop Simulator aclara el uso de inteligencia artificial',
      'El desarrollador de Tabletop Simulator aclara el uso de inteligencia artificial'
    ],
    [
      'Creador de Gesundheit! denuncia versión no autorizada en Steam',
      'El creador de Gesundheit! denuncia versión no autorizada en Steam'
    ],
    [
      'Jugadores de Magic critican el nuevo formato de torneo',
      'Los jugadores de Magic critican el nuevo formato de torneo'
    ],
    [
      'Empresas del sector piden cambios en las tiendas digitales',
      'Las empresas del sector piden cambios en las tiendas digitales'
    ]
  ];
  for (const [input, expected] of cases) {
    assert.equal(validateArticle({ title: input, description, body }).title, expected);
  }
  assert.equal(
    validateArticle({
      title: 'El director de Witcher 4 habla sobre la promesa detrás de Ciri',
      description,
      body
    }).title,
    'El director de Witcher 4 habla sobre la promesa detrás de Ciri'
  );
});

test('validateArticle rechaza titulares y descripciones demasiado cortos', () => {
  const body = `Primer párrafo con suficiente contenido para pasar la validación. ${'x'.repeat(200)}\n\nSegundo párrafo.`;
  assert.throws(
    () =>
      validateArticle({
        title: 'Nvidia lanza Reflex 2 en The Finals',
        description: 'Reduce la latencia hasta un 74% en las GPU RTX y prepara un SDK para más juegos.',
        body
      }),
    /genérico/
  );
  assert.throws(
    () =>
      validateArticle({
        title: 'Nvidia estrena Reflex 2 en The Finals con hasta un 74% menos de latencia',
        description: 'Reduce la latencia en los juegos compatibles con las GPU RTX.',
        body
      }),
    /corta/
  );
});

test('validateArticle rechaza frases cortadas a mitad', () => {
  const body = `Primer párrafo con suficiente contenido para pasar la validación. ${'x'.repeat(200)}\n\nSegundo párrafo.`;
  assert.throws(
    () =>
      validateArticle({
        title: 'Ananta llegará a PS5 el 15 de enero y será exclusivo de',
        description: 'Sony confirma la fecha del RPG de mundo abierto de NetEase para PS5, Xbox Series y PC.',
        body
      }),
    /cortado/
  );
  assert.throws(
    () =>
      validateArticle({
        title: 'Ananta llegará a PS5 el 15 de enero con exclusividad temporal',
        description: 'Sony confirma la fecha del RPG de mundo abierto de NetEase para PS5, Xbox Series y PC, y asegura que',
        body
      }),
    /cortada/
  );
});

test('validateArticle rechaza párrafos que empiezan a media frase', () => {
  const body = [
    'y Kuwagata Ver., según han anunciado el editor Imagineer y el desarrollador SUCCESS Corporation. Cada versión tiene un precio de 5.478 yenes.',
    `El recopilatorio reúne ocho juegos clásicos de la serie. ${'x'.repeat(160)}`
  ].join('\n\n');
  assert.throws(
    () =>
      validateArticle({
        title: 'Medabots Classics Plus ya está disponible para PC en Japón',
        description: 'La versión para PC de Medabots Classics Plus sale en Japón por 5.478 yenes con ocho juegos y batallas en línea.',
        body
      }),
    /cortado al inicio/
  );
});

test('validateArticle quita conectores ingleses al inicio de un párrafo', () => {
  const article = validateArticle({
    title: 'Marathon recibe la actualización Symbiosis con un modo PvE roguelite',
    description:
      'La actualización Symbiosis de Marathon incluye el modo PvE Expedition, kits de facción y cambios en la progresión del juego.',
    body: [
      `Generally, los juegos de servicio en vivo pueden cambiar de forma significativa la experiencia del jugador. ${'x'.repeat(120)}`,
      'La actualización incluye un modo PvE roguelite y un sistema de kits de facciones para mejorar las armas.'
    ].join('\n\n')
  });
  assert.match(article.body, /^Los juegos de servicio en vivo/);
  assert.doesNotMatch(article.body, /Generally/);
});

test('validateArticle no corta frases en abreviaturas como Ver.', () => {
  const article = validateArticle({
    title: 'Medabots Classics Plus ya está disponible para PC en Japón',
    description: 'La versión para PC de Medabots Classics Plus sale en Japón por 5.478 yenes con ocho juegos y batallas en línea.',
    body: [
      'La versión para PC de Medabots Classics Plus ya está disponible en Japón en Kabuto Ver. y Kuwagata Ver., según han anunciado Imagineer y SUCCESS Corporation. Cada versión cuesta 5.478 yenes y llega a Steam.',
      `El recopilatorio reúne ocho juegos clásicos de la serie. ${'x'.repeat(160)}`
    ].join('\n\n')
  });
  assert.doesNotMatch(article.body, /Kuwagata/);
  assert.match(article.body, /^Cada versión cuesta/);
});

test('validateArticle rechaza titulares genéricos de solo dos palabras', () => {
  assert.throws(
    () =>
      validateArticle({
        title: 'Pokémon Pokopia',
        description: 'Descripción suficientemente larga para pasar la validación.',
        body: 'x'.repeat(300)
      }),
    /genérico/
  );
});

test('validateArticle rechaza titulares vagos', () => {
  assert.throws(
    () =>
      validateArticle({
        title: 'Minecraft Deep Freeze agrega contenido nuevo a la versión de Switch 2',
        description: 'La actualización incluye un bioma de hielo y un zombi nuevo.',
        body: 'x'.repeat(300)
      }),
    /vago/
  );
});

test('validateArticle rechaza "fecha de lanzamiento" sin la fecha concreta', () => {
  assert.throws(
    () =>
      validateArticle({
        title: 'Rizz Dungeon anuncia fecha de lanzamiento para su versión de PC',
        description: 'El juego de dungeon crawler llegará el 9 de febrero a Steam.',
        body: `${'x'.repeat(200)}\n\n${'y'.repeat(50)}`
      }),
    /vago/
  );
});

test('validateArticle elimina frases de relleno', () => {
  const article = validateArticle({
    title: 'Minecraft Deep Freeze añade un bioma de hielo y un zombi congelado',
    description: 'La actualización gratuita incluye cuevas heladas, un nuevo tipo de zombi congelado y bloques de hielo para construir.',
    body: `La actualización añade un bioma de cuevas de hielo, un nuevo tipo de zombi congelado y varios bloques adicionales para construir. También incluye mejoras en el almacenamiento de mundos y soporte para el modo ratón del mando. ${'x'.repeat(
      120
    )}\n\nEstos cambios buscan mejorar la experiencia de juego en la consola.\n\nLa actualización se distribuye de forma gratuita en todas las plataformas compatibles.`
  });
  assert.doesNotMatch(article.body, /Estos cambios/);
  assert.match(article.body, /cuevas de hielo/);
});

test('validateArticle limpia restos de JSON y vallas de código al final del cuerpo', () => {
  const paragraphs = [
    `Primer párrafo con datos concretos sobre el juego y su actualización. ${'x'.repeat(150)}`,
    'Segundo párrafo con los cambios principales de la versión Legacy Edition.',
    'Tercer párrafo con el contexto de la colección y sus tres entregas.',
    'Cuarto párrafo que termina bien.'
  ];
  const article = validateArticle({
    title: 'BioShock: The Collection pasa a ser Legacy Collection con una actualización gratis',
    description: '2K ofrece mejoras técnicas y contenido nuevo para los tres juegos de la colección en PS4, Xbox One, Switch y PC.',
    body: `${paragraphs.join('\n\n')}" }\n` + '```'
  });
  assert.doesNotMatch(article.body, /```/);
  assert.equal(article.body.trim().endsWith('}'), false);
  assert.equal(article.body.trim().endsWith('"'), false);
  assert.match(article.body, /termina bien\.$/);
});

test('validateArticle exige varios párrafos aunque el texto sea largo', () => {
  assert.throws(
    () =>
      validateArticle({
        title: 'Un titular correcto con sujeto y hecho concreto para la noticia',
        description: 'Una descripción con un dato concreto sobre el lanzamiento del juego en PlayStation 5 y PC el próximo mes de enero.',
        body: 'x'.repeat(500)
      }),
    /párrafos/
  );
});

test('validateArticle respeta los mínimos de cuerpo y párrafos', () => {
  const body = `Primer párrafo con datos concretos sobre el juego y su lanzamiento. ${'x'.repeat(
    300
  )}\n\nSegundo párrafo con más detalles sobre las plataformas. ${'y'.repeat(300)}\n\nTercer párrafo de cierre con lo que supone para los jugadores. ${'z'.repeat(
    300
  )}`;

  assert.throws(
    () =>
      validateArticle(
        {
          title: 'Un titular correcto con sujeto y hecho concreto para la noticia',
          description: 'Una descripción con un dato concreto sobre el lanzamiento del juego en PlayStation 5 y PC el próximo mes de enero.',
          body
        },
        { minBody: 1500 }
      ),
    /demasiado corto/
  );

  const article = validateArticle(
    {
      title: 'Un titular correcto con sujeto y hecho concreto para la noticia',
      description: 'Una descripción con un dato concreto sobre el lanzamiento del juego en PlayStation 5 y PC el próximo mes de enero.',
      body
    },
    { minBody: 1000, minParagraphs: 3 }
  );
  assert.equal(article.body.split('\n\n').length, 3);
});

test('validateArticle rechaza cuerpos por encima del máximo y párrafos de más', () => {
  const paragraph = (text, fill) => `${text} ${fill.repeat(400)}`;
  const fiveParagraphs = [
    paragraph('Primer párrafo con datos concretos sobre el juego.', 'x'),
    paragraph('Segundo párrafo con los cambios principales.', 'y'),
    paragraph('Tercer párrafo con el contexto de la industria.', 'z'),
    paragraph('Cuarto párrafo sobre lo que supone para los jugadores.', 'w'),
    paragraph('Quinto párrafo que no debería existir.', 'v')
  ].join('\n\n');
  const base = {
    title: 'Un titular correcto con sujeto y hecho concreto para la noticia',
    description:
      'Una descripción con un dato concreto sobre el lanzamiento del juego en PlayStation 5 y PC el próximo mes de enero.'
  };

  assert.throws(
    () =>
      validateArticle(
        { ...base, body: fiveParagraphs },
        { minBody: 1100, maxBody: 1500, minParagraphs: 4, maxParagraphs: 4 }
      ),
    /más de 4 párrafos/
  );

  const fourParagraphs = fiveParagraphs.split('\n\n').slice(0, 4).join('\n\n');
  assert.throws(
    () =>
      validateArticle(
        { ...base, body: fourParagraphs },
        { minBody: 1100, maxBody: 1500, minParagraphs: 4, maxParagraphs: 4 }
      ),
    /demasiado largo/
  );
});

test('parseFrontmatter une los títulos partidos en varias líneas', () => {
  const content = `---
title: Ananta llegará a PS5 el 15 de enero y será exclusivo de consola durante
  seis meses
description: Algo.
sourceUrl: https://example.com/a
platforms:
  - PlayStation 5
---

Texto.`;
  const parsed = parseFrontmatter(content);
  assert.equal(
    parsed.title,
    'Ananta llegará a PS5 el 15 de enero y será exclusivo de consola durante seis meses'
  );
  assert.equal(parsed.sourceUrl, 'https://example.com/a');
});

test('extractArticleText extrae párrafos útiles y descarta ruido', () => {
  const html = `<html><body><script>var x = 1;</script>
    <p>Este es el primer párrafo de la noticia con datos concretos y longitud suficiente.</p>
    <p>Suscríbete a nuestra newsletter para recibir las mejores ofertas cada semana.</p>
    <p>Este es el segundo párrafo con más información relevante sobre el juego.</p>
  </body></html>`;
  const text = extractArticleText(html);
  assert.match(text, /primer párrafo/);
  assert.match(text, /segundo párrafo/);
  assert.doesNotMatch(text, /newsletter/);
  assert.doesNotMatch(text, /var x/);
});

test('renderDraft genera un frontmatter legible por el CMS', () => {
  const markdown = renderDraft({
    title: 'Un título con "comillas" y acentos',
    description: 'Una descripción breve.',
    date: '2026-12-09T00:00:00.000Z',
    image: 'https://example.com/foto.jpg',
    platforms: ['PlayStation 5', 'PC'],
    body: 'Primer párrafo.\n\nSegundo párrafo.'
  });

  assert.match(markdown, /^---\n/);
  assert.match(markdown, /\ndraft: true\n/);
  assert.match(markdown, /\nplatforms:\n {2}- "PlayStation 5"\n {2}- "PC"\n/);
  assert.doesNotMatch(markdown, /\nsource(Name|Url):/);
  assert.match(markdown, /\nPrimer párrafo\.\n\nSegundo párrafo\.\n$/);
});

test('renderDraft puede publicar directamente', () => {
  const markdown = renderDraft({
    title: 'Un titular con sujeto y hecho',
    description: 'Una descripción con un dato concreto.',
    date: '2026-12-09T00:00:00.000Z',
    image: '',
    platforms: [],
    body: 'Primer párrafo.\n\nSegundo párrafo.',
    draft: false
  });
  assert.match(markdown, /\ndraft: false\n/);
  assert.doesNotMatch(markdown, /\ndraft: true\n/);
});

test('el frontmatter generado se puede volver a leer', () => {
  const markdown = renderDraft({
    title: 'Título "especial" con ñ',
    description: 'Descripción.',
    date: '2026-12-09T00:00:00.000Z',
    image: '',
    platforms: [],
    body: 'Texto.'
  });
  const parsed = parseFrontmatter(markdown);
  assert.equal(parsed.title, 'Título "especial" con ñ');
  assert.equal(parsed.sourceUrl, '');
});

test('parseFrontmatter devuelve descripción, fecha y estado', () => {
  const markdown = [
    '---',
    'title: "Titulo de prueba"',
    'description: "Una descripcion breve."',
    'date: 2026-12-09T00:00:00.000Z',
    'draft: true',
    '---',
    '',
    'Cuerpo.'
  ].join('\n');
  const parsed = parseFrontmatter(markdown);
  assert.equal(parsed.description, 'Una descripcion breve.');
  assert.equal(parsed.date, '2026-12-09T00:00:00.000Z');
  assert.equal(parsed.draft, true);
});

test('detecta la misma noticia contada por dos medios distintos', () => {
  const first = {
    title: 'Microsoft rectifica tras errores en la moderación de Xbox',
    description:
      'La empresa admitió que su herramienta de moderación automatizada erró al sancionar a jugadores de GTA 6 por un logro con lenguaje soez, tras ser reportados por trolls',
    date: '2026-12-14T07:25:26.000Z'
  };
  const second = {
    title: 'Xbox corrige suspensión de cuentas por logro de GTA 6',
    description:
      'Xbox ha reconocido que algunos jugadores han sido suspendidos injustamente por profanidad al desbloquear un logro en GTA 6, que ha sido reportado por otros jugadores',
    date: '2026-12-14T10:02:14.000Z'
  };
  assert.equal(isSameStory(first, second), true);
  assert.equal(findSameStory(second, [first])?.title, first.title);
  assert.equal(findSameStory({ ...second, date: '2026-12-18T10:02:14.000Z' }, [first]), null);
});

test('no confunde dos noticias diferentes de GTA 6', () => {
  const awards = {
    title: 'GTA 6 se corona como el gran ganador de The Game Awards',
    description:
      'El juego de Rockstar ha ganado el premio a mejor juego del año y otros galardones en la gala.',
    date: '2026-12-11T15:09:20.000Z'
  };
  const music = {
    title: 'Justice crea más música para GTA VI que en toda su discografía',
    description:
      'El dúo francés ha compuesto la banda sonora del juego con más de dos años de trabajo.',
    date: '2026-12-13T21:49:00.000+01:00'
  };
  assert.equal(isSameStory(awards, music), false);
  assert.equal(findSameStory(music, [awards]), null);
});

test('no confunde una actualización de Stellar Blade con una noticia de la app SNES', () => {
  const stellar = {
    title: 'Stellar Blade recibe actualización 1.0.4 en Nintendo Switch 2 con nuevos modos gráficos',
    description:
      'La actualización 1.0.4 de Stellar Blade ya está disponible en Nintendo Switch 2, con nuevos modos gráficos y soporte VRR en modo dock'
  };
  const snes = {
    title: 'Nintendo permite desactivar gráficos de borde en la app SNES',
    description:
      'La actualización de la app SNES de Nintendo Switch Online permite desactivar los gráficos de borde, una función solicitada por los jugadores, disponible en la versión 6.1.0'
  };
  assert.equal(isSameStory(stellar, snes), false);
  assert.equal(
    isSameStory(stellar, {
      title: 'Stellar Blade se actualiza a la versión 1.0.4 con nuevas opciones gráficas',
      description:
        'La actualización incluye soporte VRR en modo docked y mejoras en la estabilidad del juego en Switch 2, con un total de 8 correcciones de errores'
    }),
    true
  );
});

const commercialBlocked = (title, summary = '') => isBlockedCommercialTopic({ title, summary });

test('bloquea piezas patrocinadas y promociones de hardware', () => {
  assert.equal(
    commercialBlocked(
      'Ringing in the new year with a new PC? These are the best GIGABYTE motherboards to start 2027'
    ),
    true
  );
  assert.equal(
    commercialBlocked(
      "Today's Top Deals: $479 Switch 2 Sports Resort Bundle, SteelSeries Headset, and COD: Modern Warfare 4"
    ),
    true
  );
  assert.equal(
    commercialBlocked('This sponsored post explains how the studio uses Unreal Engine'),
    true
  );
  assert.equal(hasSponsoredMarker('Contenido patrocinado por una marca de periféricos.'), true);
  assert.equal(isPromotionalContent('Estas son las mejores placas base para empezar 2027'), true);
  assert.equal(commercialBlocked('Promoción de lanzamiento con descuento del 30%'), true);
});

test('bloquea hardware y periféricos de PC aunque no sean una oferta', () => {
  assert.equal(commercialBlocked('Análisis del teclado mecánico Keychron Q1 Pro'), true);
  assert.equal(
    commercialBlocked('AMD Radeon RX 9080 review: más potencia por menos dinero'),
    true
  );
  assert.equal(commercialBlocked('Los mejores monitores 4K para jugar en PC'), true);
  assert.equal(commercialBlocked('Baseus Spacemate RD1 Plus 14-port USB-C dock review'), true);
  assert.equal(commercialBlocked('This gaming PC requires a 1000W power supply'), true);
});

test('permite las dos excepciones de hardware relevante', () => {
  assert.equal(
    commercialBlocked('NVIDIA anuncia las GeForce RTX 6090 con 32 GB de memoria para 2027'),
    false
  );
  assert.equal(
    commercialBlocked('El precio de la RAM se desploma un 40% y abarata montar un PC gaming'),
    false
  );
  assert.equal(isHardwareException('Intel presenta sus nuevas tarjetas gráficas Arc B770'), true);
  assert.equal(isHardwareException('AMD Radeon GPUs tienen una vulnerabilidad en la vBIOS'), false);
});

test('descarta piezas editoriales, de opinión, listas y secciones fijas', () => {
  const editorial = (title, link = '') => isEditorialContent({ title, link });
  assert.equal(editorial('Feature: What Are You Playing This Weekend? (December 26-27)'), true);
  assert.equal(
    editorial(
      'The RPS 100: Reader Edition (2026) - your favourite games of all time',
      'https://www.rockpapershotgun.com/the-rps-100-reader-edition-2025-your-favourite-games-of-all-time-1'
    ),
    true
  );
  assert.equal(editorial('The second RPS Christmas Cracker 2026'), true);
  assert.equal(
    editorial('Three Xbox Games We\'ve Given Outstanding 10/10 Scores To In 2026'),
    true
  );
  assert.equal(editorial('Pure Xbox Game Of The Year 2026: The Top 10 Based On Your Votes'), true);
  assert.equal(editorial("Siliconera's PC Game of the Year 2026"), true);
  assert.equal(editorial('Genuine question: does anyone really care about DLSS 5 now?'), true);
  assert.equal(editorial('8 Must-Play JRPGs For People With Real-Life Schedules'), true);
  assert.equal(editorial("2026's Weirdest Little Guys in Video Games, Ranked"), true);
  assert.equal(editorial('The Sunday Papers'), true);
  assert.equal(
    editorial("Two First-Party Xbox Games Feature In Digital Foundry's Graphics Of The Year Awards"),
    true
  );
  assert.equal(editorial('Digital Foundry premia gráficos de Halo y Gears of War'), true);
  assert.equal(
    editorial(
      'Does This Man Have the Strangest Job at an XBOX Studio?',
      'https://news.xbox.com/en-us/2026/12/30/blizzard-historian-interview-xbox/'
    ),
    true
  );
  assert.equal(
    editorial('Noticia normal', 'https://news.xbox.com/en-us/2026/12/30/blizzard-historian-interview-xbox/'),
    true
  );
  assert.equal(
    editorial(
      'Seven Original Xbox Games We Hope To See More Of In 2027',
      'https://www.purexbox.com/news/2026/12/seven-original-xbox-games-we-hope-to-see-more-of-in-2027'
    ),
    true
  );
  assert.equal(
    editorial(
      "9 Gaming New Year's Resolutions You Might Actually Keep in 2027",
      'https://www.polygon.com/gaming-new-years-resolutions-2027/'
    ),
    true
  );
  assert.equal(editorial('Los jugadores intentan cumplir sus propósitos de año nuevo'), true);
  assert.equal(editorial("5 Surprising Truths Hiding in Steam's Best-Selling Games of 2026"), true);
  assert.equal(editorial('Procedural Generation: The curous case of the detective game boom'), true);
  assert.equal(
    editorial(
      'EverQuest Legends and WoW: Forever won over this MMO hater by recalling the best parts of MUDs'
    ),
    true
  );
  assert.equal(editorial('Behind Closed Doors: The Unique Personalities of XBOX Studios'), true);
  assert.equal(
    editorial("STALKER 2 Team Teases Its 'Next Chapter' Coming In 2027"),
    false
  );
  assert.equal(
    editorial("Warren Spector's cancelled stealth game goes open source as fate of studio remains unknown"),
    false
  );
  assert.equal(
    editorial(
      'Anti-Piracy Measure Reportedly Morphs Cutesy New Ant Colony Sim Into A Horror Game With Multiple Endings'
    ),
    false
  );
  assert.equal(editorial('El mod Wuber de WoW: Forever ofrece ventajas a donantes'), false);
  assert.equal(
    editorial(
      'El Winterfest de Fortnite ofrece Infinite Hours el 2 de enero',
      'https://www.destructoid.com/fortnite-winterfest-infinite-hours-jan-2-timings-and-perks/'
    ),
    false
  );
  assert.equal(editorial('The Year Of Burnout'), true);
  assert.equal(
    editorial('The Year Of Burnout', 'https://kotaku.com/the-year-of-burnout-2001012953'),
    true
  );
  assert.equal(editorial('Un año de agotamiento para un periodista de videojuegos'), true);
  assert.equal(
    isEditorialContent({
      title: 'The Year Of Burnout',
      summary: 'This year I lost my passion for games and struggled to keep playing'
    }),
    true
  );
  assert.equal(editorial('Burnout Paradise servers shut down'), false);
  assert.equal(editorial('Noticia normal', 'https://www.purexbox.com/features/algo'), true);
  assert.equal(editorial('Noticia normal', 'https://www.pushsquare.com/opinion/algo'), true);
  assert.equal(
    editorial('Noticia normal', 'https://www.polygon.com/wishlister-dec-25/'),
    true
  );
  assert.equal(editorial('GTA 6 wins Game of the Year at The Game Awards'), false);
  assert.equal(editorial('Activision confirms Modern Warfare 4 sales growth'), false);
  assert.equal(editorial('Ananta llega a PS5 y PC el 15 de enero'), false);
  assert.equal(editorial('Brotato suspende el soporte de Steam Workshop por mods maliciosos'), false);
});

test('no bloquea noticias de videojuegos que mencionan hardware de pasada', () => {
  assert.equal(
    commercialBlocked('Medabots Classics Plus ya está disponible para PC en Japón'),
    false
  );
  assert.equal(
    commercialBlocked('Disney anuncia un juego de Mickey Mouse para Switch 2'),
    false
  );
  assert.equal(
    commercialBlocked('El nuevo mando de PS5 llega en tres colores el 12 de enero'),
    false
  );
  assert.equal(
    commercialBlocked(
      "Feature: Oblivion Remastered's Open-Source PC Performance Fix Really Works",
      'Oblivion Remastered debuted with egregious performance issues on PC, including traversal stutter and CPU-limited performance.'
    ),
    false
  );
  assert.equal(commercialBlocked('Review: Hela: Of Mice & Magic (Switch 2)'), false);
  assert.equal(commercialBlocked("PCGamesN's Game of the Year 2026: Our top picks"), false);
  assert.equal(
    commercialBlocked(
      'Mouse Work brings silly co-op mini-games to your Switch',
      'Mouse Work is a Nintendo Switch 2 exclusive that uses the mouse mode feature.'
    ),
    false
  );
  assert.equal(
    commercialBlocked(
      'Final Fantasy VII: Revelation wants a whopping 250GB of SSD space',
      'The game demands a fast SSD and plenty of memory when these companies are making RAM so expensive.'
    ),
    false
  );
  assert.equal(
    commercialBlocked('El próximo RPG de Bethesda necesitará 32 GB de RAM y una RTX 4070'),
    false
  );
  assert.equal(
    commercialBlocked('System requirements for Monster Hunter Wilds: 32 GB de RAM y SSD'),
    false
  );
});

test('bloquea noticias de enlaces, códigos y recompensas gratuitas', () => {
  assert.equal(
    commercialBlocked(
      'Monopoly Go ofrece enlaces gratuitos de dados actualizados',
      'En diciembre de 2026, PCGamesN proporciona enlaces diarios para obtener dados gratuitos y recompensas en Monopoly Go, con 25 dados y un impulso de efectivo disponibles'
    ),
    true
  );
  assert.equal(
    commercialBlocked(
      'Monopoly Go free dice links (December 2026)',
      'Get your free dice and rewards with these daily links.'
    ),
    true
  );
  assert.equal(
    commercialBlocked('Genshin Impact redeem codes', 'New gift codes are available this week.'),
    true
  );
  assert.equal(
    commercialBlocked(
      'Free Bingo Blitz credits (December 2026)',
      'Daily links to claim free credits in Bingo Blitz, updated every day.'
    ),
    true
  );
  assert.equal(
    commercialBlocked(
      'Bingo Blitz ofrece créditos gratuitos diarios',
      'Enlaces diarios para conseguir créditos gratuitos y recompensas en el juego.'
    ),
    true
  );
  assert.equal(
    isBlockedCommercialTopic({
      title: 'Bingo Blitz daily links',
      summary: 'Updated links for the game.',
      link: 'https://www.pcgamesn.com/bingo-blitz/free-credits'
    }),
    true
  );
  assert.equal(
    commercialBlocked('Un juego recibe una actualización gratuita con un nuevo mapa'),
    false
  );
  assert.equal(commercialBlocked('La demo gratuita ya está disponible en Steam'), false);
});

test('bloquea regalos, juegos gratis por tiempo limitado y rebajas', () => {
  assert.equal(
    commercialBlocked(
      'Acemagic ofrece un descuento de 200 dólares en su mini PC Retro 5',
      'El mini PC tiene un descuento de 200 dólares en Amazon y pasa a costar 999,99 dólares.'
    ),
    true
  );
  assert.equal(
    commercialBlocked('Acemagic Retro 5 mini PC is already $200 off at Amazon'),
    true
  );
  assert.equal(commercialBlocked('Una consola portátil rebajada 50 euros de descuento'), true);
  assert.equal(
    commercialBlocked(
      'Steam regala The Holiday Express hasta el 4 de enero de 2027',
      'Disfruta de un simulador de trenes navideño de 2013 gratis en Steam hasta el 4 de enero de 2027, sin necesidad de comprar el juego base Train Simulator Classic'
    ),
    true
  );
  assert.equal(
    commercialBlocked(
      'Epic Games regala un juego misterioso esta semana',
      'Reclama gratis el título hasta el jueves.'
    ),
    true
  );
  assert.equal(
    commercialBlocked('Steam regala un juego de puzles este fin de semana'),
    true
  );
  assert.equal(
    commercialBlocked(
      'Epic Games Store has a new free game to claim',
      'Grab it for free until next Thursday.'
    ),
    true
  );
  assert.equal(
    commercialBlocked(
      'Las rebajas de invierno de Steam ya están activas',
      'Descuentos de hasta el 80% en miles de juegos.'
    ),
    true
  );
  assert.equal(
    commercialBlocked('El juego está gratis en Steam hasta el 10 de enero'),
    true
  );
  assert.equal(
    commercialBlocked('Steam Next Fest anuncia su próxima edición para febrero'),
    false
  );
  assert.equal(
    commercialBlocked('El juego recibe una expansión gratuita con nuevas misiones'),
    false
  );
  assert.equal(
    commercialBlocked('Nuevo juego free-to-play llega a PC el próximo mes'),
    false
  );
  assert.equal(
    commercialBlocked('Xbox Game Pass añade cinco juegos en enero'),
    false
  );
});

test('detecta los requisitos de un juego sin confundirlos con hardware', () => {
  assert.equal(isGameRequirements('Requisitos de PC de GTA 6: 16 GB de RAM y 150 GB de SSD'), true);
  assert.equal(isGameRequirements('Samsung 990 Pro SSD review'), false);
});

test('la línea editorial descarta exclusivas de Nintendo y PlayStation', () => {
  const nintendo = editorialRank({
    title: 'Nintendo anuncia una edición especial de Switch 2 para The Duskbloods',
    summary: 'La consola tendrá un diseño inspirado en el juego y llegará en enero.',
    category: 'Nintendo'
  });
  const playstation = editorialRank({
    title: 'Until Dawn 2 llega en exclusiva a PS5 el próximo mes',
    summary: 'El terrorífico título de Supermassive Games se estrena en la consola de Sony.',
    category: 'PlayStation'
  });
  const laytonReview = editorialRank({
    title: 'Review: Professor Layton and the New World of Steam (PS5)',
    summary: 'El regreso del detective llega por primera vez a una consola de Sony con nuevos puzles.',
    category: 'Reviews'
  });
  const bothConsolesOnly = editorialRank({
    title: 'El juego llega a PS5 y Nintendo Switch 2 en primavera',
    summary: 'La aventura está disponible en las dos consolas y anuncia nuevos modos.',
    category: 'Industry'
  });
  assert.equal(nintendo.deprioritized, true);
  assert.equal(playstation.deprioritized, true);
  assert.equal(laytonReview.deprioritized, true);
  assert.equal(bothConsolesOnly.deprioritized, true);
});

test('descarta una noticia de PlayStation aunque el resumen cite Xbox como comparación', () => {
  const playstationFocused = editorialRank({
    title: 'Sony cree que no necesita acelerar la transición a PS6 todavía',
    summary: 'La PS5 y Xbox Series se lanzaron en 2020 y la compañía prefiere alargar la generación actual.',
    category: 'Industry'
  });
  assert.equal(playstationFocused.deprioritized, true);
});

test('la línea editorial prioriza multiplataforma, Xbox, PC, Steam y requisitos', () => {
  const neutral = editorialRank({
    title: 'Paradox desarrolla Afterworld, un juego postapocalíptico sin juicios',
    summary: 'El estudio anuncia un nuevo proyecto de mundo abierto para los próximos años.',
    category: 'Industry'
  });
  const multiplatform = editorialRank({
    title: 'El RPG llegará a PS5, Xbox Series X|S, Switch 2 y PC en 2027',
    summary: 'El juego de rol se lanza en todas las plataformas con cooperativo para dos jugadores.',
    category: 'Industry'
  });
  const xbox = editorialRank({
    title: 'Xbox añade nuevos juegos a Game Pass este mes',
    summary: 'Los suscriptores del servicio podrán jugar a varios estrenos desde el primer día.',
    category: 'Xbox'
  });
  const steam = editorialRank({
    title: 'Steam mejora la biblioteca familiar con nuevos controles',
    summary: 'La tienda de Valve actualiza su sistema de préstamo de juegos entre cuentas.',
    category: 'PC'
  });
  const requirements = editorialRank({
    title: 'Los requisitos de PC de GTA 6 piden 16 GB de RAM y una RTX 4060',
    summary: 'Rockstar detalla el hardware necesario para mover el juego con fluidez en PC.',
    category: 'Industry'
  });
  assert.equal(multiplatform.deprioritized, false);
  assert.equal(neutral.deprioritized, false);
  assert.ok(multiplatform.score > neutral.score);
  assert.ok(xbox.score > neutral.score);
  assert.ok(steam.score > neutral.score);
  assert.ok(requirements.score > neutral.score);
});

test('la línea editorial permite multiplataforma que también salen en PlayStation o Nintendo', () => {
  const pcAndPlayStation = editorialRank({
    title: 'Ananta llegará a PS5 y PC el 15 de enero',
    summary: 'El RPG de mundo abierto de NetEase confirma su fecha de lanzamiento en ambas plataformas.',
    category: 'Industry'
  });
  const pcAndSwitch = editorialRank({
    title: 'Medabots Classics Plus ya está disponible para PC y Nintendo Switch',
    summary: 'El recopilatorio llega a Steam y a la consola de Nintendo con ocho juegos clásicos.',
    category: 'Industry'
  });
  assert.equal(pcAndPlayStation.deprioritized, false);
  assert.equal(pcAndSwitch.deprioritized, false);
  assert.equal(pcAndPlayStation.hasPC, true);
  assert.equal(pcAndSwitch.hasPC, true);
});

test('nextPublishSlots reparte 4 noticias en las franjas de manana y de tarde', () => {
  // 07:30 en Madrid (CET, UTC+1) -> 08:00, 10:00, 12:00 y 14:00.
  assert.deepEqual(nextPublishSlots(new Date('2026-12-19T06:30:00.000Z'), 4), [
    '2026-12-19T07:00:00.000Z',
    '2026-12-19T09:00:00.000Z',
    '2026-12-19T11:00:00.000Z',
    '2026-12-19T13:00:00.000Z'
  ]);
  // 15:30 en Madrid -> 16:00, 18:00, 20:00 y 22:00.
  assert.deepEqual(nextPublishSlots(new Date('2026-12-19T14:30:00.000Z'), 4), [
    '2026-12-19T15:00:00.000Z',
    '2026-12-19T17:00:00.000Z',
    '2026-12-19T19:00:00.000Z',
    '2026-12-19T21:00:00.000Z'
  ]);
  // Horario de verano (CEST, UTC+2): 07:30 -> 08:00 es 06:00 UTC.
  assert.deepEqual(nextPublishSlots(new Date('2027-07-01T05:30:00.000Z'), 2), [
    '2027-07-01T06:00:00.000Z',
    '2027-07-01T08:00:00.000Z'
  ]);
  // Si se acaban las franjas del dia, continua al dia siguiente.
  assert.deepEqual(nextPublishSlots(new Date('2026-12-19T20:30:00.000Z'), 2), [
    '2026-12-19T21:00:00.000Z',
    '2026-12-20T07:00:00.000Z'
  ]);
  assert.deepEqual(nextPublishSlots(new Date('2026-12-19T06:30:00.000Z'), 0), []);
});

test('duePublishItems devuelve solo las noticias programadas cuya hora ya llego', () => {
  const queue = [
    { slug: 'tercera', publishAt: '2026-12-19T11:00:00.000Z' },
    { slug: 'primera', publishAt: '2026-12-19T07:00:00.000Z' },
    { slug: 'segunda', publishAt: '2026-12-19T09:00:00.000Z' }
  ];
  const due = duePublishItems(queue, new Date('2026-12-19T09:00:30.000Z'));
  assert.deepEqual(due.map((item) => item.slug), ['primera', 'segunda']);
  assert.deepEqual(duePublishItems(queue, new Date('2026-12-19T06:59:00.000Z')), []);
  assert.deepEqual(duePublishItems([], new Date()), []);
});

test('buildPublishQueue ordena, deduplica y descarta entradas invalidas', () => {
  const queue = buildPublishQueue(
    [
      { slug: 'b', publishAt: '2026-12-19T09:00:00.000Z' },
      { slug: 'a', publishAt: '2026-12-19T09:00:00.000Z' },
      { slug: 'b', publishAt: '2026-12-19T09:00:00.000Z' },
      { slug: '', publishAt: '2026-12-19T09:00:00.000Z' },
      { slug: 'c', publishAt: 'no-es-una-fecha' }
    ],
    new Date('2026-12-19T06:30:00.000Z')
  );
  assert.equal(queue.version, 1);
  assert.deepEqual(queue.items, [
    { slug: 'a', publishAt: '2026-12-19T09:00:00.000Z' },
    { slug: 'b', publishAt: '2026-12-19T09:00:00.000Z' }
  ]);
});

test('markArticlePublished pasa el borrador a publicado sin tocar el cuerpo', () => {
  const draft = renderDraft({
    title: 'Titulo de prueba',
    description: 'Descripcion de prueba con datos.',
    date: '2026-12-19T06:30:00.000Z',
    image: 'https://example.com/foto.jpg',
    platforms: ['PC'],
    body: 'Primer parrafo.\n\nSegundo parrafo.',
    draft: true
  });
  const published = markArticlePublished(draft);
  assert.ok(published);
  assert.match(published, /\ndraft: false\n/);
  assert.doesNotMatch(published, /\ndraft: true\n/);
  assert.match(published, /Primer parrafo\.\n\nSegundo parrafo\.\n$/);
  assert.equal(parseFrontmatter(published).draft, false);
  assert.equal(markArticlePublished(published), published);
  assert.equal(markArticlePublished('sin frontmatter'), null);
});

test('markArticlePublished fija la fecha de la franja al publicar', () => {
  const draft = renderDraft({
    title: 'Titulo de prueba',
    description: 'Descripcion de prueba con datos.',
    date: '2026-12-19T06:30:00.000Z',
    image: '',
    platforms: ['PC'],
    body: 'Primer parrafo.\n\nSegundo parrafo.',
    draft: true
  });
  const published = markArticlePublished(draft, '2026-12-19T07:00:00.000Z');
  assert.ok(published);
  assert.match(published, /\ndate: 2026-12-19T07:00:00\.000Z\n/);
  assert.match(published, /\ndraft: false\n/);
  assert.equal(parseFrontmatter(published).date, '2026-12-19T07:00:00.000Z');
  assert.match(published, /Primer parrafo\.\n\nSegundo parrafo\.\n$/);
  assert.equal(markArticlePublished(draft, 'fecha-invalida'), null);
});
