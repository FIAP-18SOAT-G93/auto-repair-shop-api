import type { Money } from '../domain/money.js';

export interface NotificationRecipient {
  customerId: string;
  name: string;
  email: string | null;
}

export interface ServiceOrderNotification {
  recipient: NotificationRecipient;
  serviceOrderNumber: number;
}

export interface QuoteAvailableNotification extends ServiceOrderNotification {
  total: Money;
  isAdditionalRepair: boolean;
}

export interface StatusChangedNotification extends ServiceOrderNotification {
  statusLabel: string;
}

/** Avisa o cliente sobre fatos da OS. */
export abstract class NotificationGateway {
  abstract statusChanged(
    notification: StatusChangedNotification,
  ): Promise<void>;
  abstract quoteAvailable(
    notification: QuoteAvailableNotification,
  ): Promise<void>;
  abstract serviceOrderFinished(
    notification: ServiceOrderNotification,
  ): Promise<void>;
}
