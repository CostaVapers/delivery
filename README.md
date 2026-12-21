# Costa Vapers

Tienda de pods Vapsolo con recogida en Motril. El cliente llena la cesta, elige lugar, día y hora, y el pedido llega por WhatsApp. No hay pago en la web.

Hecha con Next.js. El panel de administración está en `/admin`.

## Ponerla en marcha en Vercel

1. En Vercel, pulsa **Add New → Project** e importa este repositorio. Vercel reconoce que es Next.js; no hay que tocar nada.
2. Antes de desplegar, en **Environment Variables**, crea `ADMIN_PASSWORD` con la contraseña del panel. Usa una larga.
3. Pulsa **Deploy**. El primer despliegue falla porque aún no hay base de datos; es normal.
4. En el proyecto, entra en **Storage → Create Database → Neon** y conéctala al proyecto. Vercel rellena `DATABASE_URL` solo.
5. En **Deployments**, abre el último despliegue y pulsa **Redeploy**. Las tablas se crean solas al arrancar.

Opcional, avisos de pedidos por Telegram: crea un bot con @BotFather, guarda su token en la variable `TELEGRAM_BOT_TOKEN`, vuelve a desplegar y conecta tu chat desde **Panel → Avisos y ajustes**.

Cada vez que se sube un cambio a la rama `main`, Vercel publica la web nueva sola.

## En un ordenador

```
npm install
ADMIN_PASSWORD=una-contraseña npm run dev
```

Sin `DATABASE_URL` usa una base de datos local en la carpeta `data/`.
