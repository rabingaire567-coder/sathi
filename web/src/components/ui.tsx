import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  Info,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { cn, initials, mediaUrl } from '../lib/utils';
import { useToastStore } from '../store/toast';

/* ── Brand ─────────────────────────────────────────────────────────────── */

export function Logo({ className, dot = true }: { className?: string; dot?: boolean }) {
  return (
    <span className={cn('logo select-none', className)}>
      sathi{dot && <span className="logo-dot">.</span>}
    </span>
  );
}


export function CoinIcon({ size = 22 }: { size?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-full font-black"
      style={{
        width: size,
        height: size,
        background: 'linear-gradient(145deg, #ffd86b, #e0a51c)',
        color: '#7a4b00',
        fontSize: size * 0.56,
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,.7)',
      }}
    >
      S
    </span>
  );
}

/* ── Surfaces ──────────────────────────────────────────────────────────── */

export function GlassCard({
  className,
  children,
  strong,
  as: Tag = 'div',
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & {
  strong?: boolean;
  as?: React.ElementType;
}) {
  return (
    <Tag className={cn(strong ? 'glass-strong' : 'glass', 'card', className)} {...rest}>
      {children}
    </Tag>
  );
}

export function SectionHeader({
  title,
  action,
  subtitle,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  subtitle?: string;
  className?: string;
}) {
  return (
    <div className={cn('mb-3 flex items-end justify-between gap-3', className)}>
      <div>
        <h2 className="section-title text-[1.15rem] leading-tight">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('divider my-4', className)} />;
}

/* ── Avatars ──────────────────────────────────────────────────────────── */

const avatarSizes: Record<string, string> = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl',
  hero: 'h-28 w-28 text-3xl',
};

export function Avatar({
  src,
  name,
  size = 'md',
  verified,
  className,
  ring,
  onClick,
}: {
  src?: string | null;
  name?: string;
  size?: keyof typeof avatarSizes | string;
  verified?: boolean;
  className?: string;
  ring?: boolean;
  onClick?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const url = mediaUrl(src);
  return (
    <span
      className={cn(
        'relative inline-flex flex-none items-center justify-center overflow-visible rounded-full',
        ring && 'p-[3px]',
        onClick && 'cursor-pointer',
        className,
      )}
      onClick={onClick}
      style={ring ? { background: 'linear-gradient(140deg, #ffd27d, #ff6b6b 55%, #2f8b5e)' } : undefined}
    >
      <span
        className={cn(
          'relative flex items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#9ed8ae] to-[#4b9a70] font-bold text-[#123b29]',
          avatarSizes[size] || size,
          ring && 'border-[3px] border-[#e7f7ec]',
        )}
      >
        {url && !failed ? (
          <img
            src={url}
            alt={name || 'Sathi member'}
            className="h-full w-full object-cover"
            onError={() => setFailed(true)}
            loading="lazy"
          />
        ) : (
          <span>{initials(name)}</span>
        )}
      </span>
      {verified && (
        <span className="verified-badge absolute -bottom-0.5 -right-0.5 ring-2 ring-[#e7f7ec]">
          <Check size={9} strokeWidth={4} />
        </span>
      )}
    </span>
  );
}

export function VerifiedBadge({ className }: { className?: string }) {
  return (
    <span className={cn('verified-badge', className)} title="Verified profile">
      <Check size={9} strokeWidth={4} />
    </span>
  );
}

/* ── Buttons ───────────────────────────────────────────────────────────── */

type ButtonVariant = 'primary' | 'cream' | 'ghost' | 'soft' | 'danger' | 'white' | 'none';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className,
  loading,
  icon,
  full,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
  full?: boolean;
}) {
  const sizes = {
    sm: 'px-3.5 py-2 text-[0.8rem]',
    md: 'px-4 py-2.5 text-[0.86rem]',
    lg: 'px-5 py-3 text-[0.95rem]',
  };
  return (
    <button
      className={cn(
        'btn',
        variant !== 'none' && `btn-${variant}`,
        sizes[size],
        full && 'w-full',
        className,
      )}
      disabled={rest.disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function IconButton({
  children,
  label,
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cn('icon-btn h-10 w-10 bg-white/30 text-[var(--ink)] hover:bg-white/50', className)}
      {...rest}
    >
      {children}
    </button>
  );
}

export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label="Go back"
      className="icon-btn h-11 w-11 flex-none bg-[#f4fcf7] text-[var(--ink)] shadow-[0_10px_24px_-16px_rgba(6,42,29,.7)] hover:bg-white"
    >
      <ArrowLeft size={21} strokeWidth={2.2} />
    </button>
  );
}

/* ── Form ─────────────────────────────────────────────────────────────── */

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('w-full', className)}>
      {label && <label className="field-label">{label}</label>}
      {children}
      {hint && !error && <p className="mt-1.5 text-[0.72rem] text-[var(--ink-muted)]">{hint}</p>}
      {error && <p className="mt-1.5 text-[0.72rem] font-semibold text-[#a52c2c]">{error}</p>}
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search',
  className,
  autoFocus,
  onClear,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  onClear?: () => void;
}) {
  return (
    <div className={cn('relative w-full', className)}>
      <Search
        size={18}
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
      />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className="field pl-10! pr-9!"
      />
      {value && (
        <button
          onClick={() => {
            onChange('');
            onClear?.();
          }}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--ink-muted)] hover:bg-black/5"
          aria-label="Clear search"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label || 'Toggle'}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-7 w-12 flex-none rounded-full transition-colors duration-200',
        checked ? 'bg-[#2f8b5e]' : 'bg-[#0b2318]/18',
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-md transition-all duration-200',
          checked ? 'left-[1.4rem]' : 'left-0.5',
        )}
      />
    </button>
  );
}

/* ── Tabs ─────────────────────────────────────────────────────────────── */

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  className,
  compact,
}: {
  items: { key: T; label: string; badge?: number; icon?: React.ReactNode }[];
  value: T;
  onChange: (key: T) => void;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn('no-scrollbar flex gap-1.5 overflow-x-auto', className)}>
      {items.map((item) => (
        <button
          key={item.key}
          onClick={() => onChange(item.key)}
          className={cn(
            'chip flex-none',
            compact && 'px-3 py-1.5 text-[0.72rem]',
            value === item.key && 'chip-active',
          )}
        >
          {item.icon}
          {item.label}
          {item.badge ? (
            <span className="ml-0.5 rounded-full bg-[#ff6b6b] px-1.5 py-0.5 text-[0.6rem] font-extrabold text-white">
              {item.badge}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/* ── Page header ──────────────────────────────────────────────────────── */

export function PageHeader({
  title,
  subtitle,
  back,
  onBack,
  action,
  className,
  center,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  back?: boolean;
  onBack?: () => void;
  action?: React.ReactNode;
  className?: string;
  center?: boolean;
}) {
  return (
    <div className={cn('mb-4 flex items-center gap-3', className)}>
      {back && <BackButton onClick={onBack || (() => window.history.back())} />}
      <div className={cn('min-w-0 flex-1', center && 'text-center')}>
        <h1 className="section-title truncate text-[1.35rem] leading-tight sm:text-[1.6rem]">{title}</h1>
        {subtitle && (
          <p className="mt-0.5 truncate text-xs font-medium text-white/80">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex flex-none items-center gap-2">{action}</div>}
    </div>
  );
}

/* ── Modal / sheet ────────────────────────────────────────────────────── */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  sheet = false,
  hideClose,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  sheet?: boolean;
  hideClose?: boolean;
  className?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const sizes = {
    sm: 'sm:max-w-sm',
    md: 'sm:max-w-lg',
    lg: 'sm:max-w-2xl',
    xl: 'sm:max-w-4xl',
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6">
      <div
        className="absolute inset-0 bg-[#052117]/60 backdrop-blur-[3px]"
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : 'Dialog'}
        className={cn(
          'glass-strong animate-pop relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden',
          sheet ? 'rounded-t-[30px] sm:rounded-[30px]' : 'rounded-t-[30px] sm:rounded-[30px]',
          sizes[size],
          className,
        )}
      >
        {(title || !hideClose) && (
          <div className="flex items-start justify-between gap-4 px-5 pb-2 pt-4 sm:px-6">
            <div className="min-w-0">
              {title && <h2 className="section-title text-[1.2rem] leading-tight">{title}</h2>}
              {description && (
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">{description}</p>
              )}
            </div>
            {!hideClose && (
              <button
                onClick={onClose}
                aria-label="Close"
                className="icon-btn h-9 w-9 flex-none bg-[#0b2318]/8 hover:bg-[#0b2318]/14"
              >
                <X size={17} />
              </button>
            )}
          </div>
        )}
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-2 sm:px-6">
          {children}
        </div>
        {footer && (
          <div className="border-t border-[#0b2318]/8 bg-white/20 px-5 py-3.5 sm:px-6">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/* ── States ───────────────────────────────────────────────────────────── */

export function Spinner({ size = 20, className }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={cn('animate-spin', className)} />;
}

export function PageLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
      <div className="glass flex h-14 w-14 items-center justify-center rounded-full">
        <Spinner size={24} />
      </div>
      <p className="text-xs font-semibold text-white/80">{label}</p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('glass card flex flex-col items-center px-6 py-10 text-center', className)}>
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0b2318]/8 text-[var(--ink-soft)]">
        {icon || <Info size={24} />}
      </div>
      <h3 className="section-title text-base">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--ink-muted)]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ProgressBar({
  value,
  max = 100,
  className,
  color = 'green',
}: {
  value: number;
  max?: number;
  className?: string;
  color?: 'green' | 'cream' | 'coral';
}) {
  const percent = Math.min(100, Math.max(0, (value / Math.max(max, 1)) * 100));
  const colors = {
    green: 'linear-gradient(90deg, #3b9c6b, #1f6b4a)',
    cream: 'linear-gradient(90deg, #f9e3a2, #e8bd58)',
    coral: 'linear-gradient(90deg, #ffb08a, #ff6b6b)',
  };
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-[#0b2318]/12', className)}>
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${percent}%`, background: colors[color] }}
      />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />;
}

export function PostSkeleton() {
  return (
    <div className="glass card p-4">
      <div className="flex items-center gap-3">
        <Skeleton className="h-11 w-11 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-2.5 w-20" />
        </div>
      </div>
      <Skeleton className="mt-4 h-3 w-3/4" />
      <Skeleton className="mt-2 h-3 w-1/2" />
      <Skeleton className="mt-4 h-56 w-full rounded-2xl" />
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('glass card-tight p-3.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.68rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
          {label}
        </p>
        {icon && <span className="text-[var(--ink-soft)]">{icon}</span>}
      </div>
      <p className="mt-1 font-display text-xl font-bold leading-none">{value}</p>
      {hint && <p className="mt-1 text-[0.68rem] text-[var(--ink-muted)]">{hint}</p>}
    </div>
  );
}

export function InfoBanner({
  children,
  tone = 'info',
  className,
}: {
  children: React.ReactNode;
  tone?: 'info' | 'warning' | 'success' | 'warn' | 'danger' | 'error';
  className?: string;
}) {
  const resolved = tone === 'warn' ? 'warning' : tone === 'danger' || tone === 'error' ? 'danger' : tone;
  const tones = {
    info: 'bg-[#0e6b4a]/10 border-[#0e6b4a]/15 text-[#134b36]',
    warning: 'bg-[#f0c14b]/20 border-[#c59a2c]/25 text-[#6b4d0b]',
    success: 'bg-[#2f8b5e]/15 border-[#2f8b5e]/20 text-[#145538]',
    danger: 'bg-[#d94c4c]/12 border-[#d94c4c]/20 text-[#8f2020]',
  };
  return (
    <div className={cn('flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed', tones[resolved], className)}>
      {resolved === 'warning' || resolved === 'danger' ? (
        <AlertCircle size={15} className="mt-0.5 flex-none" />
      ) : (
        <Info size={15} className="mt-0.5 flex-none" />
      )}
      <div>{children}</div>
    </div>
  );
}

export function ListRow({
  icon,
  title,
  description,
  right,
  onClick,
  className,
  danger,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  right?: React.ReactNode;
  onClick?: () => void;
  className?: string;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/25',
        className,
      )}
    >
      {icon && (
        <span
          className={cn(
            'flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-[#0b2318]/8 text-[var(--ink-soft)]',
            danger && 'bg-[#d94c4c]/12 text-[#a52c2c]',
          )}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-[0.88rem] font-semibold', danger && 'text-[#a52c2c]')}>
          {title}
        </span>
        {description && (
          <span className="mt-0.5 block truncate text-[0.72rem] text-[var(--ink-muted)]">
            {description}
          </span>
        )}
      </span>
      {right ?? <ChevronRight size={16} className="flex-none text-[var(--ink-muted)]" />}
    </button>
  );
}

/* ── Toasts ───────────────────────────────────────────────────────────── */

export function ToastViewport() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-8">
      {toasts.map((item) => (
        <div
          key={item.id}
          onClick={() => dismiss(item.id)}
          className={cn(
            'pointer-events-auto animate-fade-up flex w-full max-w-sm items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-sm shadow-xl backdrop-blur-xl',
            item.kind === 'success' && 'border-[#b7e7c8]/60 bg-[#0d4a32]/92 text-[#eafff2]',
            item.kind === 'error' && 'border-[#ffc7c7]/50 bg-[#5d1f1f]/94 text-[#fff2f2]',
            item.kind === 'info' && 'border-white/20 bg-[#0d3b29]/92 text-[#f1fff7]',
          )}
        >
          <span className="mt-0.5 flex-none">
            {item.kind === 'success' ? (
              <CheckCircle2 size={17} />
            ) : item.kind === 'error' ? (
              <AlertCircle size={17} />
            ) : (
              <Info size={17} />
            )}
          </span>
          <p className="flex-1 leading-snug">{item.message}</p>
          <button onClick={() => dismiss(item.id)} className="flex-none opacity-70 hover:opacity-100">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}

/* ── Misc ─────────────────────────────────────────────────────────────── */

export function VerifiedLine({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1">
      {children}
      <BadgeCheck size={15} className="text-[#1d9bf0]" />
    </span>
  );
}
