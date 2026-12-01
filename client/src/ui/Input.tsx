import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

type InputVariant = 'booking' | 'admin' | 'bare';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  requiredMark?: boolean;
  error?: string;
  variant?: InputVariant;
  inputClassName?: string;
  children?: ReactNode;
}

export function Input({
  id,
  label,
  requiredMark = false,
  error,
  variant = 'booking',
  disabled,
  inputClassName = '',
  children,
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  if (variant === 'bare') {
    return (
      <input
        id={inputId}
        disabled={disabled}
        className={`w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800 focus:border-stone-900 focus:outline-none ${inputClassName}`.trim()}
        {...rest}
      />
    );
  }

  if (variant === 'admin') {
    return (
      <div>
        {label && (
          <label htmlFor={inputId} className="block text-xs font-medium text-stone-700 mb-1">
            {label}
          </label>
        )}
        <input
          id={inputId}
          disabled={disabled}
          className={`w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 focus:border-stone-900 focus:bg-white focus:outline-none ${inputClassName}`.trim()}
          {...rest}
        />
        {error && <p className="mt-1 text-xs text-red-600 font-medium">{error}</p>}
        {children}
      </div>
    );
  }

  const stateClasses = error
    ? 'border-red-300 bg-red-50/40 focus:border-red-500 focus:ring-red-500/20'
    : 'border-stone-200 bg-stone-50/80 focus:border-stone-800 focus:bg-white focus:ring-stone-800/10';
  const disabledClasses = disabled ? 'cursor-not-allowed opacity-60' : '';

  return (
    <div>
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-xs sm:text-sm font-semibold text-stone-700">
          {label} {requiredMark && <span className="text-red-500">*</span>}
        </label>
      )}
      <input
        id={inputId}
        disabled={disabled}
        className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-stone-900 placeholder-stone-400 transition focus:outline-none focus:ring-1 ${stateClasses} ${disabledClasses} ${inputClassName}`.trim()}
        {...rest}
      />
      {error && <p className="mt-1 text-xs text-red-600 font-medium">{error}</p>}
      {children}
    </div>
  );
}
