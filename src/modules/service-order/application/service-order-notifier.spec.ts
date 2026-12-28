import { Money } from '../../../shared/domain/money.js';
import {
  QuoteApproved,
  QuoteGenerated,
  ServiceOrderFinished,
  ServiceOrderStatusChanged,
} from '../domain/service-order.events.js';
import { ServiceOrder } from '../domain/service-order.js';
import type { ServiceOrderStatus } from '../domain/service-order-status.js';
import { TrackingCode } from '../domain/tracking-code.js';
import {
  FakeApplicationLogger,
  FakeCustomerDirectory,
  FakeNotificationGateway,
  ImmediateUnitOfWork,
} from '../testing/fakes.js';
import { ServiceOrderNotifier } from './service-order-notifier.js';

const now = new Date('2026-10-29T10:00:00Z');

const order = ServiceOrder.open(
  {
    number: 42,
    trackingCode: TrackingCode.parse('K7QM-4XPA'),
    customerId: 'customer-1',
    vehicleId: 'vehicle-1',
  },
  now,
);

const recipient = {
  customerId: 'customer-1',
  name: 'Maria da Silva',
  email: 'maria@exemplo.com',
};

const changedTo = (status: ServiceOrderStatus) =>
  new ServiceOrderStatusChanged(order.id, status, now);

const quoteGenerated = (version: number) =>
  new QuoteGenerated(order.id, version, Money.fromDecimal(389.7), now);

function setup() {
  const gateway = new FakeNotificationGateway();
  const directory = new FakeCustomerDirectory();
  const unitOfWork = new ImmediateUnitOfWork();
  const logger = new FakeApplicationLogger();
  directory.contacts.set('customer-1', {
    name: recipient.name,
    email: recipient.email,
  });
  return {
    gateway,
    directory,
    unitOfWork,
    logger,
    notifier: new ServiceOrderNotifier(gateway, directory, unitOfWork, logger),
  };
}

describe('ServiceOrderNotifier', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each<[ServiceOrderStatus, string]>([
    ['RECEIVED', 'Recebida'],
    ['IN_DIAGNOSIS', 'Em diagnóstico'],
    ['IN_EXECUTION', 'Em execução'],
    ['DELIVERED', 'Entregue'],
  ])(
    'avisa a mudança para %s com o nome em português',
    async (status, label) => {
      const { gateway, notifier, unitOfWork } = setup();

      await unitOfWork.run(async () =>
        notifier.notifyAfterCommit(order, [changedTo(status)]),
      );

      expect(gateway.statusChanges).toEqual([
        { recipient, serviceOrderNumber: 42, statusLabel: label },
      ]);
    },
  );

  it('avisa que a OS foi finalizada', async () => {
    const { gateway, notifier, unitOfWork } = setup();

    await unitOfWork.run(async () =>
      notifier.notifyAfterCommit(order, [
        changedTo('FINISHED'),
        new ServiceOrderFinished(order.id, now),
      ]),
    );

    expect(gateway.ordersFinished).toEqual([
      { recipient, serviceOrderNumber: 42 },
    ]);
    expect(gateway.statusChanges).toHaveLength(0);
  });

  it.each([
    [1, false],
    [2, true],
  ])(
    'o orçamento da versão %i gera um aviso só, com o total',
    async (version, isAdditionalRepair) => {
      const { gateway, notifier, unitOfWork } = setup();

      await unitOfWork.run(async () =>
        notifier.notifyAfterCommit(order, [
          changedTo('AWAITING_APPROVAL'),
          quoteGenerated(version),
        ]),
      );

      expect(gateway.quotesAvailable).toHaveLength(1);
      expect(gateway.quotesAvailable[0]).toMatchObject({
        recipient,
        serviceOrderNumber: 42,
        isAdditionalRepair,
      });
      expect(gateway.quotesAvailable[0]?.total.cents).toBe(38970);
      expect(gateway.statusChanges).toHaveLength(0);
    },
  );

  it('não avisa sobre eventos que não mudam o status', async () => {
    const { gateway, notifier, unitOfWork } = setup();

    await unitOfWork.run(async () =>
      notifier.notifyAfterCommit(order, [new QuoteApproved(order.id, 1, now)]),
    );

    expect(gateway.statusChanges).toHaveLength(0);
  });

  it('só avisa depois que a transação termina', async () => {
    const { gateway, notifier, unitOfWork } = setup();

    await unitOfWork.run(async () => {
      notifier.notifyAfterCommit(order, [changedTo('IN_DIAGNOSIS')]);
      await Promise.resolve();
      expect(gateway.statusChanges).toHaveLength(0);
    });

    expect(gateway.statusChanges).toHaveLength(1);
  });

  it('uma falha no canal é registrada e não impede os próximos avisos', async () => {
    const { gateway, logger, notifier, unitOfWork } = setup();
    vi.spyOn(gateway, 'quoteAvailable').mockRejectedValueOnce(
      new Error('canal fora do ar'),
    );

    await expect(
      unitOfWork.run(async () =>
        notifier.notifyAfterCommit(order, [
          quoteGenerated(1),
          changedTo('FINISHED'),
        ]),
      ),
    ).resolves.toBeUndefined();

    expect(gateway.ordersFinished).toHaveLength(1);
    expect(logger.warnings).toEqual([
      {
        message: expect.stringContaining('canal fora do ar'),
        context: 'ServiceOrderNotifier',
      },
    ]);
  });

  it('uma falha ao buscar o contato do cliente também não chega a quem mudou a OS', async () => {
    const { directory, logger, notifier, unitOfWork } = setup();
    directory.contacts.clear();

    await unitOfWork.run(async () =>
      notifier.notifyAfterCommit(order, [changedTo('DELIVERED')]),
    );

    expect(logger.warnings).toHaveLength(1);
  });
});
