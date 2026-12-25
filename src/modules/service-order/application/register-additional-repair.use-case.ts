import { UnitOfWork } from '../../../shared/application/unit-of-work.js';
import { ServiceOrderNotFoundError } from '../domain/service-order.errors.js';
import { ServiceOrderRepository } from '../domain/service-order.repository.js';
import {
  type PartRequest,
  resolveOrderItems,
  toRequestedParts,
} from './order-items.js';
import { PartStock } from './ports/part-stock.js';
import { ServiceCatalog } from './ports/service-catalog.js';
import { ServiceOrderNotifier } from './service-order-notifier.js';
import {
  type ServiceOrderOutput,
  toServiceOrderOutput,
} from './service-order.output.js';

export interface RegisterAdditionalRepairInput {
  serviceOrderId: string;
  services?: readonly string[];
  parts?: readonly PartRequest[];
}

export class RegisterAdditionalRepairUseCase {
  constructor(
    private readonly orders: ServiceOrderRepository,
    private readonly catalog: ServiceCatalog,
    private readonly stock: PartStock,
    private readonly notifier: ServiceOrderNotifier,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  async execute(
    input: RegisterAdditionalRepairInput,
  ): Promise<ServiceOrderOutput> {
    const { order, events } = await this.unitOfWork.run(async () => {
      const requestedParts = toRequestedParts(input.parts);
      const order = await this.orders.findByIdForUpdate(input.serviceOrderId);
      if (!order) throw new ServiceOrderNotFoundError();
      order.assertAcceptsAdditionalRepair();

      const items = await resolveOrderItems(
        input.services ?? [],
        requestedParts,
        this.catalog,
        this.stock,
      );
      order.registerAdditionalRepair(items, new Date());
      await this.orders.save(order);
      return { order, events: order.pullDomainEvents() };
    });

    await this.notifier.notify(order.customerId, events);
    return toServiceOrderOutput(order);
  }
}
