import { Logger } from '@nestjs/common';
import { Money } from '../../domain/money.js';
import { LoggerNotificationGateway } from './logger-notification.gateway.js';

const notice = {
  recipient: {
    customerId: 'customer-1',
    name: 'Maria da Silva',
    email: 'maria@exemplo.com',
  },
  serviceOrderNumber: 42,
};

describe('LoggerNotificationGateway', () => {
  const gateway = new LoggerNotificationGateway();
  let logSpy: ReturnType<typeof vi.spyOn>;

  const loggedMessage = () => logSpy.mock.calls[0]?.[0] as string;

  beforeEach(() => {
    logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('registra a mudança de status, sem o nome nem o e-mail do cliente', async () => {
    await gateway.statusChanged({ ...notice, statusLabel: 'Em diagnóstico' });

    expect(loggedMessage()).toContain('OS nº 42, status "Em diagnóstico"');
    expect(loggedMessage()).toContain('customer-1');
    expect(loggedMessage()).not.toMatch(/Maria|maria@/);
  });

  it('registra o orçamento disponível com o total em reais', async () => {
    await gateway.quoteAvailable({
      ...notice,
      total: Money.fromDecimal(1234.56),
      isAdditionalRepair: false,
    });

    expect(loggedMessage()).toMatch(/OS nº 42, orçamento de R\$\s1\.234,56/);
  });

  it('registra a OS finalizada', async () => {
    await gateway.serviceOrderFinished(notice);

    expect(loggedMessage()).toContain('OS nº 42, finalizada');
  });
});
