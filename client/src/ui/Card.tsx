import type { ReactNode } from 'react';

type CardVariant = 'shell' | 'subtle' | 'surface' | 'muted';

interface CardProps {
  as?: 'div' | 'section';
  variant?: CardVariant;
  className?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  shell: 'w-full rounded-2xl bg-white p-4 sm:p-7 shadow-xs sm:shadow-sm border border-stone-100 transition-all',
  subtle: 'rounded-xl border border-stone-200 bg-stone-50',
  surface: 'rounded-xl border border-stone-200 bg-white shadow-xs transition',
  muted: 'rounded-xl border border-stone-200 bg-stone-100 opacity-60 transition',
};

export function Card({ as: Component = 'div', variant = 'surface', className = '', children }: CardProps) {
  const combined = `${VARIANT_CLASSES[variant]} ${className}`.trim();
  return <Component className={combined}>{children}</Component>;
}
