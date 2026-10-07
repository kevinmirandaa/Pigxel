/** Textos de confirmación al eliminar (sin dependencias de React Native). */
export type DeleteKind = 'account' | 'category' | 'subscription' | 'goal' | 'transaction';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface DeleteConfirmation {
  title: string;
  message: string;
}

/**
 * Mensaje de confirmación con el efecto REAL del borrado.
 * · Cuenta: sus movimientos se eliminan también (la base de datos los borra en cascada).
 * · Categoría: sus movimientos se conservan y quedan "Sin categoría".
 * `impact` = número de movimientos afectados (solo cuentas y categorías).
 */
export function deleteConfirmation(
  kind: DeleteKind,
  name: string,
  impact: number = 0,
): DeleteConfirmation {
  const title = `¿Eliminar «${name}»?`;
  const forever = 'Esta acción no se puede deshacer.';
  switch (kind) {
    case 'account':
      return {
        title,
        message:
          impact > 0
            ? `Se eliminarán también ${plural(impact, 'movimiento', 'movimientos')} de esta cuenta y tu saldo total cambiará. ${forever}`
            : `El saldo de esta cuenta dejará de contar en tu saldo total. ${forever}`,
      };
    case 'category':
      return {
        title,
        message:
          impact > 0
            ? `${plural(impact, 'movimiento quedará', 'movimientos quedarán')} sin categoría. Los movimientos no se eliminan. ${forever}`
            : forever,
      };
    case 'subscription':
      return { title, message: `Dejarás de ver su costo y su próxima fecha. ${forever}` };
    case 'transaction':
      return {
        title,
        message: `El saldo de la cuenta y los totales de Actividad se recalcularán sin este movimiento. ${forever}`,
      };
    case 'goal':
      return { title, message: `Perderás el avance registrado de esta meta. ${forever}` };
  }
}
