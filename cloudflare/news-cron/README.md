# Disparador de noticias (Cloudflare Worker)

GitHub no registra ejecuciones `schedule` en este repositorio (se comprobó con
un workflow de prueba cada 5 minutos: nunca se disparó). Por eso las tandas de
noticias las lanza este Worker, que sí es fiable: su Cron Trigger corre cada 5
minutos y llama a la API de GitHub cuando toca una franja de España.

Franjas: 07:00, 08:30, 10:00, 11:30, 13:00, 15:00, 16:30, 18:00, 19:30 y 21:00
(hora de España). El Worker calcula `Europe/Madrid`, así que el cambio horario
no requiere tocar nada.

Cada disparo llama a `workflow_dispatch` con `count=1` y `publish=true`: se
genera **una** noticia y se publica. El despliegue de la web lo hace el workflow
`Publicar NexoX`, que escucha el final de `Generar noticias`.

## 1. Crear el token de GitHub

1. GitHub → Settings → Developer settings → Personal access tokens →
   **Fine-grained tokens** → Generate new token.
2. Repository access: **Only select repositories** → `WaPeR/NexoX-lab`.
3. Permissions → Repository permissions → **Actions: Read and write**.
4. Genera el token y guárdalo. Solo se muestra una vez.

## 2. Desplegar el Worker

### Opción A: desde el panel de Cloudflare

1. Cloudflare → Workers & Pages → Create → Worker.
2. Nombre: `nexox-news-cron`. Pega el contenido de `worker.js`.
3. Settings → Variables and Secrets → Add secret:
   - Nombre: `GITHUB_TOKEN`
   - Valor: el token del paso 1.
4. Settings → Triggers → Cron Triggers → Add:
   - `*/5 * * * *`
5. Deploy.

### Opción B: con Wrangler

```bash
cd cloudflare/news-cron
npx wrangler deploy
npx wrangler secret put GITHUB_TOKEN
```

Wrangler pedirá el token en el segundo comando.

## 3. Comprobar

- Abre la URL del Worker: debe devolver la hora de Madrid, si está en franja y
  la fecha de la última ejecución.
- Para lanzar una tanda a mano, usa GitHub → Actions → **Generar noticias** →
  Run workflow (marca Publicar). El Worker no expone ningún disparo por URL.
- En GitHub → Actions debe aparecer una ejecución de **Generar noticias** con
  evento `workflow_dispatch` en cada franja.

## Variables

| Nombre         | Dónde        | Para qué                          |
| -------------- | ------------ | --------------------------------- |
| `GITHUB_TOKEN` | Worker       | Lanzar el workflow por la API     |