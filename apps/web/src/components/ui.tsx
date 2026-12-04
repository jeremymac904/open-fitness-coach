import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

const SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 text-sm',
  md: 'min-h-11 px-4 text-sm',
  lg: 'min-h-12 px-5 text-base',
};

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-iron text-chalk hover:bg-iron/90',
  secondary: 'border border-line bg-paper text-iron hover:bg-chalk',
  danger: 'border border-signal/40 bg-paper text-signal hover:bg-signal/10',
  ghost: 'text-iron hover:bg-chalk',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${SIZES[size]} ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-lg border border-line bg-paper p-4 ${className}`}>{children}</div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="eyebrow">{children}</p>;
}

export function Banner({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'caution' | 'urgent';
  title?: string;
  children: ReactNode;
}) {
  const tones = {
    info: 'border-line bg-paper',
    caution: 'border-warn/40 bg-warn/5',
    urgent: 'border-signal bg-signal/10',
  };
  return (
    <div
      role={tone === 'urgent' ? 'alert' : 'status'}
      className={`rounded-lg border p-3 text-sm ${tones[tone]}`}
    >
      {title ? <p className="font-semibold">{title}</p> : null}
      <div className={title ? 'mt-1 space-y-2' : 'space-y-2'}>{children}</div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="text-center">
      <p className="text-base font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-steel">{description}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </Card>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-medium">{label}</span>
      {hint ? <span className="block text-xs text-steel">{hint}</span> : null}
      {children}
    </label>
  );
}

export const inputClass =
  'w-full min-h-11 rounded-lg border border-line bg-paper px-3 text-sm text-iron placeholder:text-steel/70';

export function NumberStepper({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  max,
  unit,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
}) {
  const clamp = (next: number) => {
    const bounded = Math.max(min, max === undefined ? next : Math.min(max, next));
    return Math.round(bounded * 100) / 100;
  };
  return (
    <div className="space-y-1">
      <span className="block text-xs text-steel">{label}</span>
      <div className="flex items-stretch gap-1">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          onClick={() => onChange(clamp(value - step))}
          className="num min-h-11 w-11 rounded-lg border border-line bg-paper text-lg leading-none hover:bg-chalk"
        >
          &minus;
        </button>
        <div className="relative flex-1">
          <input
            type="number"
            inputMode="decimal"
            value={Number.isFinite(value) ? value : ''}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (event.target.value === '') onChange(min);
              else if (Number.isFinite(next)) onChange(clamp(next));
            }}
            className="num h-11 w-full rounded-lg border border-line bg-paper px-2 text-center text-base"
          />
          {unit ? (
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-steel">
              {unit}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          onClick={() => onChange(clamp(value + step))}
          className="num min-h-11 w-11 rounded-lg border border-line bg-paper text-lg leading-none hover:bg-chalk"
        >
          +
        </button>
      </div>
    </div>
  );
}

/**
 * RIR as tappable pips. 0 is failure, higher is easier. Tapping the selected
 * pip again clears it, so a set can be logged without an effort rating.
 */
export function RirPips({
  value,
  onChange,
  max = 4,
}: {
  value?: number;
  onChange: (value: number | undefined) => void;
  max?: number;
}) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Reps in reserve">
      {Array.from({ length: max + 1 }, (_, pip) => {
        const selected = value === pip;
        return (
          <button
            key={pip}
            type="button"
            aria-pressed={selected}
            aria-label={`${pip} reps in reserve`}
            onClick={() => onChange(selected ? undefined : pip)}
            className={`num h-10 w-10 rounded-full border text-xs font-medium transition-colors ${
              selected
                ? 'border-iron bg-iron text-chalk'
                : 'border-line bg-paper text-steel hover:bg-chalk'
            }`}
          >
            {pip}
          </button>
        );
      })}
    </div>
  );
}

export function Disclaimer() {
  return (
    <p className="text-xs leading-relaxed text-steel">
      Open Fitness Coach is educational and is not medical advice. It is not a doctor, dietitian,
      physical therapist or mental-health professional and does not diagnose or treat anything. Talk
      to a qualified clinician before changing training, diet or supplements if you have a medical
      condition, are pregnant, are under 18, take prescription medication, or have a history of
      disordered eating. If you have chest pain, fainting, new neurological symptoms or other
      red-flag symptoms, stop and get urgent medical care.
    </p>
  );
}
