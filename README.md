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

El flujo Generar borradores de noticias lee el feed de GameBeeper, elige noticias nuevas y crea archivos en src/content/news con draft: true. Nunca publica: los borradores se revisan y se publican desde /admin/.

- Horario: 07:05 y 19:05 (hora de España en invierno; en verano una hora más, porque GitHub usa UTC). Los 5 minutos de margen evitan la hora punta de GitHub.
- Cantidad: 5 borradores por tanda. Se puede lanzar a mano desde Actions con otro número.
- Proveedor de IA: Cloudflare Workers AI, con el modelo @cf/meta/llama-3.3-70b-instruct-fp8-fast por defecto.
- Criterios: sin duplicados, variedad de fuentes y categorías, descarte de devlogs, guías, ofertas, eSports y contenido no gaming (bolsa, demandas, cómics o adaptaciones), y solo hechos presentes en el artículo original o en el extracto.
- Calidad: descarga el artículo original para extraer datos concretos; si la web no lo permite, usa el extracto. Exige cuatro párrafos y entre 1.100 y 1.500 caracteres, rechaza titulares genéricos y elimina frases de relleno.
- Atribución: la caja de fuente de la ficha se rellena con sourceName y sourceUrl; el cuerpo no repite el enlace.
- Registro: scripts/processed-news.json guarda las URLs y los títulos ya tratados para no repetirlos. scripts/last-run.json resume la última ejecución (creados y candidatas omitidas con su motivo).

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
