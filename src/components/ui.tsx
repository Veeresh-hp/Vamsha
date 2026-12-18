import React, { useMemo, useState } from 'react';
import { Loader2, MapPin, X } from 'lucide-react';
import { clsx } from 'clsx';
import { getDefaultAvatarUrl } from '../lib/defaultAvatar';
import { optimizeMediaUrl } from '../lib/media';

export function cn(...inputs: Array<string | false | null | undefined>) {
  return clsx(inputs);
}

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, children, ...props }) => (
  <div
    className={cn(
      'rounded-2xl border border-[#C1C8C3]/60 bg-white shadow-2xs dark:border-[#2A352E] dark:bg-[#171E1A]',
      className
    )}
    {...props}
  >
    {children}
  </div>
);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'gold';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  className,
  children,
  disabled,
  ...props
}) => {
  const variants = {
    primary:
      'bg-[#193D32] text-white hover:bg-[#12362C] shadow-xs',
    secondary:
      'bg-[#E2F6E1] text-[#12362C] hover:bg-[#D3E8D3] dark:bg-[#193D32]/60 dark:text-[#E2F6E1]',
    outline:
      'border border-[#C1C8C3] bg-white text-[#252923] hover:border-[#193D32] hover:bg-[#F5F4EF] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-[#F5F4EF]',
    ghost: 'text-[#414845] hover:bg-[#F5F4EF] dark:text-[#C1C8C3] dark:hover:bg-[#1E2722]',
    danger: 'bg-rose-600 text-white hover:bg-rose-700',
    gold: 'bg-[#C4A46A] text-[#252923] hover:bg-[#d5b77f] font-semibold shadow-xs',
  };
  const sizes = {
    sm: 'px-3.5 py-1.5 text-xs rounded-full',
    md: 'px-4.5 py-2 text-sm rounded-full',
    lg: 'px-6 py-3 text-base rounded-full',
  };
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-medium transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
};

export const Badge: React.FC<{
  children: React.ReactNode;
  color?: 'indigo' | 'purple' | 'gold' | 'emerald' | 'rose' | 'slate';
  className?: string;
}> = ({ children, color = 'indigo', className }) => {
  const colors = {
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    purple: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
    gold: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    rose: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    slate: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium', colors[color], className)}>
      {children}
    </span>
  );
};

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement> & { label?: string }> = ({
  label,
  className,
  ...props
}) => (
  <label className="block space-y-1.5">
    {label && <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">{label}</span>}
    <input
      className={cn(
        'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100',
        className
      )}
      {...props}
    />
  </label>
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }> = ({
  label,
  className,
  children,
  ...props
}) => (
  <label className="block space-y-1.5">
    {label && <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">{label}</span>}
    <select
      className={cn(
        'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100',
        className
      )}
      {...props}
    >
      {children}
    </select>
  </label>
);

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }> = ({
  label,
  className,
  ...props
}) => (
  <label className="block space-y-1.5">
    {label && <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">{label}</span>}
    <textarea
      className={cn(
        'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100',
        className
      )}
      {...props}
    />
  </label>
);

export const Avatar: React.FC<{
  name: string;
  src?: string | null;
  gender?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}> = ({ name, src, gender, size = 'md' }) => {
  const sizes = {
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-14 w-14 text-lg',
    xl: 'h-20 w-20 text-2xl',
  };

  const pixelSize = size === 'sm' ? 64 : size === 'md' ? 96 : size === 'lg' ? 128 : 192;
  const resolvedSrc = optimizeMediaUrl(src, pixelSize) || getDefaultAvatarUrl(gender);

  return (
    <img
      src={resolvedSrc}
      alt={name}
      className={cn(
        'shrink-0 rounded-full object-cover ring-2 ring-white bg-[#EFEEE9] dark:ring-slate-800',
        sizes[size]
      )}
    />
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}> = ({ open, onClose, title, children, maxWidth = 'max-w-lg' }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className={cn('w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 max-h-[90vh] overflow-y-auto', maxWidth)}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800', className)} />
);

export const DEFAULT_LOCATION_SUGGESTIONS = [
  'Davangere',
  'Harihara',
  'Bengaluru',
  'Mysuru',
  'Hubballi',
  'Dharwad',
  'Shivamogga',
  'Chitradurga',
  'Haveri',
  'Ranebennur',
  'Tumakuru',
  'Mangaluru',
  'Udupi',
  'Belagavi',
  'Hassan',
  'Gundlupet',
  'Ballari',
  'Kalaburagi',
];

export function mergeLocationSuggestions(extra: Array<string | null | undefined> = []): string[] {
  const seen = new Set<string>(DEFAULT_LOCATION_SUGGESTIONS);
  for (const loc of extra) {
    const trimmed = loc?.trim();
    if (trimmed) seen.add(trimmed);
  }
  return Array.from(seen);
}

export const LocationSuggestInput: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  suggestions?: string[];
  placeholder?: string;
}> = ({ label, value, onChange, suggestions = DEFAULT_LOCATION_SUGGESTIONS, placeholder = 'e.g. Davangere' }) => {
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    const list = q ? suggestions.filter((s) => s.toLowerCase().includes(q) && s.toLowerCase() !== q) : suggestions;
    return list.slice(0, 8);
  }, [value, suggestions]);

  return (
    <div className="relative">
      <Input
        label={label}
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-48 overflow-y-auto rounded-xl border border-[#C1C8C3]/80 bg-white py-1 shadow-lg dark:border-[#2E3A33] dark:bg-[#1E2722]">
          {filtered.map((loc) => (
            <button
              key={loc}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(loc);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-[#252923] hover:bg-[#E2F6E1]/70 dark:text-[#F8F7F2] dark:hover:bg-[#193D32]/60 cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#193D32] dark:text-[#A5B9A5]" />
              <span className="truncate">{loc}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 p-10 text-center dark:border-slate-700 dark:bg-slate-900/40">
    <div className="mb-3 rounded-2xl bg-indigo-50 p-3 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">{icon}</div>
    <h4 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h4>
    <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);
