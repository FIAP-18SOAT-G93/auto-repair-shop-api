import type { FactoryProvider } from '@nestjs/common';

/** Classe (concreta ou abstrata) usada como token de injeção e que produz um T. */
type Token<T> = abstract new (...args: never[]) => T;

/**
 * Registra no NestJS uma classe da camada de aplicação, que não tem
 * `@Injectable()` porque não depende do framework.
 *
 * As dependências são informadas na ordem do construtor. O tipo de cada token
 * é conferido com o parâmetro correspondente, então trocar a ordem ou esquecer
 * uma dependência é erro de compilação, não de execução.
 *
 */
export function useCaseProvider<T, A extends unknown[]>(
  useCase: new (...args: A) => T,
  dependencies: NoInfer<{ [K in keyof A]: Token<A[K]> }>,
): FactoryProvider<T> {
  return {
    provide: useCase,
    useFactory: (...args: A) => new useCase(...args),
    inject: [...dependencies],
  };
}
