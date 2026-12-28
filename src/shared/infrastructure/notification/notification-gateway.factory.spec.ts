import type { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.validation.js';
import { LoggerNotificationGateway } from './logger-notification.gateway.js';
import { createNotificationGateway } from './notification-gateway.factory.js';
import { SmtpNotificationGateway } from './smtp-notification.gateway.js';

const configWith = (env: Partial<Env>) =>
  ({ get: (key: keyof Env) => env[key] }) as unknown as ConfigService<
    Env,
    true
  >;

describe('createNotificationGateway', () => {
  it('sem servidor SMTP, os avisos ficam só no log', () => {
    expect(createNotificationGateway(configWith({}))).toBeInstanceOf(
      LoggerNotificationGateway,
    );
  });

  it('com servidor SMTP, os avisos vão por e-mail', () => {
    const gateway = createNotificationGateway(
      configWith({
        SMTP_HOST: 'localhost',
        SMTP_PORT: 1025,
        MAIL_FROM: 'Oficina <oficina@exemplo.com>',
      }),
    );

    expect(gateway).toBeInstanceOf(SmtpNotificationGateway);
  });
});
