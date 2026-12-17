# Datos locales (v2.0.0)

Todo vive en el teléfono. No hay servidor ni sincronización.

## Bases de datos (SQLite)

- `pigxel-auth.db`: usuarios de este teléfono (correo, nombre, sal y hash de la contraseña) y la sesión abierta.
- `pigxel-local-<usuario>.db`: perfil, ajustes, cuentas, categorías, movimientos, suscripciones y objetivos.
  Claves foráneas activas: borrar una cuenta borra sus movimientos; borrar una categoría los deja "Sin categoría".

Esquemas y migraciones: `src/data/local/schema.ts`. Al registrarse se crean el perfil, los ajustes y 8 categorías.

## Contraseña

Se guarda como SHA-256 con sal, repetido. **No se puede recuperar**: no hay servidor que la restablezca. Protege el
acceso desde la app, pero la base de datos no está cifrada.

## Exportar e importar (Ajustes › Privacidad)

- **Exportar copia:** archivo JSON con todos los datos del usuario (sin contraseña).
- **Importar copia:** se valida el archivo completo y luego reemplaza los datos, todo o nada.
- **Descargar movimientos:** Excel.

Desinstalar la app borra los datos. La copia automática de Android está desactivada (`allowBackup: false`).
