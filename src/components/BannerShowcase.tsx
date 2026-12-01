import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Trash2,
  ChevronUp,
  ChevronDown,
  ImagePlus,
} from 'lucide-react';
import { DEFAULT_BANNER_SRC } from '../data/defaults';

interface BannerShowcaseProps {
  banners: string[];
  onAddBannerClick: () => void;
  onDeleteBanner: (customIndex: number) => void;
}

export const BannerShowcase: React.FC<BannerShowcaseProps> = ({
  banners,
  onAddBannerClick,
  onDeleteBanner,
}) => {
  const [slide, setSlide] = useState(0);
  const [hover, setHover] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [playing, setPlaying] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const allSlides = [DEFAULT_BANNER_SRC, ...banners];
  const safeSlide = Math.min(slide, allSlides.length - 1);

  useEffect(() => {
    if (slide >= allSlides.length) setSlide(Math.max(0, allSlides.length - 1));
  }, [allSlides.length, slide]);

  useEffect(() => {
    if (!playing || hover || allSlides.length <= 1 || collapsed) return;
    const id = setInterval(() => {
      setSlide((s) => (s + 1) % allSlides.length);
    }, 5000);
    return () => clearInterval(id);
  }, [playing, hover, allSlides.length, collapsed]);

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2 text-xs">
        <div className="flex items-center gap-2 font-medium text-[var(--muted)]">
          <span>Banner Operasional</span>
          <span className="font-mono-num text-[11px]">
            ({safeSlide + 1} / {allSlides.length})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onAddBannerClick}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <ImagePlus className="h-3 w-3" />
            Tambah banner
          </button>
          {safeSlide > 0 && (
            <button
              type="button"
              onClick={() => onDeleteBanner(safeSlide - 1)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--danger)] hover:border-[var(--danger)]"
            >
              <Trash2 className="h-3 w-3" />
              Hapus
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)]"
          >
            {collapsed ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Tampilkan
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Sembunyikan
              </>
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div
          className="relative"
          role="region"
          aria-label="Slide show banner"
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
        >
          <div className="relative aspect-[8/3] w-full bg-[var(--surface)]">
            {allSlides.map((src, idx) => (
              <img
                key={`${idx}-${src.slice(0, 32)}`}
                src={src}
                alt={idx === 0 ? 'Banner utama CSAT L1 DMS' : `Banner tambahan ${idx}`}
                referrerPolicy="no-referrer"
                aria-hidden={idx !== safeSlide}
                className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-500 ${
                  idx === safeSlide ? 'opacity-100' : 'pointer-events-none opacity-0'
                }`}
              />
            ))}
          </div>

          {allSlides.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setSlide((s) => (s - 1 + allSlides.length) % allSlides.length)}
                aria-label="Banner sebelumnya"
                className="absolute left-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]/90 text-[var(--text)] shadow-sm backdrop-blur-sm hover:border-[var(--accent)]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setSlide((s) => (s + 1) % allSlides.length)}
                aria-label="Banner berikutnya"
                className="absolute right-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]/90 text-[var(--text)] shadow-sm backdrop-blur-sm hover:border-[var(--accent)]"
              >
                <ChevronRight className="h-5 w-5" />
              </button>

              <div className="flex items-center justify-center gap-3 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2">
                <div className="flex items-center gap-1.5">
                  {allSlides.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSlide(idx)}
                      aria-label={`Banner ${idx + 1}`}
                      className={`h-2.5 rounded-full transition-all ${
                        idx === safeSlide
                          ? 'w-6 bg-[var(--accent)]'
                          : 'w-2.5 bg-[var(--border)] hover:bg-[var(--muted)]'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)]"
                >
                  {playing ? (
                    <>
                      <Pause className="h-3 w-3" /> Jeda
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3" /> Putar
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
