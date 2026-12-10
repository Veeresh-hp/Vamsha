import React, { useEffect, useRef, useState } from 'react';
import { Check, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { Button, Modal } from './ui';

interface ImageCropModalProps {
  open: boolean;
  file: File | null;
  onClose: () => void;
  onConfirm: (croppedFile: File) => void;
  uploading?: boolean;
}

const VIEWPORT = 280;
const OUTPUT_SIZE = 512;

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  open,
  file,
  onClose,
  onConfirm,
  uploading = false,
}) => {
  const [imgSrc, setImgSrc] = useState<string>('');
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!open || !file) {
      setImgSrc('');
      return;
    }
    const url = URL.createObjectURL(file);
    setImgSrc(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    return () => URL.revokeObjectURL(url);
  }, [open, file]);

  const baseScale =
    naturalSize.w > 0 && naturalSize.h > 0
      ? Math.max(VIEWPORT / naturalSize.w, VIEWPORT / naturalSize.h)
      : 1;

  const displayScale = baseScale * zoom;
  const renderedW = naturalSize.w * displayScale;
  const renderedH = naturalSize.h * displayScale;

  const clampOffset = (x: number, y: number, w = renderedW, h = renderedH) => {
    const maxX = Math.max(0, (w - VIEWPORT) / 2);
    const maxY = Math.max(0, (h - VIEWPORT) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  };

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.min(3, Math.max(1, Number(nextZoom.toFixed(2))));
    const nextScale = baseScale * clampedZoom;
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, naturalSize.w * nextScale, naturalSize.h * nextScale));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.origX + dx, dragRef.current.origY + dy));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleCropConfirm = () => {
    const img = imgRef.current;
    if (!img || !naturalSize.w || !naturalSize.h) return;

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F8F7F2';
    ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const imgLeft = VIEWPORT / 2 - renderedW / 2 + offset.x;
    const imgTop = VIEWPORT / 2 - renderedH / 2 + offset.y;

    const sx = Math.max(0, -imgLeft / displayScale);
    const sy = Math.max(0, -imgTop / displayScale);
    const sSize = VIEWPORT / displayScale;

    ctx.drawImage(
      img,
      sx,
      sy,
      Math.min(naturalSize.w - sx, sSize),
      Math.min(naturalSize.h - sy, sSize),
      0,
      0,
      OUTPUT_SIZE,
      OUTPUT_SIZE
    );

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const baseName = (file?.name || 'portrait').replace(/\.[^/.]+$/, '');
        const cropped = new File([blob], `${baseName}-portrait.jpg`, { type: 'image/jpeg' });
        onConfirm(cropped);
      },
      'image/jpeg',
      0.92
    );
  };

  return (
    <Modal open={open} onClose={onClose} title="Crop Profile Portrait" maxWidth="max-w-md">
      <div className="space-y-4">
        <p className="text-xs text-[#414845] dark:text-[#A5B9A5]">
          Drag the photo and use zoom to center the face inside the portrait circle.
        </p>

        {/* Interactive Circular Crop Viewport */}
        <div className="flex justify-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: VIEWPORT, height: VIEWPORT }}
            className="relative overflow-hidden rounded-2xl border border-[#C1C8C3] bg-[#141A16] touch-none select-none cursor-grab active:cursor-grabbing"
          >
            {imgSrc && (
              <img
                ref={imgRef}
                src={imgSrc}
                alt="Crop preview"
                draggable={false}
                onLoad={(e) => {
                  const target = e.currentTarget;
                  setNaturalSize({ w: target.naturalWidth, h: target.naturalHeight });
                }}
                style={{
                  width: renderedW || '100%',
                  height: renderedH || '100%',
                  left: VIEWPORT / 2 - renderedW / 2 + offset.x,
                  top: VIEWPORT / 2 - renderedH / 2 + offset.y,
                  maxWidth: 'none',
                }}
                className="absolute pointer-events-none"
              />
            )}

            {/* Circular Mask Overlay matching 1:1 avatar framing */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#C4A46A]"
              style={{ boxShadow: '0 0 0 9999px rgba(16, 22, 19, 0.56)' }}
            />
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-3 rounded-2xl bg-[#F5F4EF] px-3.5 py-2.5 dark:bg-[#1E2722]">
          <button
            type="button"
            onClick={() => handleZoomChange(zoom - 0.15)}
            className="rounded-lg p-1 text-[#414845] hover:bg-white cursor-pointer dark:text-[#C1C8C3] dark:hover:bg-[#171E1A]"
            title="Zoom Out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => handleZoomChange(Number(e.target.value))}
            className="flex-1 accent-[#193D32] cursor-pointer"
          />
          <button
            type="button"
            onClick={() => handleZoomChange(zoom + 0.15)}
            className="rounded-lg p-1 text-[#414845] hover:bg-white cursor-pointer dark:text-[#C1C8C3] dark:hover:bg-[#171E1A]"
            title="Zoom In"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
            className="rounded-lg p-1 text-[#414845] hover:bg-white cursor-pointer dark:text-[#C1C8C3] dark:hover:bg-[#171E1A]"
            title="Reset framing"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={uploading}>
            Cancel
          </Button>
          <Button type="button" onClick={handleCropConfirm} loading={uploading}>
            <Check className="h-4 w-4" />
            Crop &amp; Save Portrait
          </Button>
        </div>
      </div>
    </Modal>
  );
};
