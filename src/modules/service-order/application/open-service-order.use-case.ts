import { UnitOfWork } from '../../../shared/application/unit-of-work.js';
import {
  CustomerNotRegisteredError,
  VehicleHasOpenServiceOrderError,
  VehicleNotRegisteredError,
  VehicleOwnedByAnotherCustomerError,
} from '../domain/service-order.errors.js';
import { ServiceOrder } from '../domain/service-order.js';
import { ServiceOrderRepository } from '../domain/service-order.repository.js';
import { TrackingCode } from '../domain/tracking-code.js';
import {
  type PartRequest,
  resolveOrderItems,
  toRequestedParts,
} from './order-items.js';
import { CustomerDirectory } from './ports/customer-directory.js';
import { PartStock } from './ports/part-stock.js';
import { ServiceCatalog } from './ports/service-catalog.js';
import { ServiceOrderNotifier } from './service-order-notifier.js';
import {
  type ServiceOrderOutput,
  toServiceOrderOutput,
} from './service-order.output.js';

export interface OpenServiceOrderInput {
  customerDocument: string;
  vehiclePlate: string;
  services?: readonly string[];
  parts?: readonly PartRequest[];
}

export class OpenServiceOrderUseCase {
  constructor(
    private readonly orders: ServiceOrderRepository,
    private readonly directory: CustomerDirectory,
    private readonly catalog: ServiceCatalog,
    private readonly stock: PartStock,
    private readonly notifier: ServiceOrderNotifier,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  execute(input: OpenServiceOrderInput): Promise<ServiceOrderOutput> {
    return this.unitOfWork.run(async () => {
      const requestedParts = toRequestedParts(input.parts);
      const customer = await this.directory.findCustomerByDocument(
        input.customerDocument,
      );
      if (!customer) throw new CustomerNotRegisteredError();
      const vehicle = await this.directory.findVehicleByPlate(
        input.vehiclePlate,
      );
      if (!vehicle) throw new VehicleNotRegisteredError();
      if (vehicle.customerId !== customer.id) {
        throw new VehicleOwnedByAnotherCustomerError();
      }
      if (await this.orders.findOpenByVehicle(vehicle.id)) {
        throw new VehicleHasOpenServiceOrderError();
      }

      const items = await resolveOrderItems(
        input.services ?? [],
        requestedParts,
        this.catalog,
        this.stock,
      );
      const order = ServiceOrder.open(
        {
          number: await this.orders.nextNumber(),
          trackingCode: await this.unusedTrackingCode(),
          customerId: customer.id,
          vehicleId: vehicle.id,
          ...items,
        },
        new Date(),
      );
      await this.orders.save(order);
      this.notifier.notifyAfterCommit(order, order.pullDomainEvents());
      return toServiceOrderOutput(order);
    });
  }

  private async unusedTrackingCode(): Promise<TrackingCode> {
    let code = TrackingCode.generate();
    while (await this.orders.findByTrackingCode(code)) {
      code = TrackingCode.generate();
    }
    return code;
  }
}
