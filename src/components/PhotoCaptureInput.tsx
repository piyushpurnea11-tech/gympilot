import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Upload, X } from 'lucide-react';

interface PhotoCaptureInputProps {
  value: string;
  onChange: (dataUrl: string) => void;
  label?: string;
  required?: boolean;
}

function resizeImageToDataUrl(img: HTMLImageElement | HTMLVideoElement, width: number, height: number): string {
  const maxDim = 720;
  let w = width;
  let h = height;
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
  return canvas.toDataURL('image/jpeg', 0.82);
}

export function PhotoCaptureInput({
  value,
  onChange,
  label = 'Client Photograph (Mandatory)',
  required = true,
}: PhotoCaptureInputProps) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const openCamera = async () => {
    setCameraError('');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera access is unavailable on this browser. Please upload from gallery.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Camera permission denied or no camera detected. Use Upload from Gallery instead.');
    }
  };

  const captureFrame = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const w = vid.videoWidth || 640;
    const h = vid.videoHeight || 480;
    const dataUrl = resizeImageToDataUrl(vid, w, h);
    onChange(dataUrl);
    stopStream();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const compressed = resizeImageToDataUrl(img, img.width, img.height);
        onChange(compressed);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-white">
          {label} {required && <span className="text-red-400">*</span>}
        </span>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-xs text-[#A1A1AA] hover:text-white inline-flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Replace Photo
          </button>
        )}
      </div>

      {cameraError && (
        <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
          {cameraError}
        </p>
      )}

      {cameraOpen ? (
        <div className="rounded-xl overflow-hidden bg-[#0B0B0F] border border-white/10 p-3 space-y-3">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full max-h-64 object-cover rounded-lg bg-black"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={captureFrame}
              className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm flex items-center justify-center gap-2"
            >
              <Camera className="w-4 h-4" />
              Capture Photograph
            </button>
            <button
              type="button"
              onClick={stopStream}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#1C1C25] border border-white/10 text-white text-sm flex items-center justify-center gap-1"
            >
              <X className="w-4 h-4" />
              Cancel
            </button>
          </div>
        </div>
      ) : value ? (
        <div className="flex items-center gap-4 p-3 rounded-xl bg-[#15151C] border border-white/10">
          <img
            src={value}
            alt="Client photograph preview"
            className="w-20 h-20 rounded-xl object-cover border border-white/15 shrink-0"
          />
          <div className="flex-1 space-y-2">
            <p className="text-sm font-medium text-emerald-400">Photograph ready for secure upload</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openCamera}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#1C1C25] border border-white/10 text-xs font-medium text-white hover:border-[#B7FF3C]/50 inline-flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                Retake Camera
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#1C1C25] border border-white/10 text-xs font-medium text-white hover:border-[#B7FF3C]/50 inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Choose Different File
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={openCamera}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-[#15151C] border border-white/10 hover:border-[#B7FF3C]/60 text-sm font-medium text-white flex items-center justify-center gap-2 transition-colors"
          >
            <Camera className="w-4 h-4 text-[#B7FF3C]" />
            Open Camera & Capture
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-[#15151C] border border-white/10 hover:border-[#B7FF3C]/60 text-sm font-medium text-white flex items-center justify-center gap-2 transition-colors"
          >
            <Upload className="w-4 h-4 text-[#B7FF3C]" />
            Upload from Gallery
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Upload client photograph file"
      />
    </div>
  );
}
