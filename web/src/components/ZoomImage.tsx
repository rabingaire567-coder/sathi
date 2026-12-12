import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X } from 'lucide-react';
import { cn, mediaUrl } from '../lib/utils';

/**
 * Thumbnail that opens a full-screen copy. Used for payment QRs (scan or take
 * a screenshot) and for the payment screenshots uploaders send for checking.
 */
export function ZoomImage({
  src,
  alt,
  title,
  className,
  imgClassName = 'h-full w-full object-contain',
  hint = false,
  hintText = 'Tap to zoom for scanning or a screenshot',
  caption = 'Scan this QR or take a screenshot, then tap X.',
}: {
  src?: string | null;
  alt: string;
  title?: string;
  className?: string;
  imgClassName?: string;
  hint?: boolean;
  hintText?: string;
  caption?: string;
}) {
  const [open, setOpen] = useState(false);
  if (!src) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Zoom ${alt}`}
        className={cn(
          'group relative block overflow-hidden border border-white/70 bg-white',
          className,
        )}
      >
        <img src={mediaUrl(src)} alt={alt} className={imgClassName} loading="lazy" />
        <span className="absolute bottom-1.5 right-1.5 rounded-full bg-[#052117]/70 p-1.5 text-white shadow">
          <Maximize2 size={12} />
        </span>
      </button>
      {hint && (
        <p className="mt-1.5 flex items-center justify-center gap-1 text-[0.64rem] text-[var(--ink-muted)]">
          <Maximize2 size={11} /> {hintText}
        </p>
      )}
      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex flex-col bg-[#02150e]/95 p-4"
            role="dialog"
            aria-modal="true"
            aria-label={title || alt}
          >
            <div className="flex items-center justify-between gap-3 text-white">
              <p className="min-w-0 truncate text-sm font-bold">{title || alt}</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close zoomed image"
                className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-white/12 hover:bg-white/20"
              >
                <X size={20} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close zoomed image"
              className="flex flex-1 items-center justify-center overflow-auto py-3"
            >
              <img
                src={mediaUrl(src)}
                alt={alt}
                className="max-h-[80vh] w-auto max-w-full rounded-2xl bg-white object-contain p-3"
              />
            </button>
            <p className="text-center text-[0.66rem] text-white/65">{caption}</p>
          </div>,
          document.body,
        )}
    </>
  );
}
