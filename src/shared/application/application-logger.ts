/** Registra fatos técnicos da aplicação, como uma falha tolerada. */
export abstract class ApplicationLogger {
  abstract warn(message: string, context: string): void;
}
