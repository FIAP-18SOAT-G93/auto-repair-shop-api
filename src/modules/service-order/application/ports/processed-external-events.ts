export abstract class ProcessedExternalEvents {
  /** Registra o evento. Devolve `false` se ele já tinha sido registrado. */
  abstract register(eventId: string): Promise<boolean>;
}
