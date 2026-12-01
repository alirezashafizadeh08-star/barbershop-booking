export interface AdminAppointmentItem {
  id: string;
  trackingCode: string;
  customerName: string;
  phone: string;
  serviceName: string;
  durationMinutes: number;
  priceToman: number;
  status: 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
  startAt: string;
  endAt: string;
  startTime: string;
  endTime: string;
  cancelledAt: string | null;
  createdAt: string;
}

export interface AdminAppointmentsResponse {
  date: string;
  summary: {
    total: number;
    confirmed: number;
    cancelled: number;
    completed: number;
  };
  appointments: AdminAppointmentItem[];
}

export interface LoginResponse {
  token: string;
  username: string;
}
