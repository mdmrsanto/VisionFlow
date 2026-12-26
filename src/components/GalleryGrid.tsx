import React, { useEffect } from 'react';
import { Heart, Star, Check, Tag as TagIcon, Sparkles, Play, Eye, EyeOff, LayoutGrid, List, Columns3 } from 'lucide-react';
import { CustomTagCategory, ImageItem, ViewerSettings } from '../types';
import { TagPill } from './TagPill';
import { formatBytes } from '../utils/storage';

interface GalleryGridProps {
  images: ImageItem[];
  selectedIds: Set<string>;
  settings: ViewerSettings;
  customTagCategories: CustomTagCategory[];
  highlightedImageId?: string | null;
  onSelectImage: (item: ImageItem, isMulti: boolean, isRange: boolean) => void;
  onOpenViewer: (item: ImageItem) => void;
  onToggleFavorite: (id: string) => void;
  onContextMenu: (e: React.MouseEvent, item: ImageItem) => void;
}

export const GalleryGrid: React.FC<GalleryGridProps> = ({
  images,
  selectedIds,
  settings,
  customTagCategories,
  highlightedImageId,
  onSelectImage,
  onOpenViewer,
  onToggleFavorite,
  onContextMenu,
}) => {
  // Auto-scroll to highlighted image (e.g. after closing fullscreen viewer)
  useEffect(() => {
    if (!highlightedImageId) return;
    const el = document.getElementById(`image-card-${highlightedImageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedImageId]);

  // Sizing config based on user settings
  const gridColumns = {
    sm: 'grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5',
    md: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5',
    lg: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4',
    xl: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5',
  }[settings.thumbnailSize];

  const masonryColumns = {
    sm: 'columns-3 sm:columns-4 md:columns-6 lg:columns-8 gap-3',
    md: 'columns-2 sm:columns-3 md:columns-4 lg:columns-5 xl:columns-6 gap-3.5',
    lg: 'columns-1 sm:columns-2 md:columns-3 lg:columns-4 gap-4',
    xl: 'columns-1 sm:columns-2 md:columns-3 gap-5',
  }[settings.thumbnailSize];

  const isList = settings.galleryLayout === 'list' || settings.galleryLayout === 'compact';
  const isMasonry = settings.galleryLayout === 'masonry';

  if (isList) {
    return (
      <div className="flex flex-col p-4 space-y-1.5">
        <div className="grid grid-cols-12 gap-2 px-3 py-1.5 text-[11px] font-semibold uppercase text-zinc-500 border-b border-zinc-800/80">
          <div className="col-span-5 flex items-center gap-2">Name & Format</div>
          <div className="col-span-2 hidden md:block">Dimensions</div>
          <div className="col-span-2 hidden sm:block">Size & Views</div>
          <div className="col-span-2 hidden lg:block">Folder</div>
          <div className="col-span-1 text-right">Actions</div>
        </div>
        {images.map((item) => {
          const isSelected = selectedIds.has(item.id);
          const isHighlighted = highlightedImageId === item.id;
          return (
            <div
              key={item.id}
              id={`image-card-${item.id}`}
              onClick={(e) => {
                const isMulti = e.ctrlKey || e.metaKey;
                const isRange = e.shiftKey;
                if (isMulti || isRange) {
                  e.preventDefault();
                  onSelectImage(item, isMulti, isRange);
                } else {
                  if (selectedIds.has(item.id)) {
                    onOpenViewer(item);
                  } else {
                    onSelectImage(item, false, false);
                  }
                }
              }}
              onDoubleClick={(e) => {
                e.preventDefault();
                onOpenViewer(item);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                if (!selectedIds.has(item.id)) {
                  onSelectImage(item, false, false);
                }
                onContextMenu(e, item);
              }}
              className={`grid grid-cols-12 gap-2 items-center rounded-xl border p-2 transition-all cursor-pointer select-none ${
                isSelected
                  ? 'border-sky-500 bg-sky-950/20 ring-1 ring-sky-500/50'
                  : isHighlighted
                  ? 'border-amber-400 bg-amber-950/20 ring-2 ring-amber-400'
                  : 'border-zinc-800/70 bg-zinc-900/40 hover:bg-zinc-850/80 hover:border-zinc-700'
              }`}
            >
              <div className="col-span-5 flex items-center gap-2.5 min-w-0">
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectImage(item, true, e.shiftKey);
                  }}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-all ${
                    isSelected ? 'bg-sky-500 border-sky-400 text-white' : 'border-zinc-700 bg-zinc-800 text-transparent'
                  }`}
                >
                  <Check className="h-3 w-3 stroke-[3]" />
                </div>
                <div className="h-10 w-14 shrink-0 rounded-lg overflow-hidden bg-black/60 border border-zinc-800">
                  <img
                    src={item.thumbnailSrc || item.src}
                    alt={item.name}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-white">{item.name}</p>
                  <span className="rounded bg-zinc-800 px-1.5 py-0.2 text-[9px] font-bold uppercase text-sky-400">
                    {item.format}
                  </span>
                </div>
              </div>

              <div className="col-span-2 hidden md:block text-xs font-mono text-zinc-400">
                {item.width} × {item.height}
              </div>

              <div className="col-span-2 hidden sm:block text-xs text-zinc-400">
                <span>{formatBytes(item.size)}</span>
                {Boolean(item.viewCount && item.viewCount > 0) && (
                  <span className="ml-2 font-mono text-amber-300">👁️ {item.viewCount}</span>
                )}
              </div>

              <div className="col-span-2 hidden lg:block text-xs text-zinc-400 truncate">
                {item.folder}
              </div>

              <div className="col-span-1 flex items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(item.id);
                  }}
                  className="p-1 rounded text-zinc-400 hover:text-white"
                >
                  <Heart className={`h-3.5 w-3.5 ${item.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className={isMasonry ? `${masonryColumns} p-4` : `grid ${gridColumns} p-4`}>
      {images.map((item, index) => {
        const isSelected = selectedIds.has(item.id);
        const isHighlighted = highlightedImageId === item.id;

        return (
          <div
            key={item.id}
            id={`image-card-${item.id}`}
            onClick={(e) => {
              const isMulti = e.ctrlKey || e.metaKey;
              const isRange = e.shiftKey;
              if (isMulti || isRange) {
                e.preventDefault();
                onSelectImage(item, isMulti, isRange);
              } else {
                if (selectedIds.has(item.id)) {
                  onOpenViewer(item);
                } else {
                  onSelectImage(item, false, false);
                }
              }
            }}
            onDoubleClick={(e) => {
              e.preventDefault();
              onOpenViewer(item);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              if (!selectedIds.has(item.id)) {
                onSelectImage(item, false, false);
              }
              onContextMenu(e, item);
            }}
            className={`group relative flex flex-col rounded-xl border bg-zinc-900/60 overflow-hidden cursor-pointer transition-all select-none ${
              isMasonry ? 'break-inside-avoid mb-3.5' : ''
            } ${
              isSelected
                ? 'border-sky-500 ring-2 ring-sky-500/50 shadow-lg shadow-sky-500/10'
                : isHighlighted
                ? 'border-amber-400 ring-2 ring-amber-400 shadow-xl shadow-amber-500/20 scale-[1.02]'
                : 'border-zinc-800/80 hover:border-zinc-700 hover:shadow-md'
            }`}
          >
            {/* Image Thumbnail Container */}
            <div className={`relative w-full bg-zinc-950 overflow-hidden ${isMasonry ? '' : 'aspect-square'}`}>
              {item.format === 'mp4' || item.format === 'webm' || item.animationType === 'video' ? (
                <video
                  src={item.src}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  style={{
                    transform: `rotate(${item.rotation || 0}deg) scaleX(${item.flipH ? -1 : 1}) scaleY(${item.flipV ? -1 : 1})`,
                  }}
                />
              ) : (
                <img
                  src={item.thumbnailSrc || item.src}
                  alt={item.name}
                  loading="lazy"
                  decoding="async"
                  className={isMasonry ? 'w-full h-auto object-cover transition-transform duration-300 group-hover:scale-105' : 'h-full w-full object-cover transition-transform duration-300 group-hover:scale-105'}
                  style={{
                    transform: `rotate(${item.rotation || 0}deg) scaleX(${item.flipH ? -1 : 1}) scaleY(${item.flipV ? -1 : 1})`,
                  }}
                />
              )}

              {/* Selection Checkbox */}
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectImage(item, true, e.shiftKey);
                }}
                className={`absolute top-2 left-2 z-10 flex h-6 w-6 items-center justify-center rounded-lg border backdrop-blur-sm transition-all ${
                  isSelected
                    ? 'bg-sky-500 border-sky-400 text-white shadow-sm'
                    : 'bg-black/50 border-white/30 text-transparent opacity-0 group-hover:opacity-100 hover:scale-110'
                }`}
              >
                <Check className="h-3.5 w-3.5 stroke-[3]" />
              </div>

              {/* Format Badge & View Count Indicator */}
              <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5">
                {Boolean(item.viewCount && item.viewCount > 0) && (
                  <span
                    className="rounded-md bg-black/75 backdrop-blur-sm border border-amber-500/40 px-1.5 py-0.5 text-[9px] font-mono font-semibold text-amber-300 flex items-center gap-1 shadow-xs"
                    title={`Viewed ${item.viewCount} times`}
                  >
                    <Eye className="h-2.5 w-2.5 text-amber-400" />
                    <span>{item.viewCount}</span>
                  </span>
                )}
                {item.isAnimated ||
                item.format === 'gif' ||
                item.format === 'apng' ||
                item.format === 'mp4' ||
                item.format === 'webm' ||
                (item.format === 'webp' && (item.animationType === 'webp' || item.name.toLowerCase().includes('anim'))) ||
                (item.format === 'svg' && item.animationType === 'svg') ? (
                  <span className="rounded-md bg-emerald-950/85 backdrop-blur-sm border border-emerald-500/50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300 flex items-center gap-1 shadow-sm">
                    <Play className="h-2.5 w-2.5 fill-emerald-400 text-emerald-400" />
                    {item.format === 'gif'
                      ? 'GIF'
                      : item.format === 'apng'
                      ? 'APNG'
                      : item.format === 'webp'
                      ? 'WEBP ANIM'
                      : item.format === 'svg'
                      ? 'SVG ANIM'
                      : item.format.toUpperCase()}
                  </span>
                ) : (
                  <span className="rounded-md bg-black/60 backdrop-blur-sm border border-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-zinc-300">
                    {item.format}
                  </span>
                )}
              </div>

              {/* Quick Favorite Overlay Button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(item.id);
                }}
                className={`absolute bottom-2 right-2 z-10 flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-sm border transition-all ${
                  item.isFavorite
                    ? 'bg-rose-500 border-rose-400 text-white shadow-sm'
                    : 'bg-black/50 border-white/30 text-zinc-300 opacity-0 group-hover:opacity-100 hover:scale-110 hover:text-white'
                }`}
                title="Toggle favorite"
              >
                <Heart className={`h-3.5 w-3.5 ${item.isFavorite ? 'fill-white' : ''}`} />
              </button>

              {/* Hover Dimension / Size Badge */}
              <div className="absolute bottom-2 left-2 z-10 hidden sm:flex items-center gap-1 rounded bg-black/70 backdrop-blur-sm px-1.5 py-0.5 text-[10px] font-mono text-zinc-300 opacity-0 group-hover:opacity-100 transition-opacity">
                <span>{item.width}×{item.height}</span>
              </div>
            </div>

            {/* Meta Details */}
            <div className="p-2.5 text-xs flex flex-col justify-between flex-1">
              <div>
                <p className="font-medium text-zinc-200 truncate" title={item.name}>
                  {item.name}
                </p>
                <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-400">
                  <span className="truncate">{item.folder}</span>
                  <span className="shrink-0">{formatBytes(item.size)}</span>
                </div>
              </div>

              {/* Tags snippet */}
              {item.tags && item.tags.length > 0 && settings.thumbnailSize !== 'sm' && (
                <div className="mt-2 flex flex-wrap gap-1 overflow-hidden max-h-5">
                  {item.tags.slice(0, 3).map((t) => (
                    <TagPill
                      key={t.name}
                      name={t.name}
                      category={t.category}
                      customCategories={customTagCategories}
                      size="xs"
                    />
                  ))}
                  {item.tags.length > 3 && (
                    <span className="text-[10px] text-zinc-500 self-center">
                      +{item.tags.length - 3}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
