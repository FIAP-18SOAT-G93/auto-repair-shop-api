import { Logger } from '@nestjs/common';
import {
  NotificationGateway,
  type QuoteAvailableNotification,
  type ServiceOrderNotification,
  type StatusChangedNotification,
} from '../../application/notification.gateway.js';
import { formatBrl } from './format-brl.js';

export interface EmailMessage {
  from: string;
  to: { name: string; address: string };
  subject: string;
  text: string;
}

export interface EmailTransport {
  sendMail(message: EmailMessage): Promise<unknown>;
}

export class SmtpNotificationGateway implements NotificationGateway {
  readonly #logger = new Logger(NotificationGateway.name);

  constructor(
    private readonly transport: EmailTransport,
    private readonly from: string,
  ) {}

  statusChanged(notification: StatusChangedNotification): Promise<void> {
    const { serviceOrderNumber, statusLabel } = notification;
    return this.send(notification, statusLabel, [
      `O status da sua ordem de serviço nº ${serviceOrderNumber} agora é: ${statusLabel}.`,
    ]);
  }

  quoteAvailable(notification: QuoteAvailableNotification): Promise<void> {
    const { serviceOrderNumber, total, isAdditionalRepair } = notification;
    const quote = isAdditionalRepair
      ? 'O orçamento do reparo adicional'
      : 'O orçamento';
    return this.send(notification, 'Orçamento aguardando a sua aprovação', [
      `${quote} da ordem de serviço nº ${serviceOrderNumber} está pronto, no valor de ${formatBrl(total)}.`,
      'Para aprovar ou recusar, use o aplicativo da oficina ou fale com o atendimento.',
    ]);
  }

  serviceOrderFinished(notification: ServiceOrderNotification): Promise<void> {
    return this.send(notification, 'Finalizada', [
      `A sua ordem de serviço nº ${notification.serviceOrderNumber} foi finalizada e o veículo já pode ser retirado.`,
    ]);
  }

  private async send(
    { recipient, serviceOrderNumber }: ServiceOrderNotification,
    subject: string,
    paragraphs: string[],
  ): Promise<void> {
    if (!recipient.email) {
      this.#logger.log(
        `Cliente ${recipient.customerId} sem e-mail: aviso da OS nº ${serviceOrderNumber} não enviado.`,
      );
      return;
    }
    await this.transport.sendMail({
      from: this.from,
      to: { name: recipient.name, address: recipient.email },
      subject: `OS nº ${serviceOrderNumber}: ${subject}`,
      text: [
        `Olá, ${recipient.name}!`,
        ...paragraphs,
        'Esta é uma mensagem automática da oficina.',
      ].join('\n\n'),
    });
  }
}
