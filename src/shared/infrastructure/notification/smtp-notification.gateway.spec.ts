import { Logger } from '@nestjs/common';
import { Money } from '../../domain/money.js';
import {
  type EmailMessage,
  SmtpNotificationGateway,
} from './smtp-notification.gateway.js';

const notice = {
  recipient: {
    customerId: 'customer-1',
    name: 'Maria da Silva',
    email: 'maria@exemplo.com',
  },
  serviceOrderNumber: 42,
};

function setup() {
  const sent: EmailMessage[] = [];
  const transport = {
    sendMail: vi.fn(async (message: EmailMessage) => {
      sent.push(message);
    }),
  };
  const gateway = new SmtpNotificationGateway(
    transport,
    'Oficina <oficina@exemplo.com>',
  );
  return { sent, transport, gateway };
}

describe('SmtpNotificationGateway', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('envia o novo status ao e-mail do cliente, com o número da OS', async () => {
    const { sent, gateway } = setup();

    await gateway.statusChanged({ ...notice, statusLabel: 'Em diagnóstico' });

    expect(sent).toEqual([
      {
        from: 'Oficina <oficina@exemplo.com>',
        to: { name: 'Maria da Silva', address: 'maria@exemplo.com' },
        subject: 'OS nº 42: Em diagnóstico',
        text: expect.stringContaining(
          'O status da sua ordem de serviço nº 42 agora é: Em diagnóstico.',
        ),
      },
    ]);
    expect(sent[0]?.text).toContain('Olá, Maria da Silva!');
  });

  it('envia o orçamento com o total em reais e como decidir', async () => {
    const { sent, gateway } = setup();

    await gateway.quoteAvailable({
      ...notice,
      total: Money.fromDecimal(1234.56),
      isAdditionalRepair: false,
    });

    expect(sent[0]?.subject).toBe(
      'OS nº 42: Orçamento aguardando a sua aprovação',
    );
    expect(sent[0]?.text).toMatch(/R\$\s1\.234,56/);
    expect(sent[0]?.text).toContain('Para aprovar ou recusar');
    expect(sent[0]?.text).not.toContain('reparo adicional');
  });

  it('diz quando o orçamento é só o do reparo adicional', async () => {
    const { sent, gateway } = setup();

    await gateway.quoteAvailable({
      ...notice,
      total: Money.fromDecimal(212),
      isAdditionalRepair: true,
    });

    expect(sent[0]?.text).toContain('O orçamento do reparo adicional');
  });

  it('avisa que o veículo pode ser retirado quando a OS é finalizada', async () => {
    const { sent, gateway } = setup();

    await gateway.serviceOrderFinished(notice);

    expect(sent[0]?.subject).toBe('OS nº 42: Finalizada');
    expect(sent[0]?.text).toContain('já pode ser retirado');
  });

  it('cliente sem e-mail: registra em log e não envia', async () => {
    const { transport, gateway } = setup();
    const logSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => {});

    await gateway.serviceOrderFinished({
      ...notice,
      recipient: { ...notice.recipient, email: null },
    });

    expect(transport.sendMail).not.toHaveBeenCalled();
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining('customer-1 sem e-mail'),
    );
  });

  it('propaga a falha do envio para quem chamou', async () => {
    const { transport, gateway } = setup();
    transport.sendMail.mockRejectedValueOnce(new Error('servidor fora do ar'));

    await expect(gateway.serviceOrderFinished(notice)).rejects.toThrow(
      'servidor fora do ar',
    );
  });
});
