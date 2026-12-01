import { useState } from 'react';
import { Compass } from 'lucide-react';

export function GuideTourCover({
  src,
  title,
  code,
  className = 'h-36 w-full',
  compact = false,
}: {
  src?: string | null;
  title?: string;
  code?: string;
  className?: string;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#103D36] ${className}`}>
        <img
          src={src}
          alt={title || code || 'Ảnh tour SGU Tour'}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
          loading="lazy"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#103D36]/55 via-transparent to-transparent"
        />
        {code && (
          <span className="absolute bottom-2.5 left-3 rounded-md bg-[#103D36]/85 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white backdrop-blur-sm">
            {code}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`gc-cover-fallback relative flex flex-col justify-between p-4 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white">
          <Compass size={12} aria-hidden="true" />
          SGU TOUR
        </span>
        {code && (
          <span className="rounded-md bg-black/20 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[#E7F5F1]">
            {code}
          </span>
        )}
      </div>
      {!compact && (
        <div className="mt-3">
          <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#60C9B4]">
            Guide Companion
          </div>
          <div className="mt-0.5 line-clamp-2 text-sm font-semibold text-white/95">
            {title || 'Đồng hành cùng mọi chuyến đi'}
          </div>
        </div>
      )}
    </div>
  );
}
