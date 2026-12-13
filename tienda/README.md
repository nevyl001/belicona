# Tienda Oficial Belicona

La preview remota usa PostgreSQL persistente, archivos en la misma base y el buzón `/preview/correo`.
Para que la activación y el seguimiento lleguen a Gmail, configura `RESEND_API_KEY` y un remitente verificado en `RESEND_FROM`.

Aplicación independiente en `tienda/`. El `/shop` del sitio principal no cambia.

## Arranque local

1. PostgreSQL en `127.0.0.1:54329` y Mailpit en SMTP `1025`, bandeja `http://127.0.0.1:8025`.
2. `cd tienda && npm install && npm run dev`
3. Tienda: http://localhost:3010
4. Panel: http://localhost:3010/admin

## Autorizar propietario

```bash
cd tienda
npm run authorize-owner -- --email tu@correo.com
```

Luego en `/admin` elige **Activar mi acceso**, abre el correo y crea la contraseña.

## Primer artículo

1. `/admin/productos`: crea el artículo con foto. Queda en borrador.
2. `/admin/inventario`: registra la entrada de latas o piezas.
3. Crea presentaciones de 6, 12 y 24, actívalas y publica el artículo.
4. `/admin/cobertura`: captura un CP activo con tarifa.

## Pedido

1. El cliente compra como invitado.
2. En `/admin/pedidos` abre el folio y pega el enlace HTTPS de Clip.
3. El cliente paga y sube el comprobante.
4. Compara el cobro en Clip, registra la referencia y confirma el pago.
5. Captura repartidor y guía, y marca el pedido como enviado.
