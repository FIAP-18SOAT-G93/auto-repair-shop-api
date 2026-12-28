import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Role } from '../src/modules/auth/domain/role.js';
import { generateCpf } from '../src/modules/customer/testing/document-generator.js';
import { generatePlate } from '../src/modules/customer/testing/plate-generator.js';
import { PrismaTransactionHost } from '../src/shared/infrastructure/database/prisma-transaction-host.js';
import { removeHelperUsers, tokenFor } from './helpers/auth.js';
import { emailsTo } from './helpers/mailpit.js';

interface OrderBody {
  id: string;
  number: number;
  customerId: string;
  vehicleId: string;
}

describe('Avisos por e-mail (e2e)', () => {
  let app: INestApplication<App>;
  let attendant: string;
  let mechanic: string;
  let manager: string;
  let serviceId: string;
  const orders: OrderBody[] = [];

  const api = () => request(app.getHttpServer());
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const newAddress = () => `${randomUUID()}@e2e.test`;

  async function open(email: string): Promise<OrderBody> {
    const response = await api()
      .post('/service-orders')
      .set(auth(attendant))
      .send({
        customer: { document: generateCpf(), name: 'Maria E2E', email },
        vehicle: {
          plate: generatePlate(),
          brand: 'Fiat',
          model: 'Uno',
          year: 2015,
        },
        services: [serviceId],
      })
      .expect(201);
    const order = response.body as OrderBody;
    orders.push(order);
    return order;
  }

  const act = (token: string, order: OrderBody, action: string, body = {}) =>
    api()
      .post(`/service-orders/${order.id}/${action}`)
      .set(auth(token))
      .send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();

    attendant = await tokenFor(app, Role.ATTENDANT);
    mechanic = await tokenFor(app, Role.MECHANIC);
    manager = await tokenFor(app, Role.MANAGER);

    const service = await api()
      .post('/services')
      .set(auth(manager))
      .send({
        name: `Serviço E-mail E2E ${randomUUID()}`,
        price: 180,
        estimatedMinutes: 60,
      })
      .expect(201);
    serviceId = service.body.id as string;
  });

  afterAll(async () => {
    const client = app?.get(PrismaTransactionHost).client;
    const idsOf = (key: 'id' | 'vehicleId' | 'customerId') => ({
      id: { in: orders.map((order) => order[key]) },
    });
    await client?.serviceOrder.deleteMany({ where: idsOf('id') });
    await client?.vehicle.deleteMany({ where: idsOf('vehicleId') });
    await client?.customer.deleteMany({ where: idsOf('customerId') });
    await client?.service.deleteMany({ where: { id: serviceId } });
    if (app) await removeHelperUsers(app);
    await app?.close();
  });

  it('o cliente recebe um e-mail a cada mudança de status', async () => {
    const address = newAddress();
    const order = await open(address);
    await act(mechanic, order, 'start-diagnosis').expect(200);
    await act(mechanic, order, 'conclude-diagnosis').expect(200);
    await act(attendant, order, 'approve-quote', { version: 1 }).expect(200);
    await act(mechanic, order, 'finish').expect(200);
    await act(attendant, order, 'deliver').expect(200);

    const emails = await emailsTo(address);

    expect(emails.map((email) => email.subject)).toEqual([
      `OS nº ${order.number}: Recebida`,
      `OS nº ${order.number}: Em diagnóstico`,
      `OS nº ${order.number}: Orçamento aguardando a sua aprovação`,
      `OS nº ${order.number}: Em execução`,
      `OS nº ${order.number}: Finalizada`,
      `OS nº ${order.number}: Entregue`,
    ]);
    expect(emails[2]?.text).toMatch(/R\$\s180,00/);
  });

  it('uma mudança recusada não gera e-mail', async () => {
    const address = newAddress();
    const order = await open(address);

    await act(mechanic, order, 'finish').expect(409);

    expect(await emailsTo(address)).toHaveLength(1);
  });
});
