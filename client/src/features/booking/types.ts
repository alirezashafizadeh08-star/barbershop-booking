export interface BookingFormData {
  fullName: string;
  phone: string;
  serviceIds: string[];
  date: string;
  time: string;
}

export interface BookingValidationErrors {
  fullName?: string;
  phone?: string;
  serviceIds?: string;
  date?: string;
  time?: string;
}

export type ServerValidationErrors = Partial<Record<keyof BookingValidationErrors, string[]>>;

export interface ConfirmedServiceItem {
  id: string;
  name: string;
  durationMinutes: number;
  priceToman: number;
}

export interface AppointmentConfirmation {
  id: string;
  trackingCode: string;
  customerName: string;
  phone: string;
  serviceName: string;
  services: ConfirmedServiceItem[];
  durationMinutes: number;
  priceToman: number;
  date: string;
  time: string;
  startAt: string;
  endAt: string;
  status: string;
  createdAt: string;
}
