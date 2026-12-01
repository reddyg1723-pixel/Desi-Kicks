import { useEffect, useMemo, useRef, useState } from 'react';
import type { ModelViewerElement } from '@google/model-viewer';
import { Icon } from './ui/Icon';
import {
  getSizeScaleString,
  resolveFootwear3DProfile,
  type ShoeStance,
} from '../lib/footwear3dProfile';
import type { ProductGender } from '../types/product';

type Footwear3DModule = typeof import('../lib/footwear3d');

let enginePromise: Promise<[unknown, Footwear3DModule]> | null = null;

function ensure3DEngineLoaded(): Promise<[unknown, Footwear3DModule]> {
  if (!enginePromise) {
    enginePromise = Promise.all([
      typeof window !== 'undefined' && window.customElements?.get('model-viewer')
        ? Promise.resolve()
        : import('@google/model-viewer'),
      import('../lib/footwear3d'),
    ]);
  }
  return enginePromise;
}

export interface Footwear3DViewerProps {
  isOpen: boolean;
  onClose: () => void;
  productName: string;
  category?: string;
  subcategory?: string;
  gender?: ProductGender;
  availableSizes?: string[];
  posterImage: string;
  modelGlb?: string;
  singleModelGlb?: string;
  selectedSize?: string;
  onSizeChange?: (size: string) => void;
}

function Footwear3DViewerModal({
  onClose,
  productName,
  category,
  subcategory,
  gender,
  availableSizes,
  posterImage,
  modelGlb,
  singleModelGlb,
  selectedSize = 'UK 8',
  onSizeChange,
}: Omit<Footwear3DViewerProps, 'isOpen'>) {
  const modelViewerRef = useRef<ModelViewerElement | null>(null);

  const profile = useMemo(
    () =>
      resolveFootwear3DProfile({
        productName,
        category,
        subcategory,
        gender,
        availableSizes,
      }),
    [productName, category, subcategory, gender, availableSizes]
  );

  const [stance, setStance] = useState<ShoeStance>('pair');
  const [activeGlbUrl, setActiveGlbUrl] = useState<string | null>(null);
  const [isEngineReady, setIsEngineReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [localSize, setLocalSize] = useState(selectedSize);

  const activeSize = onSizeChange ? selectedSize : localSize;
  const activeScale = getSizeScaleString(activeSize, profile.genderScaleFactor);

  // Dynamically import @google/model-viewer + Three.js GLB stance builder only when opened
  useEffect(() => {
    let cancelled = false;

    ensure3DEngineLoaded()
      .then(async ([, builder]) => {
        if (cancelled) return;
        setIsEngineReady(true);

        const resolvedUrl = await builder.getFootwearStanceGlbUrl({
          stance,
          profile,
          productName,
          customModelGlb: modelGlb,
          customSingleGlb: singleModelGlb,
        });

        if (!cancelled) {
          setActiveGlbUrl(resolvedUrl);
        }
      })
      .catch((err) => {
        console.error('[Footwear3DViewer] Initialization failed:', err);
        if (!cancelled) {
          setIsLoading(false);
          setHasError(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [stance, profile, productName, modelGlb, singleModelGlb, retryCount]);

  // Close on Escape key & lock background scroll
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  // Attach <model-viewer> load and error event listeners
  useEffect(() => {
    if (!isEngineReady || !activeGlbUrl) return;
    const el = modelViewerRef.current;
    if (!el) return;

    const handleLoad = () => {
      setIsLoading(false);
      setHasError(false);
    };

    const handleError = () => {
      setIsLoading(false);
      setHasError(true);
    };

    el.addEventListener('load', handleLoad);
    el.addEventListener('error', handleError);

    let rafId: number | null = null;
    if (el.loaded) {
      rafId = requestAnimationFrame(() => {
        setIsLoading(false);
        setHasError(false);
      });
    }

    return () => {
      el.removeEventListener('load', handleLoad);
      el.removeEventListener('error', handleError);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [isEngineReady, activeGlbUrl, retryCount]);

  const handleResetAngle = () => {
    const el = modelViewerRef.current;
    if (!el) return;
    el.resetTurntableRotation?.();
    el.cameraOrbit = profile.defaultOrbit;
    el.jumpCameraToGoal?.();
  };

  const handleStanceChange = (nextStance: ShoeStance) => {
    if (nextStance === stance) return;
    setIsLoading(true);
    setHasError(false);
    setActiveGlbUrl(null);
    setStance(nextStance);
  };

  const handleSizeSelect = (size: string) => {
    setLocalSize(size);
    onSizeChange?.(size);
  };

  const handleRetry = () => {
    setIsLoading(true);
    setHasError(false);
    setActiveGlbUrl(null);
    setRetryCount((c) => c + 1);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`${productName} 3D Viewer`}
    >
      {/* Clickable Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 cursor-pointer"
        aria-hidden="true"
      />

      {/* Light Glassmorphic CraftYourSole-Themed Modal Card */}
      <div className="relative z-10 w-full max-w-4xl bg-white/80 backdrop-blur-xl rounded-3xl border border-white/60 ring-1 ring-black/5 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.35)] overflow-hidden flex flex-col text-gray-900">
        {/* Clean Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-gray-200/60 bg-white/50 backdrop-blur-md">
          <div className="min-w-0">
            <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-primary mb-0.5">
              {category || profile.silhouetteLabel} • 3D View
            </span>
            <h2 className="text-base sm:text-lg font-black text-gray-900 truncate">
              {productName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close 3D Viewer"
            className="w-9 h-9 rounded-full bg-white/75 hover:bg-white border border-gray-200/70 text-gray-600 hover:text-gray-900 flex items-center justify-center transition-colors shrink-0 cursor-pointer backdrop-blur-sm shadow-sm"
          >
            <Icon name="close" className="w-4 h-4" />
          </button>
        </div>

        {/* 3D Studio Stage */}
        <div className="relative w-full h-[54vh] min-h-[340px] max-h-[540px] bg-gradient-to-b from-white/40 via-stone-50/55 to-stone-100/70 select-none">
          {/* Top-Left Minimal Reset Control */}
          <div className="absolute top-4 left-4 z-20 flex items-center">
            <button
              type="button"
              onClick={handleResetAngle}
              disabled={!isEngineReady || hasError}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-white/75 hover:bg-white/95 border border-white/80 ring-1 ring-black/5 text-gray-700 hover:text-gray-900 backdrop-blur-md shadow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Icon name="refresh" className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          {/* <model-viewer> Web Component */}
          {isEngineReady && activeGlbUrl && !hasError && (
            <model-viewer
              key={`${activeGlbUrl}-${retryCount}`}
              ref={modelViewerRef}
              src={activeGlbUrl}
              alt={`${productName} 3D model`}
              poster={posterImage}
              camera-controls
              touch-action="pan-y"
              auto-rotate
              rotation-per-second="25deg"
              camera-orbit={profile.defaultOrbit}
              shadow-intensity="1.2"
              shadow-softness="0.85"
              exposure="1.05"
              loading="eager"
              scale={activeScale}
              style={{ width: '100%', height: '100%', backgroundColor: 'transparent' }}
            />
          )}

          {/* Subtle Bottom Canvas Hint */}
          {isEngineReady && activeGlbUrl && !isLoading && !hasError && (
            <div className="pointer-events-none absolute bottom-3 inset-x-0 flex justify-center z-10">
              <span className="px-3 py-1 rounded-full bg-white/70 backdrop-blur-md border border-white/70 ring-1 ring-black/5 text-[11px] font-medium text-gray-600 shadow-sm">
                Drag to rotate • Pinch or scroll to zoom
              </span>
            </div>
          )}

          {/* Loading State Overlay */}
          {(!isEngineReady || !activeGlbUrl || isLoading) && !hasError && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/45 backdrop-blur-sm pointer-events-none px-4 text-center">
              <div className="w-9 h-9 rounded-full border-2 border-gray-200 border-t-primary animate-spin mb-2.5" />
              <p className="text-xs font-bold text-gray-800">
                Loading 3D view...
              </p>
            </div>
          )}

          {/* Error Fallback Overlay with Product Poster Image */}
          {hasError && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/75 backdrop-blur-md p-6 text-center">
              <div className="relative w-44 h-44 sm:w-52 sm:h-52 rounded-2xl overflow-hidden border border-white/80 shadow-md mb-4 bg-white">
                <img
                  src={posterImage}
                  alt={productName}
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="text-sm font-bold text-gray-900 mb-1">
                3D model preview unavailable
              </p>
              <button
                type="button"
                onClick={handleRetry}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Icon name="refresh" className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}
        </div>

        {/* Simple Glassmorphic Footer: Pair / Left / Right + Size Selector */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-gray-200/60 bg-white/55 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Switch between Both Shoes, Left Shoe, and Right Shoe */}
          <div
            className="inline-flex items-center rounded-xl bg-gray-900/5 border border-gray-200/70 backdrop-blur-sm p-1"
            role="group"
            aria-label="Switch between pair, left shoe, and right shoe"
          >
            {(
              [
                { id: 'pair', label: 'Pair' },
                { id: 'left', label: 'Left' },
                { id: 'right', label: 'Right' },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => handleStanceChange(option.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  stance === option.id
                    ? 'bg-gray-900 text-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {/* Synced UK Size Pills */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <span className="text-[11px] font-bold text-gray-600 mr-1">
              Size:
            </span>
            {profile.sizes.map((size) => {
              const isSelected = activeSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => handleSizeSelect(size)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-primary text-white border-primary shadow-sm'
                      : 'bg-white/75 text-gray-700 border-gray-200/80 hover:border-gray-300 hover:bg-white'
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Footwear3DViewer({ isOpen, ...props }: Footwear3DViewerProps) {
  if (!isOpen) return null;
  return <Footwear3DViewerModal {...props} />;
}
