/**
 * Executa um trabalho de forma atômica. Ou todas as gravações feitas dentro
 * dele são confirmadas, ou nenhuma é. Se lançar um erro, tudo é desfeito.
 */
export abstract class UnitOfWork {
  abstract run<T>(work: () => Promise<T>): Promise<T>;

  /**
   * Agenda, de dentro de `run()`, um efeito que não pode ser desfeito, como o
   * envio de um e-mail. Ele só acontece depois que a transação mais externa é
   * confirmada, e é descartado se ela for desfeita.
   *
   * A ação trata as próprias falhas: as gravações já foram confirmadas.
   */
  abstract afterCommit(action: () => Promise<void>): void;
}
