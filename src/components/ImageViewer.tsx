import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  X, 
  ChevronLeft, 
  ChevronRight, 
  ZoomIn, 
  ZoomOut, 
  Maximize, 
  RotateCw, 
  RotateCcw, 
  FlipHorizontal, 
  FlipVertical, 
  Heart, 
  Tag as TagIcon, 
  Info, 
  Download, 
  Trash2, 
  Sparkles,
  Sliders,
  Play,
  Pause,
  Grid,
  Maximize2,
  SkipForward,
  SkipBack,
  Repeat,
  Camera,
  Check,
  Film,
  Folder,
  ArrowDownToLine,
  ArrowUpToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  GripHorizontal,
  GripVertical,
  Pin,
  PinOff,
  BookOpen,
  Columns,
  Copy,
  ChevronDown,
  Settings
} from 'lucide-react';
import { CustomTagCategory, ImageItem, ViewerSettings, FitMode } from '../types';
import { formatBytes, preloader } from '../utils/storage';
import { TagPill } from './TagPill';
import { ImageViewerSettingsModal } from './ImageViewerSettingsModal';

interface ImageViewerProps {
  images: ImageItem[];
  currentIndex: number;
  settings: ViewerSettings;
  customTagCategories: CustomTagCategory[];
  onClose: () => void;
  onNavigate: (index: number) => void;
  onToggleFavorite: (id: string) => void;
  onOpenTagModal: (item: ImageItem) => void;
  onDeleteImage: (id: string) => void;
  onUpdateTransforms: (id: string, updates: { rotation?: number; flipH?: boolean; flipV?: boolean }) => void;
  onUpdateSetting?: <K extends keyof ViewerSettings>(key: K, value: ViewerSettings[K]) => void;
}

export const ImageViewer: React.FC<ImageViewerProps> = ({
  images,
  currentIndex,
  settings,
  customTagCategories,
  onClose,
  onNavigate,
  onToggleFavorite,
  onOpenTagModal,
  onDeleteImage,
  onUpdateTransforms,
  onUpdateSetting,
}) => {
  const currentImage = images[currentIndex];

  // Viewer view state
  const [scale, setScale] = useState<number>(1);
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragDistanceRef = useRef<number>(0);
  const dragStartCoordsRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Persistent user preferences
  const [showInfo, setShowInfo] = useState<boolean>(() => settings.showExifInViewer ?? false);
  const [showAnimControls, setShowAnimControls] = useState<boolean>(() => settings.showAnimControls ?? false);

  const handleToggleInfo = () => {
    const next = !showInfo;
    setShowInfo(next);
    onUpdateSetting?.('showExifInViewer', next);
  };

  const handleToggleAnimControls = () => {
    const next = !showAnimControls;
    setShowAnimControls(next);
    onUpdateSetting?.('showAnimControls', next);
  };

  const [dockPosition, setDockPosition] = useState<'bottom' | 'top' | 'left' | 'right'>(
    () => (localStorage.getItem('vf_filmstrip_dock') as any) || settings.filmstripPosition || 'bottom'
  );
  const [showFilmstrip, setShowFilmstrip] = useState<boolean>(
    () => localStorage.getItem('vf_filmstrip_visible') !== 'false' && settings.filmstripVisible !== false
  );
  const [filmstripSize, setFilmstripSize] = useState<number>(
    () => Number(localStorage.getItem('vf_filmstrip_size')) || settings.filmstripSize || 72
  );
  const [isResizingFilmstrip, setIsResizingFilmstrip] = useState<boolean>(false);
  const activeThumbRef = useRef<HTMLButtonElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const [isHighResLoaded, setIsHighResLoaded] = useState<boolean>(false);

  const handleSetDockPosition = (pos: 'bottom' | 'top' | 'left' | 'right') => {
    setDockPosition(pos);
    localStorage.setItem('vf_filmstrip_dock', pos);
    onUpdateSetting?.('filmstripPosition', pos);
    if ((pos === 'left' || pos === 'right') && filmstripSize < 80) {
      setFilmstripSize(110);
      localStorage.setItem('vf_filmstrip_size', '110');
      onUpdateSetting?.('filmstripSize', 110);
    } else if ((pos === 'bottom' || pos === 'top') && filmstripSize > 130) {
      setFilmstripSize(88);
      localStorage.setItem('vf_filmstrip_size', '88');
      onUpdateSetting?.('filmstripSize', 88);
    }
  };

  const handleToggleFilmstrip = () => {
    setShowFilmstrip((prev) => {
      const next = !prev;
      localStorage.setItem('vf_filmstrip_visible', String(next));
      onUpdateSetting?.('filmstripVisible', next);
      return next;
    });
  };

  const handleSetFilmstripSize = (size: number) => {
    setFilmstripSize(size);
    localStorage.setItem('vf_filmstrip_size', String(size));
    onUpdateSetting?.('filmstripSize', size);
  };
  const [isPlayingSlideshow, setIsPlayingSlideshow] = useState<boolean>(false);

  // Fit Mode state
  const [fitMode, setFitMode] = useState<FitMode>(
    () => (localStorage.getItem('vf_fit_mode') as FitMode) || settings.fitMode || 'contain'
  );
  const [isFitModeMenuOpen, setIsFitModeMenuOpen] = useState<boolean>(false);

  const handleSetFitMode = (mode: FitMode) => {
    setFitMode(mode);
    localStorage.setItem('vf_fit_mode', mode);
    onUpdateSetting?.('fitMode', mode);
    setScale(1);
    setPosition({ x: 0, y: 0 });
    setIsFitModeMenuOpen(false);
  };

  // Header Pinning state
  const [isHeaderPinned, setIsHeaderPinned] = useState<boolean>(
    () => localStorage.getItem('vf_viewer_header_pinned') === 'true' || settings.viewerHeaderPinned || false
  );

  const handleTogglePinHeader = () => {
    setIsHeaderPinned((prev) => {
      const next = !prev;
      localStorage.setItem('vf_viewer_header_pinned', String(next));
      onUpdateSetting?.('viewerHeaderPinned', next);
      if (next) setAreControlsVisible(true);
      return next;
    });
  };

  // Side Navigation Zones Width (percentage 10% to 40%)
  const [navZoneWidthPercent, setNavZoneWidthPercent] = useState<number>(
    () => Number(localStorage.getItem('vf_nav_zone_width')) || settings.viewerNavZoneWidthPercent || 20
  );

  const handleSetNavZoneWidth = (width: number) => {
    setNavZoneWidthPercent(width);
    localStorage.setItem('vf_nav_zone_width', String(width));
    onUpdateSetting?.('viewerNavZoneWidthPercent', width);
  };

  // Universal Viewer Right-Click Context Menu & Toast state
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);
  const [isViewerSettingsOpen, setIsViewerSettingsOpen] = useState<boolean>(false);

  // Webtoon continuous vertical reader ref & programmatic scroll sentinel
  const webtoonContainerRef = useRef<HTMLDivElement>(null);
  const isProgrammaticScrollRef = useRef<boolean>(false);

  // Close context menu on outside mousedown
  useEffect(() => {
    if (!contextMenuPos) return;
    const handleGlobalMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('#viewer-context-menu')) {
        setContextMenuPos(null);
      }
    };
    window.addEventListener('mousedown', handleGlobalMouseDown);
    return () => window.removeEventListener('mousedown', handleGlobalMouseDown);
  }, [contextMenuPos]);

  // Close fit mode dropdown on outside mousedown
  useEffect(() => {
    if (!isFitModeMenuOpen) return;
    const handleGlobalMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('#viewer-fitmode-menu')) {
        setIsFitModeMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleGlobalMouseDown);
    return () => window.removeEventListener('mousedown', handleGlobalMouseDown);
  }, [isFitModeMenuOpen]);

  const handleOpenContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 265;
    const menuHeight = 520;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 12);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 12);
    setContextMenuPos({ x: Math.max(10, x), y: Math.max(10, y) });
  };

  const copyCurrentImageToClipboard = async () => {
    if (!currentImage) return;
    try {
      const response = await fetch(currentImage.src);
      const blob = await response.blob();
      await navigator.clipboard.write([
        new ClipboardItem({ [blob.type || 'image/png']: blob })
      ]);
      setCopiedNotice('Image copied to clipboard!');
      setTimeout(() => setCopiedNotice(null), 2500);
    } catch {
      try {
        await navigator.clipboard.writeText(currentImage.path || currentImage.src);
        setCopiedNotice('File path copied to clipboard!');
        setTimeout(() => setCopiedNotice(null), 2500);
      } catch {
        setCopiedNotice('Failed to copy');
        setTimeout(() => setCopiedNotice(null), 2000);
      }
    }
  };

  const copyFilePath = async () => {
    if (!currentImage) return;
    try {
      await navigator.clipboard.writeText(currentImage.path || currentImage.src);
      setCopiedNotice('File path copied to clipboard!');
      setTimeout(() => setCopiedNotice(null), 2500);
    } catch {
      setCopiedNotice('Failed to copy path');
      setTimeout(() => setCopiedNotice(null), 2000);
    }
  };

  const copyFileName = async () => {
    if (!currentImage) return;
    try {
      await navigator.clipboard.writeText(currentImage.name);
      setCopiedNotice('File name copied to clipboard!');
      setTimeout(() => setCopiedNotice(null), 2500);
    } catch {
      setCopiedNotice('Failed to copy name');
      setTimeout(() => setCopiedNotice(null), 2000);
    }
  };

  // Animation controls state
  const isAnimated = Boolean(
    currentImage?.isAnimated ||
    currentImage?.format === 'gif' ||
    currentImage?.format === 'apng' ||
    currentImage?.format === 'mp4' ||
    currentImage?.format === 'webm' ||
    (currentImage?.format === 'webp' && (currentImage?.animationType === 'webp' || currentImage?.name.toLowerCase().includes('anim'))) ||
    (currentImage?.format === 'svg' && currentImage?.animationType === 'svg') ||
    (currentImage?.tags && currentImage?.tags.some((t) => t.name.toLowerCase() === 'animated'))
  );

  const isVideo = Boolean(
    currentImage?.format === 'mp4' || 
    currentImage?.format === 'webm' || 
    currentImage?.animationType === 'video'
  );

  const [isAnimPlaying, setIsAnimPlaying] = useState<boolean>(settings.autoplayAnimations !== false);
  const [animSpeed, setAnimSpeed] = useState<number>(1);
  const [isAnimLooping, setIsAnimLooping] = useState<boolean>(settings.loopAnimations !== false);
  const [frozenSnapshotUrl, setFrozenSnapshotUrl] = useState<string | null>(null);
  const [snapshotNotice, setSnapshotNotice] = useState<string | null>(null);

  const imgRef = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Rotation & flip local overrides
  const [rotation, setRotation] = useState<number>(currentImage?.rotation || 0);
  const [flipH, setFlipH] = useState<boolean>(currentImage?.flipH || false);
  const [flipV, setFlipV] = useState<boolean>(currentImage?.flipV || false);

  const containerRef = useRef<HTMLDivElement>(null);
  const touchDistanceRef = useRef<number | null>(null);

  // Lock body scroll while viewer is open
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Controls auto-hide on inactivity (bypassed if header is pinned)
  const [areControlsVisible, setAreControlsVisible] = useState<boolean>(true);
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const resetControlsTimer = useCallback(() => {
    setAreControlsVisible(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    if (isHeaderPinned) return;
    controlsTimeoutRef.current = setTimeout(() => {
      setAreControlsVisible(false);
    }, (settings.autoHideControlsDelay || 2.5) * 1000);
  }, [settings.autoHideControlsDelay, isHeaderPinned]);

  useEffect(() => {
    resetControlsTimer();
    return () => {
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [resetControlsTimer, currentIndex]);

  // Webtoon continuous vertical reader scroll synchronization
  useEffect(() => {
    if (fitMode === 'webtoon') {
      if (isProgrammaticScrollRef.current) return;
      const targetEl = document.getElementById(`webtoon-item-${currentIndex}`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [currentIndex, fitMode]);

  const handleWebtoonScroll = useCallback(() => {
    if (!webtoonContainerRef.current || fitMode !== 'webtoon') return;
    if (scrollRafRef.current !== null) return;

    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const container = webtoonContainerRef.current;
      if (!container) return;
      const viewportHeight = container.clientHeight;

      const windowStart = Math.max(0, currentIndex - 15);
      const windowEnd = Math.min(images.length - 1, currentIndex + 15);

      let closestIndex = currentIndex;
      let minDistance = Infinity;

      for (let i = windowStart; i <= windowEnd; i++) {
        const el = document.getElementById(`webtoon-item-${i}`);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const parentRect = container.getBoundingClientRect();
        const relativeTop = rect.top - parentRect.top;
        const distance = Math.abs(relativeTop - viewportHeight * 0.2);
        if (distance < minDistance) {
          minDistance = distance;
          closestIndex = i;
        }
      }

      if (closestIndex !== currentIndex) {
        isProgrammaticScrollRef.current = true;
        onNavigate(closestIndex);
        setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 120);
      }
    });
  }, [currentIndex, fitMode, images.length, onNavigate]);

  // Auto-scroll active thumbnail into view
  useEffect(() => {
    if (activeThumbRef.current) {
      activeThumbRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'center',
      });
    }
  }, [currentIndex, dockPosition, showFilmstrip]);

  // Drag resize filmstrip
  useEffect(() => {
    if (!isResizingFilmstrip) return;

    const handleMouseMoveResize = (e: MouseEvent) => {
      if (dockPosition === 'bottom') {
        const newH = window.innerHeight - e.clientY;
        if (newH >= 48 && newH <= 220) handleSetFilmstripSize(newH);
      } else if (dockPosition === 'top') {
        const newH = e.clientY - 44;
        if (newH >= 48 && newH <= 220) handleSetFilmstripSize(newH);
      } else if (dockPosition === 'left') {
        const newW = e.clientX;
        if (newW >= 60 && newW <= 280) handleSetFilmstripSize(newW);
      } else if (dockPosition === 'right') {
        const newW = window.innerWidth - e.clientX;
        if (newW >= 60 && newW <= 280) handleSetFilmstripSize(newW);
      }
    };

    const handleMouseUpResize = () => {
      setIsResizingFilmstrip(false);
    };

    window.addEventListener('mousemove', handleMouseMoveResize);
    window.addEventListener('mouseup', handleMouseUpResize);
    return () => {
      window.removeEventListener('mousemove', handleMouseMoveResize);
      window.removeEventListener('mouseup', handleMouseUpResize);
    };
  }, [isResizingFilmstrip, dockPosition]);

  // Sync transforms and reset animation state when current image changes
  useEffect(() => {
    if (currentImage) {
      setRotation(currentImage.rotation || 0);
      setFlipH(currentImage.flipH || false);
      setFlipV(currentImage.flipV || false);
      setScale(1);
      setPosition({ x: 0, y: 0 });
      setIsAnimPlaying(settings.autoplayAnimations !== false);
      setFrozenSnapshotUrl(null);
      setAnimSpeed(1);
      setIsHighResLoaded(false);
    }
  }, [currentIndex, currentImage, settings.autoplayAnimations]);

  // Preload ahead and behind based on settings.maxPreloadImages and settings.maxMemoryCacheMb
  useEffect(() => {
    if (!images.length) return;
    const maxPreload = settings.maxPreloadImages;
    preloader.setMaxCache(maxPreload, settings.maxMemoryCacheMb || 250);

    const urlsToPreload: string[] = [];
    for (let i = 1; i <= maxPreload; i++) {
      const nextIdx = (currentIndex + i) % images.length;
      const prevIdx = (currentIndex - i + images.length) % images.length;
      if (images[nextIdx]?.src) urlsToPreload.push(images[nextIdx].src);
      if (images[prevIdx]?.src) urlsToPreload.push(images[prevIdx].src);
    }
    preloader.preload(urlsToPreload);
  }, [currentIndex, images, settings.maxPreloadImages, settings.maxMemoryCacheMb]);

  // Navigation helpers
  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      onNavigate(currentIndex - 1);
    } else if (settings.loopNavigation) {
      onNavigate(images.length - 1);
    }
  }, [currentIndex, images.length, onNavigate, settings.loopNavigation]);

  const handleNext = useCallback(() => {
    if (currentIndex < images.length - 1) {
      onNavigate(currentIndex + 1);
    } else if (settings.loopNavigation) {
      onNavigate(0);
    }
  }, [currentIndex, images.length, onNavigate, settings.loopNavigation]);

  // Slideshow timer
  useEffect(() => {
    if (!isPlayingSlideshow) return;
    const interval = setInterval(() => {
      handleNext();
    }, 3500);
    return () => clearInterval(interval);
  }, [isPlayingSlideshow, handleNext]);

  // Zoom helpers
  const zoomIn = () => {
    setScale((prev) => Math.min(prev * (1 + settings.zoomStep), 32));
  };

  const zoomOut = () => {
    setScale((prev) => Math.max(prev * (1 - settings.zoomStep), 0.05));
  };

  const resetZoom = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
    if (fitMode !== 'contain') {
      handleSetFitMode('contain');
    }
  };

  const setActualSize = () => {
    handleSetFitMode('original');
  };

  // Rotation & flip helpers
  const handleRotateCW = () => {
    const newRot = (rotation + 90) % 360;
    setRotation(newRot);
    if (currentImage) onUpdateTransforms(currentImage.id, { rotation: newRot });
  };

  const handleRotateCCW = () => {
    const newRot = (rotation - 90 + 360) % 360;
    setRotation(newRot);
    if (currentImage) onUpdateTransforms(currentImage.id, { rotation: newRot });
  };

  const handleToggleFlipH = () => {
    const next = !flipH;
    setFlipH(next);
    if (currentImage) onUpdateTransforms(currentImage.id, { flipH: next });
  };

  const handleToggleFlipV = () => {
    const next = !flipV;
    setFlipV(next);
    if (currentImage) onUpdateTransforms(currentImage.id, { flipV: next });
  };

  // Mouse wheel handling (Zoom vs Navigate vs Pan)
  const handleWheel = (e: React.WheelEvent) => {
    // If scrolling over context menu, settings modal, or any popover, allow native scrolling and DO NOT zoom image!
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.closest('#viewer-context-menu') ||
        target.closest('#viewer-settings-modal') ||
        target.closest('#viewer-settings-modal-backdrop') ||
        target.closest('#viewer-fitmode-menu') ||
        target.closest('.prevent-viewer-wheel'))
    ) {
      return;
    }

    e.preventDefault();
    if (settings.mouseWheelAction === 'zoom') {
      const factor = e.deltaY < 0 ? 1 + settings.zoomStep : 1 - settings.zoomStep;
      setScale((prev) => Math.min(Math.max(prev * factor, 0.05), 32));
    } else if (settings.mouseWheelAction === 'navigate') {
      if (e.deltaY > 20) handleNext();
      else if (e.deltaY < -20) handlePrev();
    } else if (settings.mouseWheelAction === 'pan') {
      setPosition((prev) => ({ ...prev, y: prev.y - e.deltaY }));
    }
  };

  // Mouse drag panning
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0) { // Left click
      setIsDragging(true);
      dragStartCoordsRef.current = { x: e.clientX, y: e.clientY };
      dragDistanceRef.current = 0;
      setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
    } else if (e.button === 1) { // Middle click
      e.preventDefault();
      if (settings.middleClickAction === 'resetZoom') resetZoom();
      else if (settings.middleClickAction === 'closeViewer') onClose();
      else if (settings.middleClickAction === 'toggleFit') {
        setScale((prev) => (prev === 1 ? 2 : 1));
      }
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      dragDistanceRef.current = Math.hypot(
        e.clientX - dragStartCoordsRef.current.x,
        e.clientY - dragStartCoordsRef.current.y
      );
      setPosition({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (settings.doubleClickAction === 'toggleZoom') {
      setScale((prev) => (prev <= 1 ? 2.2 : 1));
      setPosition({ x: 0, y: 0 });
    } else if (settings.doubleClickAction === 'fullscreen') {
      if (!document.fullscreenElement) {
        containerRef.current?.requestFullscreen?.();
      } else {
        document.exitFullscreen?.();
      }
    } else if (settings.doubleClickAction === 'reset') {
      resetZoom();
    } else if (settings.doubleClickAction === 'openInfo') {
      handleToggleInfo();
    }
  };

  // Touch gesture support (Pinch zoom & Swipe navigate)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setIsDragging(true);
      setDragStart({ x: e.touches[0].clientX - position.x, y: e.touches[0].clientY - position.y });
    } else if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      touchDistanceRef.current = dist;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && isDragging) {
      setPosition({
        x: e.touches[0].clientX - dragStart.x,
        y: e.touches[0].clientY - dragStart.y,
      });
    } else if (e.touches.length === 2 && touchDistanceRef.current !== null) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const diff = dist - touchDistanceRef.current;
      setScale((prev) => Math.min(Math.max(prev + diff * 0.005, 0.05), 32));
      touchDistanceRef.current = dist;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 0) {
      setIsDragging(false);
      touchDistanceRef.current = null;
    }
  };

  // Animation Playback & Frame Helpers
  const toggleAnimPlayback = useCallback(() => {
    if (isAnimPlaying) {
      // Pause
      setIsAnimPlaying(false);
      if (isVideo && videoRef.current) {
        videoRef.current.pause();
      } else {
        // Freeze current visual frame to canvas
        try {
          const sourceEl = imgRef.current;
          if (sourceEl) {
            const canvas = document.createElement('canvas');
            canvas.width = sourceEl.naturalWidth || sourceEl.width || 800;
            canvas.height = sourceEl.naturalHeight || sourceEl.height || 600;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(sourceEl, 0, 0, canvas.width, canvas.height);
              setFrozenSnapshotUrl(canvas.toDataURL('image/png'));
            }
          }
        } catch (err) {
          console.warn('Canvas freeze frame prevented (CORS/taint):', err);
        }
      }
    } else {
      // Resume
      setIsAnimPlaying(true);
      setFrozenSnapshotUrl(null);
      if (isVideo && videoRef.current) {
        videoRef.current.play().catch(() => {});
      }
    }
  }, [isAnimPlaying, isVideo]);

  const handleSetSpeed = useCallback((newSpeed: number) => {
    setAnimSpeed(newSpeed);
    if (videoRef.current) {
      videoRef.current.playbackRate = newSpeed;
    }
  }, []);

  const stepFrame = useCallback((direction: 1 | -1) => {
    if (isVideo && videoRef.current) {
      setIsAnimPlaying(false);
      videoRef.current.pause();
      videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime + (direction * (1 / 30)));
    } else {
      // Step visual frame for GIF/WebP/APNG
      if (!isAnimPlaying) {
        setIsAnimPlaying(true);
        setFrozenSnapshotUrl(null);
        setTimeout(() => {
          setIsAnimPlaying(false);
          try {
            const sourceEl = imgRef.current;
            if (sourceEl) {
              const canvas = document.createElement('canvas');
              canvas.width = sourceEl.naturalWidth || sourceEl.width || 800;
              canvas.height = sourceEl.naturalHeight || sourceEl.height || 600;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(sourceEl, 0, 0, canvas.width, canvas.height);
                setFrozenSnapshotUrl(canvas.toDataURL('image/png'));
              }
            }
          } catch (_) {}
        }, 60);
      } else {
        toggleAnimPlayback();
      }
    }
  }, [isAnimPlaying, isVideo, toggleAnimPlayback]);

  const extractCurrentFrame = useCallback(() => {
    try {
      const canvas = document.createElement('canvas');
      let captured = false;

      if (isVideo && videoRef.current) {
        const v = videoRef.current;
        canvas.width = v.videoWidth || 1280;
        canvas.height = v.videoHeight || 720;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          captured = true;
        }
      } else if (imgRef.current) {
        const img = imgRef.current;
        canvas.width = img.naturalWidth || img.width || 800;
        canvas.height = img.naturalHeight || img.height || 600;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          captured = true;
        }
      }

      if (captured) {
        const dataUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = dataUrl;
        const baseName = currentImage.name.replace(/\.[^/.]+$/, '');
        a.download = `${baseName}_frame_${Date.now()}.png`;
        a.click();
        setSnapshotNotice('Saved frame snapshot as PNG!');
        setTimeout(() => setSnapshotNotice(null), 3000);
      }
    } catch (err) {
      console.warn('Frame snapshot download error:', err);
    }
  }, [currentImage?.name, isVideo]);

  // Keyboard navigation & controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts if active in an input
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) {
        return;
      }

      // If Webtoon mode is active, ArrowDown/ArrowUp and PageDown/PageUp scroll smoothly
      if (fitMode === 'webtoon') {
        if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !isAnimated)) {
          e.preventDefault();
          webtoonContainerRef.current?.scrollBy({ top: window.innerHeight * 0.7, behavior: 'smooth' });
          return;
        }
        if (e.key === 'ArrowUp' || e.key === 'PageUp') {
          e.preventDefault();
          webtoonContainerRef.current?.scrollBy({ top: -window.innerHeight * 0.7, behavior: 'smooth' });
          return;
        }
      }

      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          e.preventDefault();
          handlePrev();
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          e.preventDefault();
          handleNext();
          break;
        case ' ':
          e.preventDefault();
          if (isAnimated) {
            toggleAnimPlayback();
          } else {
            handleNext();
          }
          break;
        case 'k':
        case 'K':
        case 'p':
        case 'P':
          if (isAnimated) {
            e.preventDefault();
            toggleAnimPlayback();
          }
          break;
        case '.':
          if (isAnimated) {
            e.preventDefault();
            stepFrame(1);
          }
          break;
        case ',':
          if (isAnimated) {
            e.preventDefault();
            stepFrame(-1);
          }
          break;
        case '[':
          if (isAnimated) {
            e.preventDefault();
            const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
            const curIdx = speeds.indexOf(animSpeed);
            if (curIdx > 0) handleSetSpeed(speeds[curIdx - 1]);
          }
          break;
        case ']':
          if (isAnimated) {
            e.preventDefault();
            const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
            const curIdx = speeds.indexOf(animSpeed);
            if (curIdx < speeds.length - 1) handleSetSpeed(speeds[curIdx + 1]);
          }
          break;
        case '+':
        case '=':
          e.preventDefault();
          zoomIn();
          break;
        case '-':
        case '_':
          e.preventDefault();
          zoomOut();
          break;
        case '0':
          e.preventDefault();
          resetZoom();
          break;
        case '1':
          e.preventDefault();
          setActualSize();
          break;
        case 'r':
        case 'R':
          e.preventDefault();
          handleRotateCW();
          break;
        case 'l':
        case 'L':
          e.preventDefault();
          handleRotateCCW();
          break;
        case 'w':
        case 'W':
          e.preventDefault();
          handleSetFitMode(fitMode === 'fitWidth' ? 'contain' : 'fitWidth');
          break;
        case 'h':
        case 'H':
          e.preventDefault();
          if (e.shiftKey) {
            handleSetFitMode(fitMode === 'fitHeight' ? 'contain' : 'fitHeight');
          } else {
            handleToggleFlipH();
          }
          break;
        case 'v':
        case 'V':
          e.preventDefault();
          handleToggleFlipV();
          break;
        case 'i':
        case 'I':
          e.preventDefault();
          handleToggleInfo();
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          if (e.shiftKey) {
            handleSetFitMode(fitMode === 'webtoon' ? 'contain' : 'webtoon');
          } else {
            handleToggleFilmstrip();
          }
          break;
        case 's':
        case 'S':
          if (currentImage) {
            e.preventDefault();
            onToggleFavorite(currentImage.id);
          }
          break;
        case 't':
        case 'T':
          e.preventDefault();
          if (e.shiftKey) {
            handleToggleFilmstrip();
          } else if (currentImage) {
            onOpenTagModal(currentImage);
          }
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          if (!document.fullscreenElement) {
            containerRef.current?.requestFullscreen?.();
          } else {
            document.exitFullscreen?.();
          }
          break;
        case 'Delete':
        case 'Backspace':
          if (currentImage) {
            e.preventDefault();
            onDeleteImage(currentImage.id);
          }
          break;
        case 'Escape':
          e.preventDefault();
          if (contextMenuPos) {
            setContextMenuPos(null);
          } else if (isFitModeMenuOpen) {
            setIsFitModeMenuOpen(false);
          } else {
            onClose();
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleNext,
    handlePrev,
    currentImage,
    onClose,
    onDeleteImage,
    onOpenTagModal,
    onToggleFavorite,
    rotation,
    flipH,
    flipV,
    isAnimated,
    animSpeed,
    toggleAnimPlayback,
    stepFrame,
    handleSetSpeed,
  ]);

  if (!currentImage) return null;

  const downloadCurrentImage = () => {
    const a = document.createElement('a');
    a.href = currentImage.src;
    a.download = currentImage.name;
    a.click();
  };

  const renderFilmstrip = (pos: 'bottom' | 'top' | 'left' | 'right') => {
    const isHorizontal = pos === 'bottom' || pos === 'top';

    if (isHorizontal) {
      return (
        <div
          className={`relative z-30 flex flex-col bg-zinc-950/95 backdrop-blur-md shrink-0 select-none ${
            pos === 'top' ? 'border-b border-zinc-800/80 shadow-lg' : 'border-t border-zinc-800/80 shadow-2xl'
          }`}
          style={{ height: `${filmstripSize}px`, minHeight: '56px', maxHeight: '220px' }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Drag Resize Handle */}
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsResizingFilmstrip(true);
            }}
            className={`absolute inset-x-0 ${pos === 'bottom' ? '-top-2' : '-bottom-2'} h-3 z-40 cursor-row-resize flex items-center justify-center group`}
            title="Drag to resize filmstrip"
          >
            <div className="h-1 w-16 rounded-full bg-zinc-700/60 group-hover:bg-sky-500 transition-colors shadow-sm" />
          </div>

          {/* Ribbon Bar */}
          <div className="flex items-center justify-between px-3 py-0.5 bg-zinc-900/60 border-b border-zinc-800/50 text-[10px] text-zinc-400 shrink-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-zinc-300 uppercase tracking-wider text-[9px] flex items-center gap-1">
                <Film className="h-3 w-3 text-sky-400" />
                Dock:
              </span>
              <div className="flex items-center bg-zinc-950/90 rounded p-0.5 border border-zinc-800">
                <button
                  type="button"
                  onClick={() => handleSetDockPosition('bottom')}
                  className={`p-1 rounded ${dockPosition === 'bottom' ? 'bg-sky-500/20 text-sky-400 font-bold' : 'hover:text-white'}`}
                  title="Dock to Bottom"
                >
                  <ArrowDownToLine className="h-2.5 w-2.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSetDockPosition('top')}
                  className={`p-1 rounded ${dockPosition === 'top' ? 'bg-sky-500/20 text-sky-400 font-bold' : 'hover:text-white'}`}
                  title="Dock to Top"
                >
                  <ArrowUpToLine className="h-2.5 w-2.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSetDockPosition('left')}
                  className={`p-1 rounded ${dockPosition === 'left' ? 'bg-sky-500/20 text-sky-400 font-bold' : 'hover:text-white'}`}
                  title="Dock to Left"
                >
                  <ArrowLeftToLine className="h-2.5 w-2.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSetDockPosition('right')}
                  className={`p-1 rounded ${dockPosition === 'right' ? 'bg-sky-500/20 text-sky-400 font-bold' : 'hover:text-white'}`}
                  title="Dock to Right"
                >
                  <ArrowRightToLine className="h-2.5 w-2.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1">
                <span className="text-[9px] uppercase text-zinc-500">Size:</span>
                <button
                  type="button"
                  onClick={() => handleSetFilmstripSize(64)}
                  className={`px-1.5 py-0.2 rounded text-[9px] font-mono ${filmstripSize <= 70 ? 'bg-zinc-800 text-sky-400 font-bold' : 'hover:text-white'}`}
                  title="Small Filmstrip (64px)"
                >
                  S
                </button>
                <button
                  type="button"
                  onClick={() => handleSetFilmstripSize(88)}
                  className={`px-1.5 py-0.2 rounded text-[9px] font-mono ${filmstripSize > 70 && filmstripSize <= 105 ? 'bg-zinc-800 text-sky-400 font-bold' : 'hover:text-white'}`}
                  title="Medium Filmstrip (88px)"
                >
                  M
                </button>
                <button
                  type="button"
                  onClick={() => handleSetFilmstripSize(130)}
                  className={`px-1.5 py-0.2 rounded text-[9px] font-mono ${filmstripSize > 105 ? 'bg-zinc-800 text-sky-400 font-bold' : 'hover:text-white'}`}
                  title="Large Filmstrip (130px)"
                >
                  L
                </button>
              </div>
              <button
                type="button"
                onClick={handleToggleFilmstrip}
                className="p-0.5 text-zinc-400 hover:text-white rounded hover:bg-zinc-800"
                title="Collapse Filmstrip (M / Shift+T)"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Horizontal Thumbnail Scroller (Sliding Batch Window) */}
          {(() => {
            const WINDOW_SIZE = 35;
            const startIdx = Math.max(0, currentIndex - WINDOW_SIZE);
            const endIdx = Math.min(images.length - 1, currentIndex + WINDOW_SIZE);
            const leadingCount = startIdx;
            const trailingCount = Math.max(0, images.length - 1 - endIdx);
            const itemWidth = Math.max(64, Math.round((filmstripSize - 32) * (16 / 9) + 8));
            const visibleImages = images.slice(startIdx, endIdx + 1);

            return (
              <div className="flex-1 flex items-center gap-2 overflow-x-auto px-3 py-1 scrollbar-thin scrollbar-thumb-zinc-700 min-h-0">
                {leadingCount > 0 && (
                  <div
                    style={{ width: `${leadingCount * itemWidth}px`, flexShrink: 0 }}
                    aria-hidden="true"
                  />
                )}
                {visibleImages.map((item, localIdx) => {
                  const idx = startIdx + localIdx;
                  const isActive = idx === currentIndex;
                  return (
                    <button
                      key={item.id}
                      ref={isActive ? activeThumbRef : null}
                      type="button"
                      onClick={() => onNavigate(idx)}
                      className={`relative h-full aspect-video shrink-0 overflow-hidden rounded-lg border transition-all ${
                        isActive
                          ? 'border-sky-500 ring-2 ring-sky-500/60 scale-105 z-10'
                          : 'border-zinc-800 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={item.thumbnailSrc || item.src}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute bottom-0 inset-x-0 bg-black/60 px-1 text-[9px] text-white truncate text-center">
                        {idx + 1}
                      </div>
                    </button>
                  );
                })}
                {trailingCount > 0 && (
                  <div
                    style={{ width: `${trailingCount * itemWidth}px`, flexShrink: 0 }}
                    aria-hidden="true"
                  />
                )}
              </div>
            );
          })()}
        </div>
      );
    }

    // Vertical Dock (Left or Right)
    return (
      <div
        className={`relative z-30 flex flex-col bg-zinc-950/95 backdrop-blur-md shrink-0 select-none ${
          pos === 'left' ? 'border-r border-zinc-800/80 shadow-2xl' : 'border-l border-zinc-800/80 shadow-2xl'
        }`}
        style={{ width: `${filmstripSize}px`, minWidth: '70px', maxWidth: '280px' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Resize Handle */}
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsResizingFilmstrip(true);
          }}
          className={`absolute inset-y-0 ${pos === 'left' ? '-right-2' : '-left-2'} w-3 z-40 cursor-col-resize flex items-center justify-center group`}
          title="Drag to resize filmstrip"
        >
          <div className="w-1 h-16 rounded-full bg-zinc-700/60 group-hover:bg-sky-500 transition-colors shadow-sm" />
        </div>

        {/* Ribbon Bar (Vertical) */}
        <div className="p-2 bg-zinc-900/60 border-b border-zinc-800/50 text-[10px] text-zinc-400 shrink-0 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-zinc-300 uppercase tracking-wider text-[9px] flex items-center gap-1">
              <Film className="h-3 w-3 text-sky-400" />
              Dock
            </span>
            <button
              type="button"
              onClick={handleToggleFilmstrip}
              className="p-0.5 text-zinc-400 hover:text-white rounded hover:bg-zinc-800"
              title="Collapse Filmstrip (M / Shift+T)"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-0.5 bg-zinc-950/90 rounded p-0.5 border border-zinc-800">
            <button
              type="button"
              onClick={() => handleSetDockPosition('left')}
              className={`p-1 rounded flex justify-center ${dockPosition === 'left' ? 'bg-sky-500/20 text-sky-400' : 'hover:text-white'}`}
              title="Dock to Left"
            >
              <ArrowLeftToLine className="h-2.5 w-2.5" />
            </button>
            <button
              type="button"
              onClick={() => handleSetDockPosition('right')}
              className={`p-1 rounded flex justify-center ${dockPosition === 'right' ? 'bg-sky-500/20 text-sky-400' : 'hover:text-white'}`}
              title="Dock to Right"
            >
              <ArrowRightToLine className="h-2.5 w-2.5" />
            </button>
            <button
              type="button"
              onClick={() => handleSetDockPosition('top')}
              className={`p-1 rounded flex justify-center ${dockPosition === 'top' ? 'bg-sky-500/20 text-sky-400' : 'hover:text-white'}`}
              title="Dock to Top"
            >
              <ArrowUpToLine className="h-2.5 w-2.5" />
            </button>
            <button
              type="button"
              onClick={() => handleSetDockPosition('bottom')}
              className={`p-1 rounded flex justify-center ${dockPosition === 'bottom' ? 'bg-sky-500/20 text-sky-400' : 'hover:text-white'}`}
              title="Dock to Bottom"
            >
              <ArrowDownToLine className="h-2.5 w-2.5" />
            </button>
          </div>

          <div className="flex items-center justify-center gap-1 pt-0.5">
            <button
              type="button"
              onClick={() => handleSetFilmstripSize(80)}
              className={`px-2 py-0.5 rounded text-[9px] font-mono ${filmstripSize <= 90 ? 'bg-zinc-800 text-sky-400 font-bold' : 'hover:text-white'}`}
              title="Small Strip (80px)"
            >
              S
            </button>
            <button
              type="button"
              onClick={() => handleSetFilmstripSize(110)}
              className={`px-2 py-0.5 rounded text-[9px] font-mono ${filmstripSize > 90 && filmstripSize <= 130 ? 'bg-zinc-800 text-sky-400 font-bold' : 'hover:text-white'}`}
              title="Medium Strip (110px)"
            >
              M
            </button>
            <button
              type="button"
              onClick={() => handleSetFilmstripSize(150)}
              className={`px-2 py-0.5 rounded text-[9px] font-mono ${filmstripSize > 130 ? 'bg-zinc-800 text-sky-400 font-bold' : 'hover:text-white'}`}
              title="Large Strip (150px)"
            >
              L
            </button>
          </div>
        </div>

        {/* Vertical Thumbnail Scroller (Sliding Batch Window) */}
        {(() => {
          const WINDOW_SIZE = 35;
          const startIdx = Math.max(0, currentIndex - WINDOW_SIZE);
          const endIdx = Math.min(images.length - 1, currentIndex + WINDOW_SIZE);
          const leadingCount = startIdx;
          const trailingCount = Math.max(0, images.length - 1 - endIdx);
          const itemHeight = Math.max(48, Math.round((filmstripSize - 16) * (9 / 16) + 8));
          const visibleImages = images.slice(startIdx, endIdx + 1);

          return (
            <div className="flex-1 flex flex-col items-center gap-2 overflow-y-auto p-2 scrollbar-thin scrollbar-thumb-zinc-700 min-h-0">
              {leadingCount > 0 && (
                <div
                  style={{ height: `${leadingCount * itemHeight}px`, flexShrink: 0 }}
                  aria-hidden="true"
                />
              )}
              {visibleImages.map((item, localIdx) => {
                const idx = startIdx + localIdx;
                const isActive = idx === currentIndex;
                return (
                  <button
                    key={item.id}
                    ref={isActive ? activeThumbRef : null}
                    type="button"
                    onClick={() => onNavigate(idx)}
                    className={`relative w-full aspect-video shrink-0 overflow-hidden rounded-lg border transition-all ${
                      isActive
                        ? 'border-sky-500 ring-2 ring-sky-500/60 scale-105 z-10'
                        : 'border-zinc-800 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={item.thumbnailSrc || item.src}
                      alt={item.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute bottom-0 inset-x-0 bg-black/60 px-1 text-[9px] text-white truncate text-center">
                      {idx + 1}
                    </div>
                  </button>
                );
              })}
              {trailingCount > 0 && (
                <div
                  style={{ height: `${trailingCount * itemHeight}px`, flexShrink: 0 }}
                  aria-hidden="true"
                />
              )}
            </div>
          );
        })()}
      </div>
    );
  };

  return (
    <div
      id="image-viewer-container"
      ref={containerRef}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={(e) => {
        if (e.clientY <= 56) {
          resetControlsTimer();
        }
        handleMouseMove(e);
      }}
      onMouseUp={handleMouseUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onContextMenu={handleOpenContextMenu}
      style={{ backgroundColor: `rgba(0, 0, 0, ${(settings.viewerBackgroundOpacity ?? 95) / 100})` }}
      className="fixed inset-0 z-50 flex flex-col select-none overflow-hidden"
    >
      {/* Invisible Top Hover Sensor Strip to awaken header on mouse proximity */}
      {!isHeaderPinned && !areControlsVisible && (
        <div
          className="absolute top-0 left-0 right-0 h-14 z-20 pointer-events-auto"
          onMouseEnter={() => {
            setAreControlsVisible(true);
            resetControlsTimer();
          }}
        />
      )}

      {/* Top Controls Header with auto-hide */}
      <div
        className={`relative z-30 flex items-center justify-between border-b border-zinc-800/80 bg-zinc-950/80 px-4 py-2 text-xs text-zinc-300 backdrop-blur-md transition-all duration-300 ease-in-out ${
          areControlsVisible || isHeaderPinned ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-full pointer-events-none'
        }`}
        onClick={(e) => e.stopPropagation()}
        onMouseEnter={() => {
          setAreControlsVisible(true);
          if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
        }}
        onMouseLeave={() => {
          if (!isHeaderPinned) {
            resetControlsTimer();
          }
        }}
      >
        {/* Left: Image Info & Badges */}
        <div className="flex items-center gap-2.5 overflow-hidden min-w-0 pr-2">
          <span className="font-semibold text-white truncate max-w-[160px] sm:max-w-xs md:max-w-md" title={currentImage.name}>
            {currentImage.name}
          </span>
          <span className="text-zinc-500 font-mono text-[11px] shrink-0">
            ({currentIndex + 1} / {images.length})
          </span>
          <span className="hidden sm:inline-block rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-zinc-300 uppercase font-mono shrink-0">
            {currentImage.format}
          </span>
          {currentImage.width > 0 && (
            <span className="hidden md:inline-block text-[11px] text-zinc-500 font-mono shrink-0">
              {currentImage.width}×{currentImage.height}
            </span>
          )}
          {currentImage.size > 0 && (
            <span className="hidden lg:inline-block text-[11px] text-zinc-500 font-mono shrink-0">
              {formatBytes(currentImage.size)}
            </span>
          )}
        </div>

        {/* Right: Action button cluster & Exit button */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Zoom controls */}
          {settings.viewerButtons?.showZoom !== false && (
            <div className="hidden sm:flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-lg p-0.5 mr-1">
              <button
                type="button"
                onClick={zoomOut}
                className="p-1.5 hover:bg-zinc-800 rounded text-zinc-400 hover:text-white transition-colors"
                title="Zoom Out (-)"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="px-1 text-[11px] font-mono text-zinc-300 min-w-11 text-center">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                onClick={zoomIn}
                className="p-1.5 hover:bg-zinc-800 rounded text-zinc-400 hover:text-white transition-colors"
                title="Zoom In (+)"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={resetZoom}
                className="px-1.5 py-1 text-[10px] hover:bg-zinc-800 rounded text-zinc-400 hover:text-white transition-colors"
                title="Reset Zoom (0)"
              >
                Fit
              </button>
            </div>
          )}

          {/* View / Fit Mode Dropdown */}
          {settings.viewerButtons?.showFitMode !== false && (
            <div id="viewer-fitmode-menu" className="relative">
              <button
                type="button"
                onClick={() => setIsFitModeMenuOpen(!isFitModeMenuOpen)}
                className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors"
                title="View & Scaling Mode (Contain, Fit Width, Height, 1:1, Webtoon)"
              >
                {fitMode === 'webtoon' ? (
                  <BookOpen className="h-3.5 w-3.5 text-amber-400" />
                ) : fitMode === 'fitWidth' ? (
                  <Columns className="h-3.5 w-3.5 rotate-90 text-sky-400" />
                ) : fitMode === 'fitHeight' ? (
                  <Columns className="h-3.5 w-3.5 text-sky-400" />
                ) : fitMode === 'original' ? (
                  <span className="font-mono text-[10px] font-bold text-emerald-400">1:1</span>
                ) : fitMode === 'cover' ? (
                  <Maximize className="h-3.5 w-3.5 text-indigo-400" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5 text-zinc-300" />
                )}
                <span className="hidden lg:inline text-[11px] font-medium">
                  {fitMode === 'webtoon' ? 'Webtoon' :
                   fitMode === 'fitWidth' ? 'Fit Width' :
                   fitMode === 'fitHeight' ? 'Fit Height' :
                   fitMode === 'original' ? '1:1 Original' :
                   fitMode === 'cover' ? 'Fill' : 'Fit Window'}
                </span>
                <ChevronDown className="h-3 w-3 text-zinc-400" />
              </button>

              {isFitModeMenuOpen && (
                <div
                  className="absolute top-full mt-1.5 left-0 z-50 w-48 rounded-xl border border-zinc-800 bg-zinc-950/95 p-1 text-xs text-zinc-300 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-100 select-none"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => handleSetFitMode('contain')}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                      fitMode === 'contain' ? 'bg-sky-500/20 text-sky-300 font-semibold' : 'hover:bg-zinc-800/80 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Maximize2 className="h-3.5 w-3.5" />
                      Fit to Window
                    </span>
                    {fitMode === 'contain' && <Check className="h-3.5 w-3.5 text-sky-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSetFitMode('fitWidth')}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                      fitMode === 'fitWidth' ? 'bg-sky-500/20 text-sky-300 font-semibold' : 'hover:bg-zinc-800/80 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Columns className="h-3.5 w-3.5 rotate-90" />
                      Fit to Width
                    </span>
                    {fitMode === 'fitWidth' && <Check className="h-3.5 w-3.5 text-sky-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSetFitMode('fitHeight')}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                      fitMode === 'fitHeight' ? 'bg-sky-500/20 text-sky-300 font-semibold' : 'hover:bg-zinc-800/80 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Columns className="h-3.5 w-3.5" />
                      Fit to Height
                    </span>
                    {fitMode === 'fitHeight' && <Check className="h-3.5 w-3.5 text-sky-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSetFitMode('original')}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                      fitMode === 'original' ? 'bg-sky-500/20 text-sky-300 font-semibold' : 'hover:bg-zinc-800/80 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold">1:1</span>
                      Original (100%)
                    </span>
                    {fitMode === 'original' && <Check className="h-3.5 w-3.5 text-sky-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSetFitMode('cover')}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                      fitMode === 'cover' ? 'bg-sky-500/20 text-sky-300 font-semibold' : 'hover:bg-zinc-800/80 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Maximize className="h-3.5 w-3.5" />
                      Fill Screen
                    </span>
                    {fitMode === 'cover' && <Check className="h-3.5 w-3.5 text-sky-400" />}
                  </button>

                  <div className="my-1 border-t border-zinc-800/80" />

                  <button
                    type="button"
                    onClick={() => handleSetFitMode('webtoon')}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                      fitMode === 'webtoon' ? 'bg-amber-500/20 text-amber-300 font-semibold' : 'hover:bg-zinc-800/80 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <BookOpen className="h-3.5 w-3.5 text-amber-400" />
                      Webtoon Mode
                    </span>
                    {fitMode === 'webtoon' && <Check className="h-3.5 w-3.5 text-amber-400" />}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Animation Controls Toggle (for GIF / animated files) */}
          {isAnimated && settings.viewerButtons?.showAnimToggle !== false && (
            <button
              type="button"
              onClick={handleToggleAnimControls}
              className={`rounded-lg p-2 transition-colors ${
                showAnimControls
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-xs'
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
              }`}
              title={`Toggle Animation Controls (${showAnimControls ? 'Active' : 'Hidden'})`}
            >
              <Film className="h-4 w-4" />
            </button>
          )}

          {/* Slideshow */}
          {settings.viewerButtons?.showSlideshow !== false && (
            <button
              type="button"
              onClick={() => setIsPlayingSlideshow(!isPlayingSlideshow)}
              className={`rounded-lg p-2 transition-colors ${
                isPlayingSlideshow ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40' : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
              }`}
              title="Toggle Slideshow"
            >
              {isPlayingSlideshow ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
          )}

          {/* Favorite */}
          {settings.viewerButtons?.showFavorite !== false && (
            <button
              type="button"
              onClick={() => onToggleFavorite(currentImage.id)}
              className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
              title="Favorite (S)"
            >
              <Heart
                className={`h-4 w-4 ${currentImage.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`}
              />
            </button>
          )}

          {/* Tags */}
          {settings.viewerButtons?.showTags !== false && (
            <button
              type="button"
              onClick={() => onOpenTagModal(currentImage)}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors"
              title="Edit Booru Tags (T)"
            >
              <TagIcon className="h-4 w-4 text-emerald-400" />
              <span className="hidden md:inline">Tags</span>
              <span className="rounded bg-zinc-800 px-1.5 py-0.2 text-[10px] text-zinc-400">
                {currentImage.tags.length}
              </span>
            </button>
          )}

          {/* Rotate / Flip */}
          {settings.viewerButtons?.showTransform !== false && (
            <>
              <button
                type="button"
                onClick={handleRotateCW}
                className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
                title="Rotate Clockwise (R)"
              >
                <RotateCw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleToggleFlipH}
                className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
                title="Flip Horizontal (H)"
              >
                <FlipHorizontal className="h-4 w-4" />
              </button>
            </>
          )}

          {/* Download */}
          {settings.viewerButtons?.showDownload !== false && (
            <button
              type="button"
              onClick={downloadCurrentImage}
              className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
              title="Download File"
            >
              <Download className="h-4 w-4" />
            </button>
          )}

          {/* Filmstrip Scrubber Toggle */}
          {settings.viewerButtons?.showFilmstrip !== false && (
            <button
              type="button"
              onClick={handleToggleFilmstrip}
              className={`rounded-lg p-2 transition-colors ${
                showFilmstrip ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40' : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
              }`}
              title="Toggle Thumbnail Filmstrip (M / Shift+T)"
            >
              <Film className="h-4 w-4" />
            </button>
          )}

          {/* Info Inspector */}
          {settings.viewerButtons?.showInfo !== false && (
            <button
              type="button"
              onClick={handleToggleInfo}
              className={`rounded-lg p-2 transition-colors ${
                showInfo ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
              }`}
              title="Inspect Metadata (I)"
            >
              <Info className="h-4 w-4" />
            </button>
          )}

          {/* Fullscreen */}
          {settings.viewerButtons?.showFullscreen !== false && (
            <button
              type="button"
              onClick={() => {
                if (!document.fullscreenElement) {
                  containerRef.current?.requestFullscreen?.();
                } else {
                  document.exitFullscreen?.();
                }
              }}
              className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
              title="Toggle Fullscreen (F)"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          )}

          {/* Pin Top Header Button */}
          {settings.viewerButtons?.showPinHeader !== false && (
            <button
              type="button"
              onClick={handleTogglePinHeader}
              className={`rounded-lg p-2 transition-all ${
                isHeaderPinned
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 shadow-xs'
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
              }`}
              title={isHeaderPinned ? "Unpin Top Header (Auto-hide enabled)" : "Pin Top Header (Always keep visible)"}
            >
              <Pin className={`h-4 w-4 ${isHeaderPinned ? 'fill-amber-400 rotate-45' : ''}`} />
            </button>
          )}

          {/* Viewer Preferences & Customization Gear Button */}
          <button
            type="button"
            onClick={() => setIsViewerSettingsOpen(true)}
            className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
            title="Viewer Customization & Preferences (Configure Icons, Menus & Opacity)"
          >
            <Settings className="h-4 w-4" />
          </button>

          {/* Exit / Close Button (Moved to Far Right) */}
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-800/80 px-2.5 py-1.5 font-semibold text-zinc-200 hover:bg-rose-950/50 hover:text-rose-300 hover:border-rose-800/60 transition-all ml-1.5 active:scale-95 shadow-sm"
            title="Close Full Viewer (Esc)"
          >
            <X className="h-4 w-4" />
            <span className="hidden sm:inline">Close</span>
            <span className="text-[10px] text-zinc-400 font-mono hidden md:inline">[Esc]</span>
          </button>
        </div>
      </div>

      {/* Top Filmstrip Dock */}
      {showFilmstrip && dockPosition === 'top' && renderFilmstrip('top')}

      {/* Middle Flex Container (Left Dock + Visual Stage + Right Dock) */}
      <div className="relative flex-1 flex overflow-hidden">
        {/* Left Filmstrip Dock */}
        {showFilmstrip && dockPosition === 'left' && renderFilmstrip('left')}

        {/* Main Visual Stage or Webtoon Waterfall Reader */}
        {fitMode === 'webtoon' ? (
          (() => {
            const WINDOW_SIZE = 15;
            const startIdx = Math.max(0, currentIndex - WINDOW_SIZE);
            const endIdx = Math.min(images.length - 1, currentIndex + WINDOW_SIZE);
            const leadingCount = startIdx;
            const trailingCount = Math.max(0, images.length - 1 - endIdx);
            const estimatedPageHeight = 650;
            const visibleImages = images.slice(startIdx, endIdx + 1);

            return (
              <div
                ref={webtoonContainerRef}
                onScroll={handleWebtoonScroll}
                onContextMenu={handleOpenContextMenu}
                className="relative flex-1 h-full w-full overflow-y-auto overscroll-contain flex flex-col items-center py-6 px-3 space-y-4 select-none scroll-smooth bg-black/90 cursor-default"
              >
                {leadingCount > 0 && (
                  <div
                    style={{ height: `${leadingCount * estimatedPageHeight}px`, flexShrink: 0 }}
                    aria-hidden="true"
                    className="w-full flex items-center justify-center text-zinc-700 text-xs font-mono"
                  />
                )}
                {visibleImages.map((item, localIdx) => {
                  const idx = startIdx + localIdx;
                  return (
                    <div
                      key={item.id}
                      id={`webtoon-item-${idx}`}
                      data-index={idx}
                      className={`relative flex flex-col items-center ${
                        settings.webtoonMaxWidth === 'compact' ? 'max-w-2xl' :
                        settings.webtoonMaxWidth === 'full' ? 'max-w-full' : 'max-w-4xl'
                      } w-full transition-all`}
                    >
                      {Math.abs(idx - currentIndex) <= 6 ? (
                        <img
                          src={item.src}
                          alt={item.name}
                          loading={Math.abs(idx - currentIndex) <= 2 ? 'eager' : 'lazy'}
                          decoding="async"
                          className="w-full h-auto object-contain rounded shadow-2xl ring-1 ring-white/10 select-none pointer-events-auto"
                          draggable={false}
                          onContextMenu={handleOpenContextMenu}
                        />
                      ) : (
                        <div
                          style={{
                            aspectRatio: item.width && item.height ? `${item.width} / ${item.height}` : '3 / 4',
                            minHeight: '350px',
                          }}
                          className="w-full rounded bg-zinc-900/40 border border-zinc-800/60 flex items-center justify-center text-zinc-600 text-xs font-mono"
                        >
                          <span>Page {idx + 1}</span>
                        </div>
                      )}
                      <div className="py-2 text-[11px] font-mono text-zinc-500 flex items-center justify-between w-full px-2">
                        <span className="truncate max-w-[70%] text-zinc-300">{item.name}</span>
                        <span className="shrink-0 font-semibold text-zinc-400">Page {idx + 1} of {images.length}</span>
                      </div>
                    </div>
                  );
                })}
                {trailingCount > 0 && (
                  <div
                    style={{ height: `${trailingCount * estimatedPageHeight}px`, flexShrink: 0 }}
                    aria-hidden="true"
                    className="w-full flex items-center justify-center text-zinc-700 text-xs font-mono"
                  />
                )}
              </div>
            );
          })()
        ) : (
          <div
            onContextMenu={handleOpenContextMenu}
            className="relative flex-1 overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing"
          >
            {/* Navigation Zone Left (Click area advances to previous image - Arrow < cursor, round button removed) */}
            <div
              onClick={(e) => {
                e.stopPropagation();
                if (dragDistanceRef.current < 6) {
                  handlePrev();
                }
              }}
              style={{
                width: `${navZoneWidthPercent}%`,
                cursor: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round' style='filter: drop-shadow(0 1px 2px rgba(0,0,0,0.85));'%3E%3Cpolyline points='15 18 9 12 15 6'%3E%3C/polyline%3E%3C/svg%3E") 8 16, w-resize`,
              }}
              className="absolute left-0 top-0 bottom-0 z-20 flex items-center justify-start pl-4 select-none hover:bg-white/[0.015] transition-colors"
              title="Previous Image (Click area or Left Arrow / A)"
            />

            {/* Navigation Zone Right (Click area advances to next image - Arrow > cursor, round button removed) */}
            <div
              onClick={(e) => {
                e.stopPropagation();
                if (dragDistanceRef.current < 6) {
                  handleNext();
                }
              }}
              style={{
                width: `${navZoneWidthPercent}%`,
                cursor: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round' style='filter: drop-shadow(0 1px 2px rgba(0,0,0,0.85));'%3E%3Cpolyline points='9 18 15 12 9 6'%3E%3C/polyline%3E%3C/svg%3E") 24 16, e-resize`,
              }}
              className="absolute right-0 top-0 bottom-0 z-20 flex items-center justify-end pr-4 select-none hover:bg-white/[0.015] transition-colors"
              title="Next Image (Click area or Right Arrow / D / Space)"
            />

            {/* The Transformed Image Canvas */}
            <div
              onDoubleClick={handleDoubleClick}
              style={{
                transform: `translate(${position.x}px, ${position.y}px) scale(${scale}) rotate(${rotation}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
                transition: isDragging ? 'none' : 'transform 0.15s ease-out',
              }}
              className={`flex items-center justify-center will-change-transform relative ${
                fitMode === 'fitWidth' ? 'w-full max-w-full h-auto' :
                fitMode === 'fitHeight' ? 'h-full max-h-full w-auto' :
                fitMode === 'original' ? 'w-auto h-auto max-w-none max-h-none' :
                fitMode === 'cover' ? 'w-full h-full' :
                'max-h-full max-w-full'
              }`}
            >
              {isVideo ? (
                <video
                  ref={videoRef}
                  src={currentImage.src}
                  autoPlay={settings.autoplayAnimations !== false}
                  loop={isAnimLooping}
                  muted
                  playsInline
                  className={`${
                    fitMode === 'fitWidth' ? 'w-full max-w-full h-auto object-contain' :
                    fitMode === 'fitHeight' ? 'h-full max-h-full w-auto object-contain' :
                    fitMode === 'original' ? 'max-w-none max-h-none' :
                    fitMode === 'cover' ? 'w-full h-full object-cover' :
                    'max-h-[85vh] max-w-[85vw] object-contain'
                  } shadow-2xl pointer-events-none select-none rounded-lg`}
                />
              ) : frozenSnapshotUrl ? (
                <div className="relative">
                  <img
                    src={frozenSnapshotUrl}
                    alt={`${currentImage.name} (Frozen Frame)`}
                    draggable={false}
                    className={`${
                      fitMode === 'fitWidth' ? 'w-full max-w-full h-auto object-contain' :
                      fitMode === 'fitHeight' ? 'h-full max-h-full w-auto object-contain' :
                      fitMode === 'original' ? 'max-w-none max-h-none' :
                      fitMode === 'cover' ? 'w-full h-full object-cover' :
                      'max-h-[85vh] max-w-[85vw] object-contain'
                    } shadow-2xl pointer-events-none select-none rounded-lg ring-1 ring-amber-500/40`}
                  />
                  <span className="absolute top-2 left-2 rounded bg-amber-500/90 text-black px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shadow-md pointer-events-none">
                    Frame Paused
                  </span>
                </div>
              ) : (
                <div className="relative flex items-center justify-center max-h-full max-w-full">
                  {!isHighResLoaded && currentImage.thumbnailSrc && (
                    <img
                      src={currentImage.thumbnailSrc}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className={`${
                        fitMode === 'fitWidth' ? 'w-full max-w-full h-auto object-contain' :
                        fitMode === 'fitHeight' ? 'h-full max-h-full w-auto object-contain' :
                        fitMode === 'original' ? 'max-w-none max-h-none' :
                        fitMode === 'cover' ? 'w-full h-full object-cover' :
                        'max-h-[85vh] max-w-[85vw] object-contain'
                      } blur-xs opacity-60 pointer-events-none select-none transition-opacity duration-200`}
                    />
                  )}
                  <img
                    ref={imgRef}
                    src={currentImage.src}
                    alt={currentImage.name}
                    draggable={false}
                    crossOrigin="anonymous"
                    onLoad={() => setIsHighResLoaded(true)}
                    className={`${
                      fitMode === 'fitWidth' ? 'w-full max-w-full h-auto object-contain' :
                      fitMode === 'fitHeight' ? 'h-full max-h-full w-auto object-contain' :
                      fitMode === 'original' ? 'max-w-none max-h-none' :
                      fitMode === 'cover' ? 'w-full h-full object-cover' :
                      'max-h-[85vh] max-w-[85vw] object-contain'
                    } ${
                      !isHighResLoaded && currentImage.thumbnailSrc
                        ? 'absolute inset-0 m-auto opacity-0'
                        : 'opacity-100'
                    } shadow-2xl pointer-events-none select-none transition-opacity duration-150`}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Floating Animation Control Toolbar (for GIF, APNG, WebP, SVG, Video - toggled via toolbar) */}
        {isAnimated && showAnimControls && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-2xl border border-zinc-700/80 bg-zinc-950/90 px-3.5 py-2 shadow-2xl backdrop-blur-xl text-xs text-zinc-200 animate-in fade-in slide-in-from-bottom-2 duration-150"
          >
            {/* Format & Live Badge */}
            <div className="flex items-center gap-2 pr-2.5 border-r border-zinc-800">
              <span className="relative flex h-2.5 w-2.5">
                <span
                  className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    isAnimPlaying ? 'animate-ping bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                    isAnimPlaying ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
              </span>
              <span className="font-bold uppercase tracking-wider text-[10px] text-emerald-400 font-mono">
                {currentImage.format === 'gif'
                  ? 'ANIMATED GIF'
                  : currentImage.format === 'apng'
                  ? 'APNG'
                  : currentImage.format === 'webp'
                  ? 'ANIM WEBP'
                  : currentImage.format === 'svg'
                  ? 'ANIM SVG'
                  : isVideo
                  ? 'VIDEO LOOP'
                  : 'ANIMATION'}
              </span>
            </div>

            {/* Play / Pause Toggle */}
            <button
              type="button"
              onClick={toggleAnimPlayback}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-medium transition-all ${
                isAnimPlaying
                  ? 'bg-zinc-800 text-white hover:bg-zinc-700'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-md shadow-emerald-950'
              }`}
              title={isAnimPlaying ? 'Pause Animation (Space / K / P)' : 'Play Animation (Space / K / P)'}
            >
              {isAnimPlaying ? <Pause className="h-3.5 w-3.5 fill-white" /> : <Play className="h-3.5 w-3.5 fill-white" />}
              <span className="text-[11px] font-semibold">{isAnimPlaying ? 'Pause' : 'Play'}</span>
            </button>

            {/* Frame Step Controls */}
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => stepFrame(-1)}
                className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white transition-colors"
                title="Step 1 Frame Back (Comma ,)"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => stepFrame(1)}
                className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white transition-colors"
                title="Step 1 Frame Forward (Period .)"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Speed Multiplier */}
            <div className="flex items-center gap-1.5 pl-1.5 pr-2.5 border-x border-zinc-800">
              <span className="text-[10px] text-zinc-400 uppercase font-semibold">Speed:</span>
              <select
                value={animSpeed}
                onChange={(e) => handleSetSpeed(parseFloat(e.target.value))}
                className="rounded-lg bg-zinc-900 px-2 py-1 text-[11px] font-mono text-zinc-200 border border-zinc-700/80 focus:outline-none focus:border-sky-500 cursor-pointer"
              >
                <option value={0.25}>0.25x</option>
                <option value={0.5}>0.5x</option>
                <option value={0.75}>0.75x</option>
                <option value={1}>1.0x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2.0x</option>
              </select>
            </div>

            {/* Loop Toggle */}
            <button
              type="button"
              onClick={() => setIsAnimLooping(!isAnimLooping)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-medium transition-colors ${
                isAnimLooping
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'text-zinc-400 hover:bg-zinc-800'
              }`}
              title="Toggle Continuous Loop"
            >
              <Repeat className="h-3.5 w-3.5" />
              <span>{isAnimLooping ? 'Loop' : 'Once'}</span>
            </button>

            {/* Snapshot Frame Extraction */}
            <button
              type="button"
              onClick={extractCurrentFrame}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-850 hover:bg-zinc-750 text-zinc-200 hover:text-white border border-zinc-700/60 transition-all hover:scale-105"
              title="Extract currently visible frame as high-resolution PNG"
            >
              <Camera className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-[11px] font-semibold">Snapshot Frame</span>
            </button>
          </div>
        )}

        {/* Snapshot Success Toast Notice */}
        {snapshotNotice && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-2xl animate-in fade-in slide-in-from-top-2">
            <Check className="h-4 w-4" />
            <span>{snapshotNotice}</span>
          </div>
        )}

        {/* Info Inspector Floating Panel (Content-Adaptive, Never scrolls past content) */}
        {showInfo && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-4 right-4 z-30 w-80 max-h-[calc(100%-2rem)] h-fit rounded-2xl border border-zinc-800/90 bg-zinc-950/95 p-5 text-xs text-zinc-300 shadow-2xl backdrop-blur-xl overflow-y-auto overscroll-contain animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-amber-400" />
                <h3 className="font-semibold text-white">Image Information</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowInfo(false);
                  onUpdateSetting?.('showExifInViewer', false);
                }}
                className="rounded p-1 text-zinc-400 hover:text-white"
                title="Close Inspector"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <span className="text-[11px] uppercase font-semibold text-zinc-500">File Name</span>
                <p className="mt-0.5 font-medium text-white break-all">{currentImage.name}</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[11px] uppercase font-semibold text-zinc-500">Dimensions</span>
                  <p className="mt-0.5 text-zinc-200">{currentImage.width} × {currentImage.height}</p>
                </div>
                <div>
                  <span className="text-[11px] uppercase font-semibold text-zinc-500">Aspect Ratio</span>
                  <p className="mt-0.5 text-zinc-200">
                    {(currentImage.width / currentImage.height).toFixed(2)}:1
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[11px] uppercase font-semibold text-zinc-500">File Size</span>
                  <p className="mt-0.5 text-zinc-200">{formatBytes(currentImage.size)}</p>
                </div>
                <div>
                  <span className="text-[11px] uppercase font-semibold text-zinc-500">Format</span>
                  <p className="mt-0.5 uppercase font-bold text-sky-400">{currentImage.format}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[11px] uppercase font-semibold text-zinc-500">Folder</span>
                  <p className="mt-0.5 text-zinc-200">{currentImage.folder}</p>
                </div>
                <div>
                  <span className="text-[11px] uppercase font-semibold text-zinc-500">Category</span>
                  <p className="mt-0.5 text-violet-400 font-medium">{currentImage.category}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[11px] uppercase font-semibold text-zinc-500">Date Added</span>
                  <p className="mt-0.5 text-zinc-200">{new Date(currentImage.dateAdded).toLocaleDateString()}</p>
                </div>
                <div>
                  <span className="text-[11px] uppercase font-semibold text-zinc-500">View Count</span>
                  <p className="mt-0.5 text-amber-300 font-medium">👁️ {currentImage.viewCount || 1} views</p>
                </div>
              </div>

              {currentImage.sourceSite && (
                <div>
                  <span className="text-[11px] uppercase font-semibold text-zinc-500">Source</span>
                  <p className="mt-0.5 text-zinc-300">{currentImage.sourceSite}</p>
                </div>
              )}

              {currentImage.notes && (
                <div>
                  <span className="text-[11px] uppercase font-semibold text-zinc-500">Notes</span>
                  <p className="mt-0.5 text-zinc-300 italic">{currentImage.notes}</p>
                </div>
              )}

              {/* Animation Metadata & Fast Capture */}
              {isAnimated && (
                <div className="pt-2 border-t border-zinc-800/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase font-semibold text-emerald-400 flex items-center gap-1">
                      <Film className="h-3 w-3" />
                      Animated Picture
                    </span>
                    <span className="rounded bg-emerald-950 border border-emerald-800/50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 uppercase">
                      {currentImage.animationType || currentImage.format}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-zinc-300">
                    <div>
                      <span className="text-[10px] uppercase text-zinc-500">Status</span>
                      <p className="mt-0.5 text-xs font-medium text-emerald-400">
                        {isAnimPlaying ? 'Playing' : 'Paused / Frozen'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-zinc-500">Speed</span>
                      <p className="mt-0.5 text-xs font-mono text-zinc-200">{animSpeed}x</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={extractCurrentFrame}
                    className="w-full flex items-center justify-center gap-2 rounded-lg bg-zinc-850 hover:bg-zinc-750 py-1.5 text-zinc-200 hover:text-white transition-colors border border-zinc-700/60"
                  >
                    <Camera className="h-3.5 w-3.5 text-amber-400" />
                    <span>Save Current Frame as PNG</span>
                  </button>
                </div>
              )}

              {/* Booru Tags in Inspector */}
              <div className="pt-2 border-t border-zinc-800/80">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] uppercase font-semibold text-zinc-500">
                    Booru Tags ({currentImage.tags.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenTagModal(currentImage)}
                    className="text-[11px] text-emerald-400 hover:underline"
                  >
                    + Edit
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto modern-scrollbar overscroll-contain rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-2">
                  {currentImage.tags.map((t) => (
                    <TagPill
                      key={t.name}
                      name={t.name}
                      category={t.category}
                      customCategories={customTagCategories}
                      size="sm"
                    />
                  ))}
                </div>
              </div>

              {/* Vault & Storage Path */}
              {(currentImage.vaultRootPath || currentImage.relativePath) && (
                <div className="pt-2 border-t border-zinc-800/80 space-y-1">
                  <span className="text-[11px] uppercase font-semibold text-amber-400 flex items-center gap-1">
                    <Folder className="h-3 w-3" />
                    Vault Location
                  </span>
                  {currentImage.vaultRootPath && (
                    <div>
                      <span className="text-[10px] uppercase text-zinc-500">Root Directory</span>
                      <p className="font-mono text-[11px] text-zinc-300 break-all">{currentImage.vaultRootPath}</p>
                    </div>
                  )}
                  {currentImage.relativePath && (
                    <div>
                      <span className="text-[10px] uppercase text-zinc-500">Relative Path</span>
                      <p className="font-mono text-[11px] text-amber-300/90 break-all">{currentImage.relativePath}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Multi-Algorithm Perceptual Hashes */}
              {(currentImage.hash || currentImage.pHash || currentImage.aHash || currentImage.exactHash) && (
                <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
                  <span className="text-[11px] uppercase font-semibold text-violet-400">Multi-Algorithm Fingerprints</span>
                  {currentImage.pHash && (
                    <div>
                      <span className="text-[10px] font-medium text-zinc-400">DCT pHash (Frequency):</span>
                      <p className="font-mono text-[10px] text-zinc-300 break-all bg-zinc-950/60 p-1 rounded border border-zinc-800">{currentImage.pHash}</p>
                    </div>
                  )}
                  {(currentImage.hash || currentImage.dHash) && (
                    <div>
                      <span className="text-[10px] font-medium text-zinc-400">Gradient dHash:</span>
                      <p className="font-mono text-[10px] text-zinc-300 break-all bg-zinc-950/60 p-1 rounded border border-zinc-800">{currentImage.dHash || currentImage.hash}</p>
                    </div>
                  )}
                  {currentImage.aHash && (
                    <div>
                      <span className="text-[10px] font-medium text-zinc-400">Average aHash (Luminance):</span>
                      <p className="font-mono text-[10px] text-zinc-300 break-all bg-zinc-950/60 p-1 rounded border border-zinc-800">{currentImage.aHash}</p>
                    </div>
                  )}
                  {currentImage.exactHash && (
                    <div>
                      <span className="text-[10px] font-medium text-zinc-400">FNV-1a Byte Signature:</span>
                      <p className="font-mono text-[10px] text-zinc-300 break-all bg-zinc-950/60 p-1 rounded border border-zinc-800">{currentImage.exactHash}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Floating Unhide Tab when filmstrip is hidden */}
        {!showFilmstrip && (
          <button
            type="button"
            onClick={handleToggleFilmstrip}
            className={`absolute z-30 flex items-center gap-1.5 rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700/80 px-3 py-1.5 text-xs text-zinc-300 hover:text-white shadow-xl backdrop-blur-md transition-all ${
              dockPosition === 'bottom'
                ? 'bottom-4 left-1/2 -translate-x-1/2'
                : dockPosition === 'top'
                ? 'top-4 left-1/2 -translate-x-1/2'
                : dockPosition === 'left'
                ? 'left-4 top-1/2 -translate-y-1/2'
                : 'right-4 top-1/2 -translate-y-1/2'
            }`}
            title="Show Filmstrip (M / Shift+T)"
          >
            <Film className="h-3.5 w-3.5 text-sky-400" />
            <span className="font-medium">Thumbnails</span>
            <span className="text-[10px] text-zinc-500 font-mono">[M]</span>
          </button>
        )}

      {/* Right Filmstrip Dock */}
      {showFilmstrip && dockPosition === 'right' && renderFilmstrip('right')}
    </div>

    {/* Bottom Filmstrip Dock */}
    {showFilmstrip && dockPosition === 'bottom' && renderFilmstrip('bottom')}

    {/* Universal Full Image Viewer Right-Click Context Menu */}
    {contextMenuPos && (
      <div
        id="viewer-context-menu"
        style={{ left: contextMenuPos.x, top: contextMenuPos.y }}
        className="fixed z-50 w-64 rounded-2xl border border-zinc-800 bg-zinc-950/95 p-1.5 text-xs text-zinc-300 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-100 select-none max-h-[90vh] overflow-y-auto overscroll-contain modern-scrollbar"
        onClick={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        {/* Section: View / Scaling Mode */}
        {settings.viewerContextMenu?.showFitModes !== false && (
          <>
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center justify-between">
              <span>View & Scaling Mode</span>
              <span className="text-zinc-600 font-mono text-[9px] capitalize">{fitMode}</span>
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => { handleSetFitMode('contain'); setContextMenuPos(null); }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                  fitMode === 'contain' ? 'bg-sky-500/15 text-sky-300 font-semibold' : 'hover:bg-zinc-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Maximize2 className="h-3.5 w-3.5 text-zinc-400" />
                  Fit to Window
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">0</span>
              </button>

              <button
                type="button"
                onClick={() => { handleSetFitMode('fitWidth'); setContextMenuPos(null); }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                  fitMode === 'fitWidth' ? 'bg-sky-500/15 text-sky-300 font-semibold' : 'hover:bg-zinc-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Columns className="h-3.5 w-3.5 rotate-90 text-sky-400" />
                  Fit to Width
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">W</span>
              </button>

              <button
                type="button"
                onClick={() => { handleSetFitMode('fitHeight'); setContextMenuPos(null); }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                  fitMode === 'fitHeight' ? 'bg-sky-500/15 text-sky-300 font-semibold' : 'hover:bg-zinc-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Columns className="h-3.5 w-3.5 text-sky-400" />
                  Fit to Height
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">Shift+H</span>
              </button>

              <button
                type="button"
                onClick={() => { handleSetFitMode('original'); setContextMenuPos(null); }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                  fitMode === 'original' ? 'bg-sky-500/15 text-sky-300 font-semibold' : 'hover:bg-zinc-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-emerald-400">1:1</span>
                  Original Size (100%)
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">1</span>
              </button>

              <button
                type="button"
                onClick={() => { handleSetFitMode('cover'); setContextMenuPos(null); }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                  fitMode === 'cover' ? 'bg-sky-500/15 text-sky-300 font-semibold' : 'hover:bg-zinc-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Maximize className="h-3.5 w-3.5 text-indigo-400" />
                  Fill Screen (Cover)
                </span>
              </button>

              <button
                type="button"
                onClick={() => { handleSetFitMode('webtoon'); setContextMenuPos(null); }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                  fitMode === 'webtoon' ? 'bg-amber-500/15 text-amber-300 font-semibold' : 'hover:bg-zinc-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <BookOpen className="h-3.5 w-3.5 text-amber-400" />
                  Webtoon Mode
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">Shift+M</span>
              </button>
            </div>
          </>
        )}

        {/* Section: Navigation */}
        {settings.viewerContextMenu?.showNavigation !== false && (
          <>
            <div className="my-1 border-t border-zinc-800/80" />
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Navigation & Playback
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => { handlePrev(); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous Image
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">← / A</span>
              </button>
              <button
                type="button"
                onClick={() => { handleNext(); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <ChevronRight className="h-3.5 w-3.5" />
                  Next Image
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">→ / D</span>
              </button>
              <button
                type="button"
                onClick={() => { setIsPlayingSlideshow(!isPlayingSlideshow); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  {isPlayingSlideshow ? <Pause className="h-3.5 w-3.5 text-sky-400" /> : <Play className="h-3.5 w-3.5" />}
                  {isPlayingSlideshow ? 'Pause Slideshow' : 'Play Slideshow'}
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">P</span>
              </button>
            </div>
          </>
        )}

        {/* Section: Transformations */}
        {settings.viewerContextMenu?.showTransformations !== false && (
          <>
            <div className="my-1 border-t border-zinc-800/80" />
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Transformations
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => { handleRotateCW(); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <RotateCw className="h-3.5 w-3.5" />
                  Rotate 90° Clockwise
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">R</span>
              </button>
              <button
                type="button"
                onClick={() => { handleRotateCCW(); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <RotateCcw className="h-3.5 w-3.5" />
                  Rotate 90° Counter-Clockwise
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">L</span>
              </button>
              <button
                type="button"
                onClick={() => { handleToggleFlipH(); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <FlipHorizontal className="h-3.5 w-3.5" />
                  Flip Horizontal
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">H</span>
              </button>
              <button
                type="button"
                onClick={() => { handleToggleFlipV(); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <FlipVertical className="h-3.5 w-3.5" />
                  Flip Vertical
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">V</span>
              </button>
              <button
                type="button"
                onClick={() => { resetZoom(); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Maximize2 className="h-3.5 w-3.5" />
                  Reset Zoom & Pan
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">0</span>
              </button>
            </div>
          </>
        )}

        {/* Section: Clipboard Actions */}
        {settings.viewerContextMenu?.showClipboard !== false && (
          <>
            <div className="my-1 border-t border-zinc-800/80" />
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Clipboard
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => { copyCurrentImageToClipboard(); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Copy className="h-3.5 w-3.5 text-sky-400" />
                  Copy Image to Clipboard
                </span>
              </button>
              <button
                type="button"
                onClick={() => { copyFilePath(); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Folder className="h-3.5 w-3.5 text-amber-400" />
                  Copy File Path
                </span>
              </button>
              <button
                type="button"
                onClick={() => { copyFileName(); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Camera className="h-3.5 w-3.5 text-zinc-400" />
                  Copy File Name
                </span>
              </button>
            </div>
          </>
        )}

        {/* Section: Details, Tags & Favorite */}
        {settings.viewerContextMenu?.showDetails !== false && (
          <>
            <div className="my-1 border-t border-zinc-800/80" />
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Details & Metadata
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => { handleToggleInfo(); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Info className="h-3.5 w-3.5 text-blue-400" />
                  Toggle Metadata Inspector
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">I</span>
              </button>
              <button
                type="button"
                onClick={() => { onOpenTagModal(currentImage); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <TagIcon className="h-3.5 w-3.5 text-emerald-400" />
                  Edit Booru Tags
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">T</span>
              </button>
              <button
                type="button"
                onClick={() => { onToggleFavorite(currentImage.id); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Heart className={`h-3.5 w-3.5 ${currentImage.isFavorite ? 'fill-rose-500 text-rose-500' : 'text-zinc-400'}`} />
                  {currentImage.isFavorite ? 'Remove Favorite' : 'Add to Favorites'}
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">S</span>
              </button>
            </div>
          </>
        )}

        {/* Section: Viewer Configuration */}
        {settings.viewerContextMenu?.showQuickConfig !== false && (
          <>
            <div className="my-1 border-t border-zinc-800/80" />
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Viewer Configuration
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => { handleTogglePinHeader(); setContextMenuPos(null); }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Pin className={`h-3.5 w-3.5 ${isHeaderPinned ? 'fill-amber-400 text-amber-400 rotate-45' : 'text-zinc-400'}`} />
                  {isHeaderPinned ? 'Unpin Top Header (Auto-hide)' : 'Pin Top Header (Always Visible)'}
                </span>
              </button>

              {/* Nav Zone Width Sub-selector */}
              <div className="px-2.5 py-1.5 rounded-lg bg-zinc-900/60 border border-zinc-800/60 my-1">
                <div className="text-[10px] text-zinc-400 mb-1 flex items-center justify-between">
                  <span>Click Zone Width:</span>
                  <span className="text-sky-400 font-mono font-bold">{navZoneWidthPercent}%</span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[15, 20, 25, 30].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => handleSetNavZoneWidth(w)}
                      className={`px-1 py-0.5 rounded text-[10px] font-mono transition-colors text-center ${
                        navZoneWidthPercent === w ? 'bg-sky-500 text-white font-bold' : 'bg-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {w}%
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!document.fullscreenElement) {
                    containerRef.current?.requestFullscreen?.();
                  } else {
                    document.exitFullscreen?.();
                  }
                  setContextMenuPos(null);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/80 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Maximize2 className="h-3.5 w-3.5" />
                  Toggle Fullscreen
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">F11</span>
              </button>
            </div>
          </>
        )}

        {/* In-Viewer Preferences Trigger */}
        <div className="my-1 border-t border-zinc-800/80" />
        <button
          type="button"
          onClick={() => {
            setIsViewerSettingsOpen(true);
            setContextMenuPos(null);
          }}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-sky-500/15 text-sky-400 hover:text-sky-300 transition-colors font-medium"
        >
          <span className="flex items-center gap-2">
            <Settings className="h-3.5 w-3.5 text-sky-400" />
            Viewer Preferences...
          </span>
        </button>

        {/* Close Button */}
        <button
          type="button"
          onClick={() => { onClose(); setContextMenuPos(null); }}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-rose-300 hover:bg-rose-950/40 hover:text-rose-200 transition-colors mt-0.5"
        >
          <span className="flex items-center gap-2">
            <X className="h-3.5 w-3.5" />
            Close Viewer
          </span>
          <span className="text-[10px] text-rose-400/70 font-mono">Esc</span>
        </button>
      </div>
    )}

    {/* In-Viewer Preferences & Customization Modal */}
    <ImageViewerSettingsModal
      isOpen={isViewerSettingsOpen}
      settings={settings}
      onClose={() => setIsViewerSettingsOpen(false)}
      onUpdateSetting={(key, val) => onUpdateSetting?.(key, val)}
    />

    {/* Floating Toast Notification */}
    {copiedNotice && (
      <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-sky-500/90 text-white px-4 py-2 text-xs font-semibold shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-150 flex items-center gap-2">
        <Check className="h-4 w-4" />
        <span>{copiedNotice}</span>
      </div>
    )}
  </div>
);
};
