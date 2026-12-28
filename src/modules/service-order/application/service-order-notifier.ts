import { ApplicationLogger } from '../../../shared/application/application-logger.js';
import {
  NotificationGateway,
  type ServiceOrderNotification,
} from '../../../shared/application/notification.gateway.js';
import { UnitOfWork } from '../../../shared/application/unit-of-work.js';
import type { DomainEvent } from '../../../shared/domain/domain-event.js';
import {
  STATUS_LABELS,
  ServiceOrderStatus,
} from '../domain/service-order-status.js';
import {
  QuoteGenerated,
  ServiceOrderStatusChanged,
} from '../domain/service-order.events.js';
import type { ServiceOrder } from '../domain/service-order.js';
import { CustomerDirectory } from './ports/customer-directory.js';

export class ServiceOrderNotifier {
  constructor(
    private readonly gateway: NotificationGateway,
    private readonly directory: CustomerDirectory,
    private readonly unitOfWork: UnitOfWork,
    private readonly logger: ApplicationLogger,
  ) {}

  notifyAfterCommit(order: ServiceOrder, events: readonly DomainEvent[]): void {
    this.unitOfWork.afterCommit(() => this.notify(order, events));
  }

  private async notify(
    order: ServiceOrder,
    events: readonly DomainEvent[],
  ): Promise<void> {
    for (const event of events) {
      try {
        await this.dispatch(order, event);
      } catch (error) {
        this.logger.warn(
          `Falha ao notificar o cliente ${order.customerId} sobre ${event.eventName} da OS ${order.id}: ${String(error)}`,
          ServiceOrderNotifier.name,
        );
      }
    }
  }

  private async dispatch(
    order: ServiceOrder,
    event: DomainEvent,
  ): Promise<void> {
    if (event instanceof QuoteGenerated) {
      await this.gateway.quoteAvailable({
        ...(await this.notificationFor(order)),
        total: event.total,
        isAdditionalRepair: event.version > 1,
      });
    }
    if (event instanceof ServiceOrderStatusChanged) {
      await this.notifyStatus(order, event.status);
    }
  }

  private async notifyStatus(
    order: ServiceOrder,
    status: ServiceOrderStatus,
  ): Promise<void> {
    if (status === ServiceOrderStatus.AWAITING_APPROVAL) return;

    const notification = await this.notificationFor(order);
    if (status === ServiceOrderStatus.FINISHED) {
      await this.gateway.serviceOrderFinished(notification);
      return;
    }
    await this.gateway.statusChanged({
      ...notification,
      statusLabel: STATUS_LABELS[status],
    });
  }

  private async notificationFor(
    order: ServiceOrder,
  ): Promise<ServiceOrderNotification> {
    const { name, email } = await this.directory.getContact(order.customerId);
    return {
      recipient: { customerId: order.customerId, name, email },
      serviceOrderNumber: order.number,
    };
  }
}
