# Compilar e instalar

La app no usa servidor ni claves. Identificador `com.kevinmiranda.pigxel`, versión `2.0.0`.

## Android

APK con EAS Build (perfil `preview` de `eas.json`):

```bash
npx eas-cli build -p android --profile preview
```

## iPhone (en pausa)

No hay nada generado; la configuración se conserva. Para retomarlo: Modo de desarrollador en el iPhone, Apple ID en
Xcode y `npm run ios:iphone`. Con cuenta gratis caduca cada 7 días. No aceptar "Update to recommended settings" en
Xcode (rompe la compilación). `plugins/` corrige las rutas con espacios y quita el permiso de push.
