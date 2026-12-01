import { Card } from '../../../ui/Card.tsx';
import { formatDuration, formatPrice } from '../../../utils/formatters.ts';
import type { Service } from '../types.ts';

interface ServiceSelectorProps {
  services: Service[];
  selectedServiceIds: string[];
  selectedServices: Service[];
  totalDurationMinutes: number;
  totalPriceToman: number;
  error?: string;
  onToggleService: (serviceId: string) => void;
}

export function ServiceSelector({
  services,
  selectedServiceIds,
  selectedServices,
  totalDurationMinutes,
  totalPriceToman,
  error,
  onToggleService,
}: ServiceSelectorProps) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label className="text-sm font-semibold text-stone-800">
          انتخاب خدمات <span className="text-xs font-normal text-stone-500">(امکان انتخاب هم‌زمان چند خدمت)</span>
        </label>
        {selectedServiceIds.length > 0 && (
          <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">
            {selectedServiceIds.length} خدمت انتخاب‌شده
          </span>
        )}
      </div>

      {/* کارتهای جمع‌وجور خدمات در ساختار گرید دو ستونه */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {services.map((service) => {
          const isSelected = selectedServiceIds.includes(service.id);
          return (
            <button
              type="button"
              key={service.id}
              onClick={() => onToggleService(service.id)}
              className={`flex cursor-pointer flex-col justify-between rounded-xl border p-2.5 text-right transition ${
                isSelected
                  ? 'border-stone-800 bg-stone-100/90 ring-1 ring-stone-800'
                  : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-semibold text-stone-900">{service.name}</span>
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                    isSelected
                      ? 'border-stone-800 bg-stone-800 text-white'
                      : 'border-stone-300 bg-white'
                  }`}
                >
                  {isSelected && '✓'}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="text-stone-500">{formatDuration(service.durationMinutes)}</span>
                <span className="font-medium text-emerald-700">{formatPrice(service.priceToman)}</span>
              </div>
            </button>
          );
        })}
      </div>

      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}

      {/* جعبه خلاصه مجموع خدمات انتخابی */}
      {selectedServices.length > 0 && (
        <Card variant="subtle" className="mt-3 flex items-center justify-between px-3.5 py-2 text-xs">
          <span className="text-stone-600">
            مجموع: <strong className="text-stone-800">{formatDuration(totalDurationMinutes)}</strong>
          </span>
          <span className="font-bold text-emerald-700">{formatPrice(totalPriceToman)}</span>
        </Card>
      )}
    </div>
  );
}
