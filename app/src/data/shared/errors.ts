/** Error cuyo mensaje ya es apto para mostrar al usuario. */
export class FriendlyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FriendlyError';
  }
}
