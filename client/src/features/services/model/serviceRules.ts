import type { Service } from '../types.ts';

const HAIRCUT_NAME = 'اصلاح مو';
const HAIRCUT_AND_BEARD_NAME = 'اصلاح مو و ریش';

export interface ToggleServiceResult {
  selectedIds: string[];
  error?: string;
}

export interface ServicesTotals {
  selectedServices: Service[];
  totalDurationMinutes: number;
  totalPriceToman: number;
}

/**
 * Pure business rule for toggling a service in multi-service selection:
 * - Enforces mutual exclusion between «اصلاح مو» and «اصلاح مو و ریش».
 * - Returns validation error when all services are deselected.
 */
export function toggleServiceSelection(
  services: Service[],
  currentSelectedIds: string[],
  targetServiceId: string,
): ToggleServiceResult {
  const isAlreadySelected = currentSelectedIds.includes(targetServiceId);

  if (isAlreadySelected) {
    const next = currentSelectedIds.filter((id) => id !== targetServiceId);
    return {
      selectedIds: next,
      error: next.length === 0 ? 'حداقل یک خدمت باید انتخاب شود.' : undefined,
    };
  }

  const targetService = services.find((s) => s.id === targetServiceId);
  let next = [...currentSelectedIds];

  if (targetService?.name === HAIRCUT_NAME) {
    const conflicting = services.find((s) => s.name === HAIRCUT_AND_BEARD_NAME);
    if (conflicting) {
      next = next.filter((id) => id !== conflicting.id);
    }
  } else if (targetService?.name === HAIRCUT_AND_BEARD_NAME) {
    const conflicting = services.find((s) => s.name === HAIRCUT_NAME);
    if (conflicting) {
      next = next.filter((id) => id !== conflicting.id);
    }
  }

  next.push(targetServiceId);
  return { selectedIds: next, error: undefined };
}

/**
 * Computes selected service objects, total duration, and total price.
 */
export function calculateServicesTotals(services: Service[], selectedIds: string[]): ServicesTotals {
  const selectedServices = services.filter((s) => selectedIds.includes(s.id));
  const totalDurationMinutes = selectedServices.reduce((sum, s) => sum + s.durationMinutes, 0);
  const totalPriceToman = selectedServices.reduce((sum, s) => sum + s.priceToman, 0);

  return {
    selectedServices,
    totalDurationMinutes,
    totalPriceToman,
  };
}
