import { ServiceOrderStatus as DatabaseStatus } from '../../../generated/prisma/enums.js';
import { LISTING_PRIORITY } from '../domain/service-order-status.js';

describe('PrismaServiceOrderRepository', () => {
  it('a ordem do enum no banco, de trás para frente, segue a prioridade da listagem', () => {
    const descending = Object.values(DatabaseStatus)
      .reverse()
      .filter((status) => LISTING_PRIORITY.includes(status));

    expect(descending).toEqual(LISTING_PRIORITY);
  });
});
