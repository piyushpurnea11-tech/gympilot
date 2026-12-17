import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { User, X, ZoomIn, ZoomOut } from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import { getInMemoryToken } from '../lib/api.ts';

interface ProtectedImageProps {
  photoId: number | null | undefined;
  alt: string;
  className?: string;
  zoomable?: boolean;
  caption?: string;
}

export function ProtectedImage({
  photoId,
  alt,
  className = 'w-10 h-10 rounded-full object-cover',
  zoomable = true,
  caption,
}: ProtectedImageProps) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState<1 | 1.5 | 2>(1);

  useEffect(() => {
    if (!photoId) {
      setSrc(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;

    async function load() {
      try {
        const headers = new Headers();
        const memToken = getInMemoryToken();
        if (memToken) {
          headers.set('Authorization', `Bearer ${memToken}`);
        } else if (auth.currentUser) {
          const idToken = await auth.currentUser.getIdToken();
          headers.set('Authorization', `Bearer ${idToken}`);
        }
        const res = await fetch(`/api/photos/${photoId}`, {
          credentials: 'include',
          headers,
        });
        if (!res.ok) throw new Error('Image load failed');
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (active) {
          setSrc(objectUrl);
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      }
    }

    load();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoId]);

  useEffect(() => {
    if (!zoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomOpen]);

  if (!photoId || failed || !src) {
    return (
      <div
        className={`${className} bg-[#1C1C25] border border-white/10 flex items-center justify-center text-[#A1A1AA] shrink-0`}
        aria-label={alt}
      >
        <User className="w-4 h-4" />
      </div>
    );
  }

  if (!zoomable) {
    return <img src={src} alt={alt} referrerPolicy="no-referrer" className={className} />;
  }

  const handleOpenZoom = (e: React.MouseEvent) => {
    e.stopPropagation();
    setZoomScale(1);
    setZoomOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpenZoom}
        aria-label={`Zoom photo of ${alt}`}
        title="Click to zoom photo"
        className="relative group inline-flex shrink-0 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#B7FF3C]/70 cursor-zoom-in"
      >
        <img src={src} alt={alt} referrerPolicy="no-referrer" className={className} />
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-[inherit] bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
        >
          <ZoomIn className="w-4 h-4 text-white drop-shadow" />
        </span>
      </button>

      {zoomOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Zoomed photo of ${alt}`}
            onClick={(e) => {
              e.stopPropagation();
              setZoomOpen(false);
            }}
            className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl flex items-center justify-between gap-3 mb-3 px-2"
            >
              <div className="min-w-0">
                <p className="text-base font-bold text-white truncate">{alt}</p>
                {caption && <p className="text-xs text-[#A1A1AA] truncate">{caption}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setZoomScale((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))
                  }
                  aria-label="Toggle zoom magnification"
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#1C1C25] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:border-[#B7FF3C]/60"
                >
                  {zoomScale === 2 ? (
                    <>
                      <ZoomOut className="w-4 h-4 text-[#B7FF3C]" />
                      Reset ({zoomScale}x)
                    </>
                  ) : (
                    <>
                      <ZoomIn className="w-4 h-4 text-[#B7FF3C]" />
                      Zoom ({zoomScale}x)
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setZoomOpen(false)}
                  aria-label="Close zoomed photo"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[#1C1C25] border border-white/15 text-white flex items-center justify-center hover:border-white/40"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-3xl max-h-[80vh] w-full overflow-auto rounded-2xl border border-white/15 bg-[#0B0B0F] flex items-center justify-center p-2"
            >
              <img
                src={src}
                alt={alt}
                style={{
                  transform: `scale(${zoomScale})`,
                  transformOrigin: 'center center',
                }}
                onClick={() =>
                  setZoomScale((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))
                }
                className="max-h-[75vh] w-auto object-contain rounded-xl transition-transform duration-200 cursor-zoom-in"
              />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
