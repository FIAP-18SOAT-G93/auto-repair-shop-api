import { UnitOfWork } from '../../../shared/application/unit-of-work.js';
import { ServiceOrderNotFoundError } from '../domain/service-order.errors.js';
import { ServiceOrderRepository } from '../domain/service-order.repository.js';
import { ServiceOrderNotifier } from './service-order-notifier.js';
import {
  type ServiceOrderOutput,
  toServiceOrderOutput,
} from './service-order.output.js';

export class ConcludeDiagnosisUseCase {
  constructor(
    private readonly orders: ServiceOrderRepository,
    private readonly notifier: ServiceOrderNotifier,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  execute(serviceOrderId: string): Promise<ServiceOrderOutput> {
    return this.unitOfWork.run(async () => {
      const order = await this.orders.findByIdForUpdate(serviceOrderId);
      if (!order) throw new ServiceOrderNotFoundError();

      order.concludeDiagnosis(new Date());
      await this.orders.save(order);
      this.notifier.notifyAfterCommit(order, order.pullDomainEvents());
      return toServiceOrderOutput(order);
    });
  }
}
