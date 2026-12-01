import { useEffect, useState } from 'react';
import { fetchServices } from '../api/servicesApi.ts';
import type { Service } from '../types.ts';

export type ServicesFetchState = 'loading' | 'success' | 'error';

export function useServicesCatalog(): {
  services: Service[];
  state: ServicesFetchState;
} {
  const [services, setServices] = useState<Service[]>([]);
  const [state, setState] = useState<ServicesFetchState>('loading');

  useEffect(() => {
    const controller = new AbortController();

    fetchServices(controller.signal)
      .then((data) => {
        setServices(data.services);
        setState('success');
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setState('error');
      });

    return () => controller.abort();
  }, []);

  return { services, state };
}
