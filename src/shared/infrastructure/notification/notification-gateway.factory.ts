import type { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import type { NotificationGateway } from '../../application/notification.gateway.js';
import type { Env } from '../config/env.validation.js';
import { LoggerNotificationGateway } from './logger-notification.gateway.js';
import { SmtpNotificationGateway } from './smtp-notification.gateway.js';

const IMPLICIT_TLS_PORT = 465;

// Quem mudou o status espera o envio. O padrão do Nodemailer é de até 2 minutos
// para conectar e 10 de inatividade.
const TIMEOUT_MS = 5_000;

/** Envia por e-mail quando há um servidor SMTP configurado. Se não, só registra em log. */
export function createNotificationGateway(
  config: ConfigService<Env, true>,
): NotificationGateway {
  const host = config.get('SMTP_HOST', { infer: true });
  const from = config.get('MAIL_FROM', { infer: true });
  if (!host || !from) return new LoggerNotificationGateway();

  const port = config.get('SMTP_PORT', { infer: true });
  const user = config.get('SMTP_USER', { infer: true });
  const pass = config.get('SMTP_PASSWORD', { infer: true });
  const transport = createTransport({
    host,
    port,
    secure: port === IMPLICIT_TLS_PORT,
    auth: user && pass ? { user, pass } : undefined,
    // A senha nunca trafega sem criptografia.
    requireTLS: Boolean(user),
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
  return new SmtpNotificationGateway(transport, from);
}
