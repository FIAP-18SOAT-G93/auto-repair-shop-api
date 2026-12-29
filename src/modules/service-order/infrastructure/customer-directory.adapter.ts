import { Injectable } from '@nestjs/common';
import { FindCustomerByDocumentUseCase } from '../../customer/application/find-customer-by-document.use-case.js';
import { FindVehicleByPlateUseCase } from '../../customer/application/find-vehicle-by-plate.use-case.js';
import { GetCustomerUseCase } from '../../customer/application/get-customer.use-case.js';
import { CustomerNotFoundError } from '../../customer/domain/customer.errors.js';
import { VehicleNotFoundError } from '../../customer/domain/vehicle.errors.js';
import {
  type CustomerContact,
  CustomerDirectory,
  type CustomerRef,
  type VehicleRef,
} from '../application/ports/customer-directory.js';

@Injectable()
export class CustomerModuleDirectory implements CustomerDirectory {
  constructor(
    private readonly findCustomer: FindCustomerByDocumentUseCase,
    private readonly getCustomer: GetCustomerUseCase,
    private readonly findVehicle: FindVehicleByPlateUseCase,
  ) {}

  async findCustomerByDocument(document: string): Promise<CustomerRef | null> {
    try {
      const { id } = await this.findCustomer.execute(document);
      return { id };
    } catch (error) {
      if (error instanceof CustomerNotFoundError) return null;
      throw error;
    }
  }

  async getContact(customerId: string): Promise<CustomerContact> {
    const { name, email } = await this.getCustomer.execute(customerId);
    return { name, email };
  }

  async findVehicleByPlate(plate: string): Promise<VehicleRef | null> {
    try {
      const { id, customerId } = await this.findVehicle.execute(plate);
      return { id, customerId };
    } catch (error) {
      if (error instanceof VehicleNotFoundError) return null;
      throw error;
    }
  }
}
