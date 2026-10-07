# Cambios v1.3.0 · avisos reales (suscripciones y objetivos) y "Abonar"

Sin cambios de esquema (usa `subscriptions.next_charge_at` y `goals.current_amount`). Las columnas `notify_limit`, `notify_activity` y `notify_news` siguen en la base de datos, pero la app ya no las lee ni las escribe.

## Preferencias

`NotificationPrefs` = `{ subscriptions, goals, email }`. Se eliminaron Límite, Actividad y Novedades del modelo, mapeos, mock, pantalla y pruebas. `email` sigue viviendo en Ajustes › Correo electrónico.

## Avisos locales (`features/notifications`)

- `expo-notifications` (instalado con `npx expo install`). Solo avisos LOCALES programados; no hay push remoto (no funciona en Expo Go).
- `native.ts`: permiso (`requestNotificationPermission`, solo al encender un interruptor), programación a las **9:00 del día de cobro** de cada suscripción ACTIVA (`sub-<id>`; título "Hoy se cobra «Nombre»", cuerpo con costo y plan), cancelación de los anteriores y de los apagados, y aviso inmediato al cruzar un umbral de objetivo. Todo envuelto en `try/catch`: si el entorno no lo soporta, la bandeja interna sigue funcionando.
- `NotificationSync` (en `AppProviders`, solo con sesión) reprograma al abrir la app, al volver a ella (AppState), y cuando cambian suscripciones o el interruptor; cancela todo al cerrar sesión.
- iOS conserva máx. 64 avisos pendientes: se programan como mucho 50 (los más próximos).
- Limitaciones en Expo Go: los avisos locales funcionan en iOS; no hay push remoto; si una suscripción venció y la hora ya pasó, no se programa nada (la bandeja interna la muestra con "Pagar").

## Bandeja (`/notifications`)

Lista DERIVADA (`buildInbox`, sin guardar nada): suscripciones activas que vencen hoy o están vencidas (con "Pagar") y objetivos cuyo mayor umbral (50/75/90/100 %) aún no se vio. Al salir de la pantalla los umbrales quedan vistos (registro local por usuario en AsyncStorage: `pigxel.notifications.<userId>`, con `announced` y `seen`). La campana de Cuentas pasa de `bell` a `bell-dot` con punto negro mientras haya avisos pendientes.

## Pagar suscripción

"Pagar" abre `add/expense` con nombre, costo y emoji precargados, **obliga a elegir la cuenta** y al guardar (1) crea el gasto (rebaja el saldo como cualquier gasto) y (2) llama a `subscriptions.markPaid(id)`, que avanza la próxima fecha: semanal +7 d, mensual +1 mes (31 ene → 28/29 feb), anual +1 año, y sigue avanzando si estaba muy atrasada (`lib/planPeriod › nextChargeAfterPayment`). Si el gasto se crea pero `markPaid` falla, se avisa con un mensaje claro.

## Primer cobro (adición necesaria)

Para poder probar y para registrar suscripciones ya vigentes, `Nueva suscripción` tiene "Primer cobro": **Según plan** (por defecto, igual que antes), **Hoy** o **Mañana** (`firstChargeAt`, opcional en el repositorio).

## Abonar

Tocar un objetivo (Cuentas › Objetivos y Ajustes › Objetivos) abre "Abonar a «Nombre»". `goals.contribute(id, amount)`: entero > 0, nunca supera la meta; **no mueve dinero de ninguna cuenta** (registro manual). Tras abonar se evalúan los umbrales: si cruzó uno nuevo (el mayor, sin repetir) se dispara el aviso local y se registra como avisado.

## Pruebas

Unitarias (fechas por plan incl. fin de mes y bisiesto, umbrales, bandeja, avisos, registro local, abonos) y `npm run test:notifications-flow` (repositorios reales: pagar avanza un mes, abonos con tope y mínimo, mensajes claros, el abono no toca cuentas).
