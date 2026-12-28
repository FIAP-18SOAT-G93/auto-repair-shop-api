import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationGateway } from '../../application/notification.gateway.js';
import { createNotificationGateway } from './notification-gateway.factory.js';

@Module({
  providers: [
    {
      provide: NotificationGateway,
      useFactory: createNotificationGateway,
      inject: [ConfigService],
    },
  ],
  exports: [NotificationGateway],
})
export class NotificationModule {}
