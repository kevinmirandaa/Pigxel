# Cambios v1.1.0 · movimiento

Rama `v1.1.0`, creada desde `v1.0.1` (la rama `main` todavía no incluía v1.0.1). Un commit por pieza. Sin cambios de esquema, sin dependencias nuevas (Reanimated 4.5.1, Gesture Handler 2.32 y expo-haptics ya estaban). `GestureHandlerRootView` ya envolvía la app y `babel-preset-expo` incluye el plugin de worklets. Con "reducir movimiento" del sistema (`useReducedMotion`) nada anima.

Los componentes de React Bits (`CodeSlots`, `SwipeRow`, `Shredder`) son web y no se copiaron: se reimplementó su comportamiento.

## 1. Feedback al tocar

- `Pressable` del design-system (el que ya usan botones, píldoras, filas y tarjetas) ahora escala a **0,97** con resorte al presionar (`usePressScale`). Una sola implementación; tamaños y estilos no cambian.
- Resorte: `damping 18 · stiffness 420 · mass 0,6`. El háptico ligero sigue donde ya estaba (`haptic`), no se añadió a más sitios.
- Los toques de la barra de pestañas no escalan (`pressScale={false}`): ya se mueve la gota.

## 2. Barra de pestañas "gota líquida"

- El indicador (cápsula de vidrio) va dentro de un `Animated.View` que se desplaza con resorte (`damping 15 · stiffness 190 · mass 0,8`) y se estira (`scaleX` +12 %, `scaleY` −6 %) según lo que le falta recorrer.
- Arrastrar el dedo por la barra: `Pan` con `activeOffsetX ±8` (el toque simple sigue funcionando); el indicador sigue al dedo, háptico de selección al cruzar de pestaña y al soltar navega a la más cercana.
- Decisión: se anima el contenedor, no el vidrio nativo de iOS 26 (no se puede animar por dentro). Tamaño, posición, `accessibilityRole="tab"` y zonas táctiles sin cambios.
- Lógica pura y probada: `lib/tabDrag.ts`.

## 3. Código de verificación animado (`OtpField`)

- Mismo diseño (casillas, medidas, colores, cursor). `OtpInput` es ahora un alias de `OtpField` con la misma API (`value`, `onChange`, `onComplete`) más `status` y `onErrorAnimationEnd` opcionales.
- Aterrizaje: pulso de escala de la casilla (`damping 12 · stiffness 260 · mass 0,7`) y el dígito entra desde abajo; cascada de 20 ms al pegar. Borrar: el dígito sale con la animación inversa.
- Error: casillas con tinte rojo `#FFE3E3` y dígitos rojos, vibración de error y vaciado de la última a la primera (45 ms por casilla); luego se limpia el código.
- Éxito: franja negra con ✓ sobre las casillas, háptico de éxito y entrada bloqueada; la pantalla avanza 0,8 s después.
- `oneTimeCode`, pegado y teclado numérico como antes.

## 4. Deslizar a la izquierda para eliminar

- `SwipeRow` (Pan + Reanimated): revela un botón rojo "Eliminar" (96 pt). Deslizamiento largo (>55 % del ancho) o lanzado con fuerza pide confirmación; soltar antes del umbral deja la fila abierta o la cierra con resorte (`damping 20 · stiffness 260`). `activeOffsetX ±12` + `failOffsetY ±12`: el scroll vertical no se bloquea.
- Siempre `Alert.alert` nativo: "¿Eliminar «nombre»?" + efecto real + Cancelar / Eliminar. Cancelar devuelve la fila; confirmar la pliega (220 ms) y borra; si falla, vuelve.
- Una sola fila abierta; tocar fuera, hacer scroll o tocar la fila abierta la cierra. Acción de accesibilidad "Eliminar".
- Aplicado en: Agregar › Cuentas, Categorías, Suscripciones, Objetivos y en Ajustes › Categorías, Suscripciones, Objetivos.
- Repositorios: `delete(id)` nuevo en cuentas, categorías, suscripciones y objetivos (interfaz, mock y Supabase) y `countTransactions(id)` en cuentas y categorías. Sin cambios de esquema; RLS impide borrar lo de otro usuario ("No encontramos ese elemento").
- Efecto real investigado en la base de datos y comprobado con `test:delete-flow`:
  - **Cuenta**: `on delete cascade` → se borran sus movimientos y el saldo total cambia. El mensaje avisa "Se eliminarán también N movimientos". Es destructivo pero está definido y avisado, así que se permite.
  - **Categoría**: `on delete set null` (solo `category_id`) → los movimientos se conservan "Sin categoría". El mensaje lo dice.
  - Suscripciones y objetivos: sin dependencias.
- Si no se puede contar el efecto (error de red), no se borra y se avisa.

## Descartado

- **Eliminar movimientos en Actividad:** no hay `delete` de movimientos en los repositorios y habría que decidir el efecto sobre saldos y gráfica; queda **pendiente** para una versión posterior.
- No se mezcló nada con lo "fuera de esta versión" (ver `docs/hoja-de-ruta.md`).

## Correcciones posteriores (v1.1.0-fix)

- **Cierre al eliminar:** el resorte de `SwipeRow` se llamaba desde el gesto (hilo de UI) a través de una función normal; ahora el gesto llama directamente a `settleTo` (marcada `'worklet'`). Cualquier excepción en el hilo de UI cierra Expo Go.
- **`Pressable`:** ya no pasa una función de estilo a un componente animado (perdía el diseño); respeta la opacidad de quien llama; `dim={false}` en la barra de pestañas; la gota sigue el dedo sin resorte por fotograma.
- **Cabecera de pantallas secundarias (`ScreenHeader` detail):** título CENTRADO y pequeño (17, semibold) entre el botón atrás y la acción; el botón y el contenido comparten el mismo margen lateral (36 pt), así tarjetas, botones y títulos quedan alineados y simétricos. Antes: botones a 20 pt y contenido a 36 pt.
- **Pestañas principales:** el título sube (45 → 28 pt) y los botones de vidrio se centran verticalmente con él; márgenes izquierdo/derecho iguales (36 pt). Ajustes usa 36 pt (antes 39) como las demás.
- **Agregar › listas (Cuentas, Categorías, Suscripciones, Objetivos):** sin botón "+" en la cabecera; se agrega desde la fila "+" del menú Agregar o desde el estado vacío. Ajustes › listas mantienen su "+".
- Excluidas: pantallas de autenticación (bienvenida, inicio de sesión, código…), que conservan su diseño de marca.

- **Ajuste final de posiciones:** el botón atrás de las pantallas secundarias sube pegado al área de estado (`layout.navButtonTop` = 0, como la barra de navegación de iOS) y queda en la misma fila y centrado con el título pequeño; su borde izquierdo coincide con el de las tarjetas. La barra de pestañas sube de 28 a 36 pt (`tabBarClearance` 105 → 113).

## Ajuste 4 (v1.1.0)

- **Deslizar para eliminar:** `SwipeRow` ahora usa `ReanimatedSwipeable` de react-native-gesture-handler (sin ningún gesto ni worklet propio) en lugar del gesto a medida que cerraba Expo Go. Deslizar a la izquierda muestra "Eliminar"; tocarlo pide confirmación (alerta nativa); al confirmar la fila se pliega con `LayoutAnimation` y se borra (si falla, vuelve). Ya no hay borrado por deslizamiento largo: siempre se toca el botón y se confirma. Si en el iPhone aún cerrara Expo Go, se retira el deslizar y se sustituye por un menú (mantener pulsado).
- **Títulos secundarios:** 21 pt Bold (antes 17 semibold).
- **Margen lateral único de 20 pt** (antes 36) para contenido, botón atrás, "+" y títulos de pestañas, cerca del borde como en los ajustes de iOS 26; `OTP_EXTRA_INSET` pasa a 22 para que el bloque del código conserve su ancho.

## Ajuste 5 (v1.1.0)

- **Margen lateral:** vuelve a 36 pt (decisión del cliente: tarjetas y campos no tan pegados al borde). El botón atrás, el "+" y los títulos comparten ese mismo margen, así quedan alineados con las tarjetas de abajo. Espacio entre cabecera y contenido unificado a 24 pt en todas las pantallas secundarias.
- **Agregar solo crea:** cada fila del menú abre su formulario (la fila entera es el botón; el "+" es indicativo). Se eliminan las listas `add/accounts-list`, `categories-list`, `subscriptions-list` y `goals-list`.
- **Ajustes › Finanzas:** nueva pantalla **Cuentas** (`settings/accounts`). Cuentas, Categorías, Suscripciones y Objetivos usan la misma pantalla (`ManageListScreen`): descripción mínima, tarjetas separadas 12 pt, "+" en la cabecera.
- **Eliminar:** deslizar a la izquierda (confirmación nativa) en esas cuatro pantallas, en la pantalla principal (cuentas, recientes, suscripciones, objetivos) y en Actividad (movimientos). Eliminar un movimiento recalcula el saldo de su cuenta: el saldo es una vista (`account_balances` = inicial + movimientos), sin cambios de esquema. Probado contra la base real (`test:delete-flow`, incluido que otro usuario no puede borrar mis movimientos).
- **Barra de pestañas:** sin háptico. La gota ahora se amplía al tocar (lente de Liquid Glass: crece ~16 % en ancho y ~12 % en alto), salta bajo el dedo, se estira al moverse y vuelve con un resorte flojo (rebote). Va como hermana de la cápsula de vidrio para poder crecer fuera de sus bordes.
