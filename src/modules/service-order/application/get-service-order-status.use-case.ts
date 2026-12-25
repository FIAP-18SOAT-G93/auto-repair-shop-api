import { ServiceOrderRepository } from '../domain/service-order.repository.js';
import { orderVisibleTo } from './order-visible-to.js';
import {
  type ServiceOrderStatusOutput,
  toServiceOrderStatus,
} from './service-order.output.js';

export class GetServiceOrderStatusUseCase {
  constructor(private readonly orders: ServiceOrderRepository) {}

  async execute(
    id: string,
    ownerId?: string,
  ): Promise<ServiceOrderStatusOutput> {
    const order = orderVisibleTo(await this.orders.findById(id), ownerId);
    return toServiceOrderStatus(order);
  }
}
