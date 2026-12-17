import React, { useRef } from 'react';
import { Upload, X } from 'lucide-react';

interface ImageUploadButtonProps {
  value: string;
  onChange: (nextUrl: string) => void;
  label?: string;
  previewAspect?: 'wide' | 'square';
  testId?: string;
}

function resizeImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 1080;
        let w = img.width || 800;
        let h = img.height || 600;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
        }
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ImageUploadButton({
  value,
  onChange,
  label = 'Image Upload or URL',
  previewAspect = 'wide',
  testId,
}: ImageUploadButtonProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file);
      onChange(dataUrl);
    } catch {
      // ignore invalid files
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-2">
      {label && <label className="block text-xs text-[#A1A1AA]">{label}</label>}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
        {value && (
          <img
            src={value}
            alt={label}
            referrerPolicy="no-referrer"
            className={`${
              previewAspect === 'square' ? 'w-14 h-14 rounded-xl' : 'w-20 h-14 rounded-xl'
            } object-cover border border-white/10 shrink-0`}
          />
        )}
        <div className="flex-1 flex flex-wrap gap-2">
          <input
            type="text"
            value={value.startsWith('data:image/') ? 'Uploaded device image (ready)' : value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Paste image URL or upload from device"
            className="flex-1 min-w-[160px] min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-xs text-white"
          />
          <button
            type="button"
            data-testid={testId}
            onClick={() => inputRef.current?.click()}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1C1C25] border border-white/15 hover:border-[#B7FF3C]/60 text-xs font-medium text-white inline-flex items-center gap-1.5 shrink-0"
          >
            <Upload className="w-3.5 h-3.5 text-[#B7FF3C]" />
            Upload Photo
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label={`Clear ${label}`}
              className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-[#1C1C25] border border-white/10 text-[#A1A1AA] hover:text-white inline-flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
        aria-label={label}
      />
    </div>
  );
}
