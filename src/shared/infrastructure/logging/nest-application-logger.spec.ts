import { Logger } from '@nestjs/common';
import { NestApplicationLogger } from './nest-application-logger.js';

describe('NestApplicationLogger', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('registra o aviso no logger do NestJS com o contexto', () => {
    const warnSpy = vi.spyOn(Logger, 'warn').mockImplementation(() => {});

    const logger = new NestApplicationLogger();

    logger.warn('canal fora do ar', 'ServiceOrderNotifier');

    expect(warnSpy).toHaveBeenCalledWith(
      'canal fora do ar',
      'ServiceOrderNotifier',
    );
  });
});
