import { Module } from '@nestjs/common';
import { ApplicationLogger } from '../../shared/application/application-logger.js';
import { NotificationGateway } from '../../shared/application/notification.gateway.js';
import { UnitOfWork } from '../../shared/application/unit-of-work.js';
import { PrismaModule } from '../../shared/infrastructure/database/prisma.module.js';
import { useCaseProvider } from '../../shared/infrastructure/di/use-case.provider.js';
import { LoggingModule } from '../../shared/infrastructure/logging/logging.module.js';
import { NotificationModule } from '../../shared/infrastructure/notification/notification.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { CustomerModule } from '../customer/customer.module.js';
import { AddPartToOrderUseCase } from './application/add-part-to-order.use-case.js';
import { AddServiceToOrderUseCase } from './application/add-service-to-order.use-case.js';
import { ApproveQuoteUseCase } from './application/approve-quote.use-case.js';
import { AverageExecutionTimeQuery } from './application/average-execution-time.query.js';
import { ConcludeDiagnosisUseCase } from './application/conclude-diagnosis.use-case.js';
import { DeliverServiceOrderUseCase } from './application/deliver-service-order.use-case.js';
import { FinishServiceOrderUseCase } from './application/finish-service-order.use-case.js';
import { GetServiceOrderStatusUseCase } from './application/get-service-order-status.use-case.js';
import { GetServiceOrderUseCase } from './application/get-service-order.use-case.js';
import { ListServiceOrdersUseCase } from './application/list-service-orders.use-case.js';
import { OpenServiceOrderUseCase } from './application/open-service-order.use-case.js';
import { CustomerDirectory } from './application/ports/customer-directory.js';
import { PartStock } from './application/ports/part-stock.js';
import { ProcessedExternalEvents } from './application/ports/processed-external-events.js';
import { ServiceCatalog } from './application/ports/service-catalog.js';
import { ReceiveQuoteDecisionUseCase } from './application/receive-quote-decision.use-case.js';
import { RegisterAdditionalRepairUseCase } from './application/register-additional-repair.use-case.js';
import { RejectQuoteUseCase } from './application/reject-quote.use-case.js';
import { ServiceOrderNotifier } from './application/service-order-notifier.js';
import { StartDiagnosisUseCase } from './application/start-diagnosis.use-case.js';
import { VerifyCustomerAccessUseCase } from './application/verify-customer-access.use-case.js';
import { ServiceOrderRepository } from './domain/service-order.repository.js';
import { CustomerModuleDirectory } from './infrastructure/customer-directory.adapter.js';
import { CatalogModulePartStock } from './infrastructure/part-stock.adapter.js';
import { PrismaProcessedExternalEvents } from './infrastructure/prisma-processed-external-events.js';
import { CatalogModuleServiceCatalog } from './infrastructure/service-catalog.adapter.js';
import { CustomerServiceOrdersController } from './presentation/customer-service-orders.controller.js';
import { MetricsController } from './presentation/metrics.controller.js';
import { QuoteDecisionWebhookController } from './presentation/quote-decision-webhook.controller.js';
import { ServiceOrdersController } from './presentation/service-orders.controller.js';
import { ServiceOrderPersistenceModule } from './service-order-persistence.module.js';

@Module({
  imports: [
    PrismaModule,
    NotificationModule,
    LoggingModule,
    ServiceOrderPersistenceModule,
    CustomerModule,
    CatalogModule,
  ],
  controllers: [
    ServiceOrdersController,
    CustomerServiceOrdersController,
    QuoteDecisionWebhookController,
    MetricsController,
  ],
  providers: [
    useCaseProvider(ServiceOrderNotifier, [
      NotificationGateway,
      CustomerDirectory,
      UnitOfWork,
      ApplicationLogger,
    ]),
    useCaseProvider(OpenServiceOrderUseCase, [
      ServiceOrderRepository,
      CustomerDirectory,
      ServiceCatalog,
      PartStock,
      ServiceOrderNotifier,
      UnitOfWork,
    ]),
    useCaseProvider(GetServiceOrderUseCase, [ServiceOrderRepository]),
    useCaseProvider(GetServiceOrderStatusUseCase, [ServiceOrderRepository]),
    useCaseProvider(StartDiagnosisUseCase, [
      ServiceOrderRepository,
      ServiceOrderNotifier,
      UnitOfWork,
    ]),
    useCaseProvider(AddServiceToOrderUseCase, [
      ServiceOrderRepository,
      ServiceCatalog,
      UnitOfWork,
    ]),
    useCaseProvider(AddPartToOrderUseCase, [
      ServiceOrderRepository,
      PartStock,
      UnitOfWork,
    ]),
    useCaseProvider(ConcludeDiagnosisUseCase, [
      ServiceOrderRepository,
      ServiceOrderNotifier,
      UnitOfWork,
    ]),
    useCaseProvider(ApproveQuoteUseCase, [
      ServiceOrderRepository,
      ServiceOrderNotifier,
      UnitOfWork,
    ]),
    useCaseProvider(RejectQuoteUseCase, [
      ServiceOrderRepository,
      PartStock,
      ServiceOrderNotifier,
      UnitOfWork,
    ]),
    useCaseProvider(ReceiveQuoteDecisionUseCase, [
      ProcessedExternalEvents,
      ApproveQuoteUseCase,
      RejectQuoteUseCase,
      UnitOfWork,
    ]),
    useCaseProvider(RegisterAdditionalRepairUseCase, [
      ServiceOrderRepository,
      ServiceCatalog,
      PartStock,
      ServiceOrderNotifier,
      UnitOfWork,
    ]),
    useCaseProvider(FinishServiceOrderUseCase, [
      ServiceOrderRepository,
      ServiceOrderNotifier,
      UnitOfWork,
    ]),
    useCaseProvider(DeliverServiceOrderUseCase, [
      ServiceOrderRepository,
      ServiceOrderNotifier,
      UnitOfWork,
    ]),
    useCaseProvider(ListServiceOrdersUseCase, [ServiceOrderRepository]),
    useCaseProvider(VerifyCustomerAccessUseCase, [
      ServiceOrderRepository,
      CustomerDirectory,
    ]),
    useCaseProvider(AverageExecutionTimeQuery, [ServiceOrderRepository]),
    { provide: CustomerDirectory, useClass: CustomerModuleDirectory },
    { provide: ServiceCatalog, useClass: CatalogModuleServiceCatalog },
    { provide: PartStock, useClass: CatalogModulePartStock },
    {
      provide: ProcessedExternalEvents,
      useClass: PrismaProcessedExternalEvents,
    },
  ],
  exports: [VerifyCustomerAccessUseCase],
})
export class ServiceOrderModule {}
