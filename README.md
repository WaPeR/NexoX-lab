# NexoX

Blog de videojuegos con Astro, Decap CMS y GitHub Pages.

- Web: https://nexox.eu/
- Editor: https://nexox.eu/admin/
- RSS: https://nexox.eu/rss.xml
- Repositorio activo: WaPeR/NexoX-lab, rama main. El nombre interno no cambia el nombre público del blog.

## Publicación

Decap guarda los cambios en este repositorio y el flujo Publicar NexoX construye y publica la web. El flujo no importa contenido del original ni tiene permiso de escritura sobre los archivos del repositorio. El mismo flujo valida las propuestas de cambio: las pull requests ejecutan las pruebas y la compilación sin desplegar.

Instalación local: npm ci. Desarrollo: npm run dev. Pruebas: npm test. Construcción: npm run build.

En Settings > Pages deben estar seleccionados GitHub Actions y el dominio nexox.eu. Activar Enforce HTTPS cuando el certificado esté disponible. Los DNS y la verificación del dominio se gestionan aparte del código.

## Rutas e imágenes

La web se publica en la raíz del dominio, sin base /NexoX-lab/. Las imágenes nuevas se guardan en public/images/uploads y se publican como /images/uploads.

La función withBase normaliza las rutas antiguas de las portadas. Para conservar las imágenes referenciadas por artículos existentes y las previsualizaciones del editor sin reescribir los textos, el despliegue también publica una copia de dist/images bajo /NexoX-lab/images. Esta compatibilidad duplica los recursos gráficos en el artefacto publicado, no en el repositorio. No es una redirección de páginas antiguas.

## OAuth

Decap conserva el Worker https://nexox-lab-oauth.nexox.workers.dev, con auth_endpoint: auth.

Redirect URI de la aplicación OAuth: https://nexox-lab-oauth.nexox.workers.dev/callback?provider=github

GITHUB_OAUTH_ID y GITHUB_OAUTH_SECRET se configuran en Cloudflare; nunca en el repositorio. Comprobar el inicio de sesión desde el dominio nuevo después de desplegar.

## Automatización de noticias

El flujo Generar noticias lee el feed de GameBeeper, elige noticias nuevas y crea archivos en src/content/news. Las tandas automáticas se publican directamente (draft: false); las ejecuciones manuales crean borradores (draft: true) salvo que marques la casilla Publicar.

- Horario: una noticia cada 1,5 h, de 07:00 a 13:00 y de 15:00 a 21:00 (hora de España), 10 al día. **No usa el cron de GitHub**, porque en este repositorio no dispara ninguna ejecución: lo lanza el Worker de `cloudflare/news-cron/`, que calcula la hora de Madrid y llama al workflow por la API. Ver su README para desplegarlo.
- Cantidad: 1 noticia por tanda automática. Se puede lanzar a mano desde Actions indicando cuántas y si publicar.
- Despliegue: los commits que crea el workflow usan `GITHUB_TOKEN`, y GitHub no lanza `on: push` para ellos. Por eso `Publicar NexoX` también escucha `workflow_run` de Generar noticias y despliega al terminar.
- Proveedor de IA: Cloudflare Workers AI, con el modelo @cf/meta/llama-3.3-70b-instruct-fp8-fast por defecto.
- Idioma: todo se redacta en español de España, incluidos titular y resumen. Solo se mantienen en su idioma original los nombres propios de juegos, empresas, plataformas y productos.
- Criterios: descarta duplicados por URL y titulares casi idénticos, y exige variedad de fuentes y categorías. Quedan fuera devlogs, guías, ofertas, regalos, encuestas, cotilleos, gadgets, memorias HBM, investigación sobre IA, ciberseguridad, eSports y contenido no gaming (bolsa, demandas, cómics o adaptaciones). Solo se usan hechos presentes en el artículo original o en el extracto.
- Duplicados del mismo suceso: si una pieza comparte suficientes términos de título y resumen con otra publicada en las últimas 48 horas, aunque venga de otro medio y con otro titular, se guarda como borrador y se registra un aviso en la ejecución.
- Calidad: descarga el artículo original para extraer datos concretos; si la web no lo permite, usa el extracto. Exige cuatro párrafos y entre 1.100 y 1.500 caracteres, titulares de 60 a 85 caracteres (mínimo 50, máximo 100) y resúmenes de 120 a 170 (mínimo 100, máximo 220), rechaza titulares genéricos, frases cortadas y elimina frases de relleno.
- Atribución: la caja de fuente de la ficha se rellena con sourceName y sourceUrl; el cuerpo no repite el enlace.
- Registro: scripts/processed-news.json guarda las URLs y los títulos ya tratados para no repetirlos. scripts/last-run.json resume la última ejecución (creados, duplicados y candidatas omitidas con su motivo).

### Configuración

En Settings > Secrets and variables > Actions hay que crear dos secretos:

- CLOUDFLARE_ACCOUNT_ID
- CLOUDFLARE_API_TOKEN, con permiso de Workers AI

Opcionalmente, en la pestaña Variables, CF_AI_MODEL permite cambiar de modelo sin tocar el código.

Para probar sin llamar a la IA ni escribir archivos:

- node scripts/generate-news-drafts.mjs --dry-run

Las noticias generadas usan una imagen del feed cuando es real. Antes de publicarlas conviene revisar el texto, las plataformas detectadas y sustituir la portada por una imagen propia o autorizada.

## Conservación del original

WaPeR/NexoX y Netlify no se modifican ni se sincronizan con este repositorio. SOURCE.json y scripts/bootstrap.py se conservan como referencia histórica de la importación inicial; el flujo de producción ya no ejecuta el importador.

Las páginas públicas no incluyen el noindex de pruebas. El panel de administración mantiene noindex,nofollow. Esto no es control de acceso: los borradores almacenados en el repositorio público siguen siendo consultables en GitHub.

## Validación del lanzamiento

Comprobar Actions, HTTPS, portada, artículos, imágenes antiguas y nuevas, vídeos, favicon, RSS e inicio de sesión y publicación desde Decap. La presencia de estos archivos no confirma por sí sola un despliegue correcto.
