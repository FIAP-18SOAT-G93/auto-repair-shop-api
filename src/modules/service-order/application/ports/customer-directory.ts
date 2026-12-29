export interface CustomerRef {
  id: string;
}

export interface CustomerContact {
  name: string;
  email: string | null;
}

export interface VehicleRef {
  id: string;
  customerId: string;
}

export abstract class CustomerDirectory {
  abstract findCustomerByDocument(
    document: string,
  ): Promise<CustomerRef | null>;
  abstract getContact(customerId: string): Promise<CustomerContact>;
  abstract findVehicleByPlate(plate: string): Promise<VehicleRef | null>;
}
