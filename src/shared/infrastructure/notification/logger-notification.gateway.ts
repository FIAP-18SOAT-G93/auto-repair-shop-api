import { Injectable, Logger } from '@nestjs/common';
import {
  NotificationGateway,
  type QuoteAvailableNotification,
  type ServiceOrderNotification,
  type StatusChangedNotification,
} from '../../application/notification.gateway.js';
import { formatBrl } from './format-brl.js';

@Injectable()
export class LoggerNotificationGateway implements NotificationGateway {
  readonly #logger = new Logger(NotificationGateway.name);

  async statusChanged(notification: StatusChangedNotification): Promise<void> {
    this.log(notification, `status "${notification.statusLabel}"`);
  }

  async quoteAvailable(
    notification: QuoteAvailableNotification,
  ): Promise<void> {
    this.log(
      notification,
      `orçamento de ${formatBrl(notification.total)} aguardando aprovação`,
    );
  }

  async serviceOrderFinished(
    notification: ServiceOrderNotification,
  ): Promise<void> {
    this.log(notification, 'finalizada, veículo pronto para retirada');
  }

  private log(
    { recipient, serviceOrderNumber }: ServiceOrderNotification,
    fact: string,
  ): void {
    this.#logger.log(
      `Aviso ao cliente ${recipient.customerId}: OS nº ${serviceOrderNumber}, ${fact}.`,
    );
  }
}
