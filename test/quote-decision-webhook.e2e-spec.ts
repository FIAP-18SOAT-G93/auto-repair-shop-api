import { createHmac, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Role } from '../src/modules/auth/domain/role.js';
import { generateCpf } from '../src/modules/customer/testing/document-generator.js';
import { generatePlate } from '../src/modules/customer/testing/plate-generator.js';
import { PrismaTransactionHost } from '../src/shared/infrastructure/database/prisma-transaction-host.js';
import { removeHelperUsers, tokenFor } from './helpers/auth.js';

interface OrderBody {
  id: string;
  customerId: string;
  vehicleId: string;
  status: string;
  quotes: { decision: string | null; rejectionReason: string | null }[];
  history: { to: string }[];
}

interface Delivery {
  secret?: string;
  sentAt?: number;
  headers?: Record<string, string>;
}

const nowInSeconds = () => Math.floor(Date.now() / 1000);

describe('Webhook de decisão do orçamento (e2e)', () => {
  let app: INestApplication<App>;
  let webhookSecret: string;
  let attendant: string;
  let mechanic: string;
  let manager: string;
  let partId: string;
  const eventIds: string[] = [];
  const orderIds: string[] = [];
  const customerIds: string[] = [];
  const vehicleIds: string[] = [];

  const api = () => request(app.getHttpServer());
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  function newEventId(): string {
    const eventId = `evt-e2e-${randomUUID()}`;
    eventIds.push(eventId);
    return eventId;
  }

  /** Assina e envia como o sistema externo faria. */
  function deliver(
    event: Record<string, unknown>,
    { secret = webhookSecret, sentAt = nowInSeconds(), headers }: Delivery = {},
  ) {
    // Com recuo de propósito: a assinatura vale para os bytes enviados, não
    // para o JSON convertido e montado de novo.
    const body = JSON.stringify(event, null, 2);
    const signature = createHmac('sha256', secret)
      .update(`${sentAt}.${body}`)
      .digest('hex');
    return api()
      .post('/webhooks/quote-decisions')
      .set(
        headers ?? {
          'X-Webhook-Timestamp': String(sentAt),
          'X-Webhook-Signature': `sha256=${signature}`,
        },
      )
      .set('Content-Type', 'application/json')
      .send(body);
  }

  async function orderAwaitingApproval(): Promise<OrderBody> {
    const opened = await api()
      .post('/service-orders')
      .set(auth(attendant))
      .send({
        customer: { document: generateCpf(), name: 'Cliente Webhook E2E' },
        vehicle: {
          plate: generatePlate(),
          brand: 'Fiat',
          model: 'Uno',
          year: 2015,
        },
        parts: [{ partId, quantity: 2 }],
      })
      .expect(201);
    const order = opened.body as OrderBody;
    orderIds.push(order.id);
    customerIds.push(order.customerId);
    vehicleIds.push(order.vehicleId);

    for (const action of ['start-diagnosis', 'conclude-diagnosis']) {
      await api()
        .post(`/service-orders/${order.id}/${action}`)
        .set(auth(mechanic))
        .expect(200);
    }
    return order;
  }

  const approvalOf = (order: OrderBody) => ({
    eventId: newEventId(),
    serviceOrderId: order.id,
    version: 1,
    decision: 'APPROVED',
  });

  const orderNow = async ({ id }: OrderBody) =>
    (await api().get(`/service-orders/${id}`).set(auth(attendant)).expect(200))
      .body as OrderBody;

  const stock = async () =>
    (await api().get(`/parts/${partId}`).set(auth(manager)).expect(200)).body
      .quantity as number;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    await app.listen(0);
    webhookSecret = app
      .get(ConfigService)
      .getOrThrow<string>('QUOTE_WEBHOOK_SECRET');

    attendant = await tokenFor(app, Role.ATTENDANT);
    mechanic = await tokenFor(app, Role.MECHANIC);
    manager = await tokenFor(app, Role.MANAGER);

    const part = await api()
      .post('/parts')
      .set(auth(manager))
      .send({
        name: `Peça Webhook E2E ${randomUUID()}`,
        type: 'PART',
        price: 149.9,
        quantity: 50,
      })
      .expect(201);
    partId = part.body.id as string;
  });

  afterAll(async () => {
    const client = app?.get(PrismaTransactionHost).client;
    await client?.processedExternalEvent.deleteMany({
      where: { eventId: { in: eventIds } },
    });
    await client?.serviceOrder.deleteMany({ where: { id: { in: orderIds } } });
    await client?.vehicle.deleteMany({ where: { id: { in: vehicleIds } } });
    await client?.customer.deleteMany({ where: { id: { in: customerIds } } });
    await client?.part.deleteMany({ where: { id: partId } });
    if (app) await removeHelperUsers(app);
    await app?.close();
  });

  describe('decisão', () => {
    it('a aprovação leva a OS para Em execução, sem JWT', async () => {
      const order = await orderAwaitingApproval();

      await deliver(approvalOf(order)).expect(204);

      expect((await orderNow(order)).status).toBe('IN_EXECUTION');
    });

    it('a rejeição guarda o motivo e devolve as peças ao estoque', async () => {
      const before = await stock();
      const order = await orderAwaitingApproval();

      await deliver({
        ...approvalOf(order),
        decision: 'REJECTED',
        reason: 'Preço acima da média da região',
      }).expect(204);

      const rejected = await orderNow(order);
      expect(rejected.status).toBe('FINISHED');
      expect(rejected.quotes[0]?.rejectionReason).toBe(
        'Preço acima da média da região',
      );
      expect(await stock()).toBe(before);
    });
  });

  describe('evento repetido', () => {
    it('responde o mesmo 204, sem decidir nem estornar de novo', async () => {
      const before = await stock();
      const order = await orderAwaitingApproval();
      const event = { ...approvalOf(order), decision: 'REJECTED' };

      await deliver(event).expect(204);
      await deliver(event).expect(204);

      expect(await stock()).toBe(before);
    });

    it('dois envios ao mesmo tempo decidem uma vez só', async () => {
      const order = await orderAwaitingApproval();
      const event = approvalOf(order);

      const responses = await Promise.all([deliver(event), deliver(event)]);

      expect(responses.map((response) => response.status)).toEqual([204, 204]);
      const approvals = (await orderNow(order)).history.filter(
        (change) => change.to === 'IN_EXECUTION',
      );
      expect(approvals).toHaveLength(1);
    });

    it('um evento recusado não fica registrado e pode ser reenviado', async () => {
      const order = await orderAwaitingApproval();
      const event = approvalOf(order);

      await deliver({ ...event, version: 2 }).expect(409);
      expect((await orderNow(order)).status).toBe('AWAITING_APPROVAL');

      await deliver(event).expect(204);
      expect((await orderNow(order)).status).toBe('IN_EXECUTION');
    });
  });

  describe('assinatura', () => {
    it.each<[string, Delivery]>([
      ['sem os headers', { headers: {} }],
      ['com outro segredo', { secret: 'outro-segredo' }],
      ['enviada há mais de 5 minutos', { sentAt: nowInSeconds() - 3600 }],
    ])('responde 401 para a requisição %s', async (_case, delivery) => {
      const order = await orderAwaitingApproval();

      await deliver(approvalOf(order), delivery).expect(401);

      expect((await orderNow(order)).status).toBe('AWAITING_APPROVAL');
    });

    it('é conferida antes do corpo: sem ela, um corpo inválido responde 401', async () => {
      await deliver({ decision: 'MAYBE' }, { headers: {} }).expect(401);
    });

    it('o token da equipe não substitui a assinatura', async () => {
      const order = await orderAwaitingApproval();

      await deliver(approvalOf(order), { headers: auth(manager) }).expect(401);
    });
  });

  describe('corpo assinado, mas inválido', () => {
    const validEvent = {
      eventId: 'evt-e2e-invalido',
      serviceOrderId: randomUUID(),
      version: 1,
      decision: 'APPROVED',
    };

    it.each<[string, Record<string, unknown>]>([
      ['sem eventId', { eventId: undefined }],
      ['eventId vazio', { eventId: '' }],
      ['serviceOrderId que não é UUID', { serviceOrderId: '42' }],
      ['decisão desconhecida', { decision: 'MAYBE' }],
      ['versão zero', { version: 0 }],
    ])('responde 400 para %s', async (_case, change) => {
      await deliver({ ...validEvent, ...change }).expect(400);
    });

    it('responde 404 para OS inexistente', async () => {
      await deliver(validEvent).expect(404);
    });
  });
});
