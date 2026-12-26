import { randomUUID } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { UnitOfWork } from '../../../shared/application/unit-of-work.js';
import { Money } from '../../../shared/domain/money.js';
import { Quantity } from '../../../shared/domain/quantity.js';
import { validateEnv } from '../../../shared/infrastructure/config/env.validation.js';
import { PrismaModule } from '../../../shared/infrastructure/database/prisma.module.js';
import { PrismaTransactionHost } from '../../../shared/infrastructure/database/prisma-transaction-host.js';
import { LISTING_PRIORITY } from '../domain/service-order-status.js';
import { VehicleHasOpenServiceOrderError } from '../domain/service-order.errors.js';
import { ServiceOrder } from '../domain/service-order.js';
import { TrackingCode } from '../domain/tracking-code.js';
import { PrismaServiceOrderRepository } from './prisma-service-order.repository.js';

describe('PrismaServiceOrderRepository (integração)', () => {
  let moduleRef: TestingModule;
  let orders: PrismaServiceOrderRepository;
  let host: PrismaTransactionHost;
  const orderIds: string[] = [];

  const at = (time: string) => new Date(`2026-10-28T${time}:00Z`);

  async function newOrder(
    vehicleId = randomUUID(),
    customerId = randomUUID(),
    openedAt = at('08:00'),
  ): Promise<ServiceOrder> {
    const order = ServiceOrder.open(
      {
        number: await orders.nextNumber(),
        trackingCode: TrackingCode.generate(),
        customerId,
        vehicleId,
      },
      openedAt,
    );
    orderIds.push(order.id);
    return order;
  }

  function progressToExecution(order: ServiceOrder): void {
    order.startDiagnosis(at('09:00'));
    order.addService({
      serviceId: randomUUID(),
      name: 'Alinhamento',
      price: Money.fromDecimal(89.9),
    });
    order.addPart({
      partId: randomUUID(),
      name: 'Pastilha de freio dianteira',
      unitPrice: Money.fromDecimal(149.9),
      quantity: Quantity.of(2),
    });
    order.concludeDiagnosis(at('10:00'));
    order.approve(1, at('11:00'));
  }

  function deliver(order: ServiceOrder): void {
    progressToExecution(order);
    order.finish(at('13:00'));
    order.deliver(at('15:00'));
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        PrismaModule,
      ],
      providers: [PrismaServiceOrderRepository],
    }).compile();
    await moduleRef.init();

    orders = moduleRef.get(PrismaServiceOrderRepository);
    host = moduleRef.get(PrismaTransactionHost);
  });

  afterAll(async () => {
    await host?.client.serviceOrder.deleteMany({
      where: { id: { in: orderIds } },
    });
    await moduleRef?.close();
  });

  it('gera números de OS crescentes', async () => {
    const first = await orders.nextNumber();
    const second = await orders.nextNumber();

    expect(second).toBeGreaterThan(first);
  });

  it('grava e lê a OS com itens, orçamento e histórico', async () => {
    const order = await newOrder();
    progressToExecution(order);

    await orders.save(order);
    const found = await orders.findById(order.id);

    expect(found?.number).toBe(order.number);
    expect(found?.status).toBe('IN_EXECUTION');
    expect(found?.serviceItems[0]?.name).toBe('Alinhamento');
    expect(found?.partItems[0]?.total.cents).toBe(29980);
    expect(found?.currentQuote?.decision).toBe('APPROVED');
    expect(found?.currentQuote?.total.toDecimal()).toBe(389.7);
    expect(found?.history.entries.map((change) => change.to)).toEqual([
      'RECEIVED',
      'IN_DIAGNOSIS',
      'AWAITING_APPROVAL',
      'IN_EXECUTION',
    ]);
    expect(found?.pullDomainEvents()).toHaveLength(0);
  });

  it('salvar de novo substitui os filhos, sem duplicar', async () => {
    const order = await newOrder();
    await orders.save(order);

    progressToExecution(order);
    await orders.save(order);
    await orders.save(order);

    const found = await orders.findById(order.id);
    expect(found?.serviceItems).toHaveLength(1);
    expect(found?.quotes).toHaveLength(1);
    expect(found?.history.entries).toHaveLength(4);
  });

  it('lê a OS travando a linha dentro de uma transação', async () => {
    const order = await newOrder();
    await orders.save(order);

    const locked = await moduleRef
      .get(UnitOfWork)
      .run(() => orders.findByIdForUpdate(order.id));

    expect(locked?.id).toBe(order.id);
  });

  it('responde null para id inexistente', async () => {
    expect(await orders.findById(randomUUID())).toBeNull();
  });

  it('encontra a OS pelo código de acompanhamento', async () => {
    const order = await newOrder();
    await orders.save(order);

    const found = await orders.findByTrackingCode(order.trackingCode);

    expect(found?.id).toBe(order.id);
    expect(found?.trackingCode.equals(order.trackingCode)).toBe(true);
    expect(await orders.findByTrackingCode(TrackingCode.generate())).toBeNull();
  });

  describe('uma OS aberta por veículo', () => {
    it('recusa abrir uma segunda OS para o mesmo veículo', async () => {
      const vehicleId = randomUUID();
      await orders.save(await newOrder(vehicleId));

      await expect(orders.save(await newOrder(vehicleId))).rejects.toThrow(
        VehicleHasOpenServiceOrderError,
      );
    });

    it('libera uma nova OS depois da entrega do veículo', async () => {
      const vehicleId = randomUUID();
      const delivered = await newOrder(vehicleId);
      deliver(delivered);
      await orders.save(delivered);

      const next = await newOrder(vehicleId);
      await orders.save(next);

      expect((await orders.findOpenByVehicle(vehicleId))?.id).toBe(next.id);
    });
  });

  describe('listagem', () => {
    it('ordena pela prioridade do status e, dentro dele, da OS aberta há mais tempo', async () => {
      const customerId = randomUUID();
      const received = await newOrder(randomUUID(), customerId, at('08:00'));
      const inExecution = await newOrder(randomUUID(), customerId);
      progressToExecution(inExecution);
      const receivedEarlier = await newOrder(
        randomUUID(),
        customerId,
        at('07:00'),
      );
      const delivered = await newOrder(randomUUID(), customerId);
      deliver(delivered);
      for (const order of [received, inExecution, receivedEarlier, delivered]) {
        await orders.save(order);
      }
      await orders.save(await newOrder());

      const page = await orders.list(
        { customerId, statuses: LISTING_PRIORITY },
        1,
        10,
      );

      expect(page.total).toBe(3);
      expect(page.items.map((order) => order.id)).toEqual([
        inExecution.id,
        receivedEarlier.id,
        received.id,
      ]);
      expect(page.items[0]?.serviceItems).toHaveLength(1);
    });

    it('filtra pelos status pedidos', async () => {
      const customerId = randomUUID();
      const delivered = await newOrder(randomUUID(), customerId);
      deliver(delivered);
      await orders.save(delivered);
      await orders.save(await newOrder(randomUUID(), customerId));

      const page = await orders.list(
        { customerId, statuses: ['DELIVERED'] },
        1,
        10,
      );

      expect(page.items.map((order) => order.id)).toEqual([delivered.id]);
    });

    it('pagina mantendo o total', async () => {
      const customerId = randomUUID();
      for (let i = 0; i < 3; i++) {
        await orders.save(await newOrder(randomUUID(), customerId));
      }

      const secondPage = await orders.list(
        { customerId, statuses: LISTING_PRIORITY },
        2,
        2,
      );

      expect(secondPage.total).toBe(3);
      expect(secondPage.items).toHaveLength(1);
    });

    it('filtra pela abertura, com o início incluído e o fim excluído', async () => {
      const customerId = randomUUID();
      const opened = async (iso: string) => {
        const order = await newOrder(randomUUID(), customerId, new Date(iso));
        await orders.save(order);
        return order;
      };
      const atStart = await opened('2026-10-01T00:00:00Z');
      const inside = await opened('2026-10-15T12:00:00Z');
      await opened('2026-11-01T00:00:00Z');

      const october = await orders.list(
        {
          customerId,
          statuses: LISTING_PRIORITY,
          openedFrom: new Date('2026-10-01T00:00:00Z'),
          openedBefore: new Date('2026-11-01T00:00:00Z'),
        },
        1,
        10,
      );

      expect(october.items.map((order) => order.id)).toEqual([
        atStart.id,
        inside.id,
      ]);
    });
  });

  it('lista as OS finalizadas e entregues, sem as que estão em andamento', async () => {
    const inExecution = await newOrder();
    progressToExecution(inExecution);
    const finished = await newOrder();
    progressToExecution(finished);
    finished.finish(at('13:00'));
    const delivered = await newOrder();
    deliver(delivered);
    for (const order of [inExecution, finished, delivered]) {
      await orders.save(order);
    }

    const ids = (await orders.listFinished()).map((order) => order.id);

    expect(ids).toEqual(expect.arrayContaining([finished.id, delivered.id]));
    expect(ids).not.toContain(inExecution.id);
  });

  it('responde se o cliente tem OS aberta', async () => {
    const customerId = randomUUID();
    const order = await newOrder(randomUUID(), customerId);
    await orders.save(order);

    expect(await orders.existsOpenForCustomer(customerId)).toBe(true);
    expect(await orders.existsOpenForCustomer(randomUUID())).toBe(false);

    deliver(order);
    await orders.save(order);
    expect(await orders.existsOpenForCustomer(customerId)).toBe(false);
  });
});
