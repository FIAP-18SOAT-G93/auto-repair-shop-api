import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { generateCpf } from '../../src/modules/customer/testing/document-generator.js';
import { generatePlate } from '../../src/modules/customer/testing/plate-generator.js';
import { PrismaTransactionHost } from '../../src/shared/infrastructure/database/prisma-transaction-host.js';

export interface RegisteredCustomer {
  id: string;
  document: string;
}

/** O que a abertura da OS pede para identificar o cliente e o veículo. */
export interface RegisteredVehicle {
  customerDocument: string;
  vehiclePlate: string;
}

const customerIds: string[] = [];

export async function registerCustomer(
  app: INestApplication<App>,
  token: string,
  email?: string,
): Promise<RegisteredCustomer> {
  const document = generateCpf();
  const response = await request(app.getHttpServer())
    .post('/customers')
    .auth(token, { type: 'bearer' })
    .send({ document, name: 'Cliente E2E', email })
    .expect(201);
  const id = response.body.id as string;
  customerIds.push(id);
  return { id, document };
}

/** Cadastra um veículo. Sem o dono informado, cadastra um cliente novo. */
export async function registerVehicle(
  app: INestApplication<App>,
  token: string,
  customer?: RegisteredCustomer,
): Promise<RegisteredVehicle> {
  const owner = customer ?? (await registerCustomer(app, token));
  const plate = generatePlate();
  await request(app.getHttpServer())
    .post('/vehicles')
    .auth(token, { type: 'bearer' })
    .send({
      customerId: owner.id,
      plate,
      brand: 'Fiat',
      model: 'Uno',
      year: 2015,
    })
    .expect(201);
  return { customerDocument: owner.document, vehiclePlate: plate };
}

/** Apaga os clientes e os veículos criados aqui. As OS deles saem antes. */
export async function removeHelperCustomers(
  app: INestApplication<App>,
): Promise<void> {
  const { client } = app.get(PrismaTransactionHost);
  await client.vehicle.deleteMany({
    where: { customerId: { in: customerIds } },
  });
  await client.customer.deleteMany({ where: { id: { in: customerIds } } });
}
