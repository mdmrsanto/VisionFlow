import React, { useState } from 'react';
import { 
  X, 
  Settings, 
  Eye, 
  Sliders, 
  MousePointer, 
  Menu, 
  ZoomIn, 
  Columns, 
  Play, 
  Heart, 
  Tag as TagIcon, 
  RotateCw, 
  Download, 
  Film, 
  Info, 
  Maximize2, 
  Pin, 
  Check, 
  Sparkles,
  Layers,
  Copy,
  BookOpen
} from 'lucide-react';
import { ViewerSettings, ViewerButtonsConfig, ViewerContextMenuConfig, MouseWheelAction, ClickAction } from '../types';

interface ImageViewerSettingsModalProps {
  isOpen: boolean;
  settings: ViewerSettings;
  onClose: () => void;
  onUpdateSetting: <K extends keyof ViewerSettings>(key: K, value: ViewerSettings[K]) => void;
}

type TabType = 'display' | 'toolbar' | 'contextMenu' | 'gestures';

export const ImageViewerSettingsModal: React.FC<ImageViewerSettingsModalProps> = ({
  isOpen,
  settings,
  onClose,
  onUpdateSetting,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('display');

  if (!isOpen) return null;

  const currentOpacity = settings.viewerBackgroundOpacity ?? 95;
  const currentButtons: ViewerButtonsConfig = settings.viewerButtons || {};
  const currentContextMenu: ViewerContextMenuConfig = settings.viewerContextMenu || {};

  const handleUpdateToolbarButton = (key: keyof ViewerButtonsConfig, enabled: boolean) => {
    const updated = {
      ...currentButtons,
      [key]: enabled,
    };
    onUpdateSetting('viewerButtons', updated);
  };

  const handleUpdateContextMenu = (key: keyof ViewerContextMenuConfig, enabled: boolean) => {
    const updated = {
      ...currentContextMenu,
      [key]: enabled,
    };
    onUpdateSetting('viewerContextMenu', updated);
  };

  const handleSetAllToolbarButtons = (val: boolean) => {
    const allKeys: (keyof ViewerButtonsConfig)[] = [
      'showZoom',
      'showFitMode',
      'showPinHeader',
      'showSlideshow',
      'showFavorite',
      'showTags',
      'showTransform',
      'showDownload',
      'showFilmstrip',
      'showInfo',
      'showAnimToggle',
      'showFullscreen',
    ];
    const updated: ViewerButtonsConfig = {};
    allKeys.forEach((k) => {
      updated[k] = val;
    });
    onUpdateSetting('viewerButtons', updated);
  };

  return (
    <div
      id="viewer-settings-modal-backdrop"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150 select-none"
      onClick={onClose}
      onWheel={(e) => e.stopPropagation()}
    >
      <div
        id="viewer-settings-modal"
        className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-950/95 p-6 shadow-2xl backdrop-blur-xl text-zinc-300 max-h-[90vh] flex flex-col modern-scrollbar overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/30">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                Viewer Customization & Preferences
              </h2>
              <p className="text-xs text-zinc-400">
                Configure toolbar icons, context menu options, opacity & navigation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
            title="Close Settings (Esc)"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1.5 pt-4 pb-3 border-b border-zinc-800/60 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('display')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'display'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-xs'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Display & Opacity
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('toolbar')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'toolbar'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-xs'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Toolbar Icons
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('contextMenu')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'contextMenu'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-xs'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
            }`}
          >
            <Menu className="h-3.5 w-3.5" />
            Right-Click Menu
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('gestures')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'gestures'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-xs'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
            }`}
          >
            <MousePointer className="h-3.5 w-3.5" />
            Gestures & Shortcuts
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="flex-1 overflow-y-auto py-4 space-y-5 modern-scrollbar pr-1">
          {/* TAB 1: Display & Opacity */}
          {activeTab === 'display' && (
            <div className="space-y-5">
              {/* Opacity Slider */}
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-sky-400" />
                    <span className="text-sm font-semibold text-white">Viewer Background Opacity</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-500/40 text-sky-300 font-mono text-xs font-bold">
                    {currentOpacity}%
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mb-3">
                  Adjust the background darkness of the fullscreen image viewer. Lower opacity lets the gallery peek through underneath.
                </p>
                <div className="flex items-center gap-4">
                  <span className="text-[11px] text-zinc-500 font-mono">20%</span>
                  <input
                    type="range"
                    min="20"
                    max="100"
                    step="5"
                    value={currentOpacity}
                    onChange={(e) => onUpdateSetting('viewerBackgroundOpacity', Number(e.target.value))}
                    className="flex-1 h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
                  />
                  <span className="text-[11px] text-zinc-500 font-mono">100% (Solid)</span>
                </div>
                {/* Opacity Quick Presets */}
                <div className="flex items-center gap-2 mt-3 pt-3 border-t border-zinc-800/60">
                  <span className="text-[11px] text-zinc-500">Quick Presets:</span>
                  {[50, 75, 85, 95, 100].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onUpdateSetting('viewerBackgroundOpacity', preset)}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors ${
                        currentOpacity === preset
                          ? 'bg-sky-500 text-white font-bold'
                          : 'bg-zinc-800/80 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Header Behavior & Pinning */}
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm font-semibold text-white block">Pin Top Header Bar</span>
                    <span className="text-xs text-zinc-400 block">
                      Keep the top toolbar permanently visible instead of auto-hiding
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateSetting('viewerHeaderPinned', !settings.viewerHeaderPinned)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      settings.viewerHeaderPinned ? 'bg-sky-500' : 'bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        settings.viewerHeaderPinned ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Auto-Hide Inactivity Timer */}
                <div className="pt-3 border-t border-zinc-800/60">
                  <label className="text-xs font-semibold text-zinc-300 block mb-1">
                    Auto-Hide Inactivity Delay
                  </label>
                  <p className="text-[11px] text-zinc-500 mb-2">
                    Controls how quickly the top bar fades out when moving mouse away:
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { val: 1.5, label: '1.5s (Fast)' },
                      { val: 2.5, label: '2.5s (Normal)' },
                      { val: 4, label: '4.0s (Slow)' },
                      { val: 0, label: 'Never (Always On)' },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => onUpdateSetting('autoHideControlsDelay', opt.val)}
                        className={`px-2 py-1.5 rounded-lg text-xs font-medium transition-colors text-center ${
                          settings.autoHideControlsDelay === opt.val
                            ? 'bg-sky-500 text-white font-semibold shadow-xs'
                            : 'bg-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-750'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Smooth Transitions */}
                <div className="pt-3 border-t border-zinc-800/60 flex items-center justify-between">
                  <div>
                    <span className="text-sm font-semibold text-white block">Smooth Visual Transitions</span>
                    <span className="text-xs text-zinc-400 block">
                      Enable hardware-accelerated animations during pan, zoom & navigation
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateSetting('smoothTransitions', !settings.smoothTransitions)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      settings.smoothTransitions ? 'bg-sky-500' : 'bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        settings.smoothTransitions ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Toolbar Icons Customization */}
          {activeTab === 'toolbar' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">Top Action Bar Icons</h3>
                  <p className="text-xs text-zinc-400">
                    Choose which icons appear in the top header. Hide unused ones for a minimal look:
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSetAllToolbarButtons(true)}
                    className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-300 font-medium transition-colors"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleSetAllToolbarButtons(false);
                      handleUpdateToolbarButton('showZoom', true);
                    }}
                    className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-300 font-medium transition-colors"
                  >
                    Minimal
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { key: 'showZoom' as const, label: 'Zoom Controls', desc: 'Zoom in (+), Zoom out (-), Reset fit (0)', icon: <ZoomIn className="h-4 w-4 text-sky-400" /> },
                  { key: 'showFitMode' as const, label: 'Fit & Scaling Dropdown', desc: 'Contain, Fit width/height, 1:1, Webtoon', icon: <Columns className="h-4 w-4 text-sky-400" /> },
                  { key: 'showAnimToggle' as const, label: 'Animation Toggle', desc: 'Play/pause controls for GIF & WebP', icon: <Film className="h-4 w-4 text-emerald-400" /> },
                  { key: 'showSlideshow' as const, label: 'Slideshow Toggle', desc: 'Play or pause slideshow auto-play (P)', icon: <Play className="h-4 w-4 text-sky-400" /> },
                  { key: 'showFavorite' as const, label: 'Favorite Heart', desc: 'Bookmark or unmark as favorite (S)', icon: <Heart className="h-4 w-4 text-rose-400" /> },
                  { key: 'showTags' as const, label: 'Booru Tags Badge', desc: 'Inspect & tag images modal (T)', icon: <TagIcon className="h-4 w-4 text-emerald-400" /> },
                  { key: 'showTransform' as const, label: 'Rotate & Flip', desc: 'Rotate clockwise (R) & Flip horizontal (H)', icon: <RotateCw className="h-4 w-4 text-amber-400" /> },
                  { key: 'showDownload' as const, label: 'Download Button', desc: 'Save media file to local machine', icon: <Download className="h-4 w-4 text-zinc-400" /> },
                  { key: 'showFilmstrip' as const, label: 'Filmstrip Scrubber', desc: 'Toggle thumbnail strip dock (M)', icon: <Film className="h-4 w-4 text-indigo-400" /> },
                  { key: 'showInfo' as const, label: 'Metadata Inspector', desc: 'EXIF, resolution, dimensions (I)', icon: <Info className="h-4 w-4 text-blue-400" /> },
                  { key: 'showFullscreen' as const, label: 'Fullscreen Toggle', desc: 'Toggle window fullscreen (F)', icon: <Maximize2 className="h-4 w-4 text-zinc-400" /> },
                  { key: 'showPinHeader' as const, label: 'Pin Header Button', desc: 'Keep top bar always visible', icon: <Pin className="h-4 w-4 text-amber-400" /> },
                ].map((item) => {
                  const isChecked = currentButtons[item.key] !== false;
                  return (
                    <label
                      key={item.key}
                      className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-all ${
                        isChecked
                          ? 'border-sky-500/40 bg-sky-950/20 text-white'
                          : 'border-zinc-800/80 bg-zinc-900/30 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => handleUpdateToolbarButton(item.key, e.target.checked)}
                        className="mt-0.5 accent-sky-500 h-4 w-4 rounded shrink-0 cursor-pointer"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          {item.icon}
                          <span className="text-xs font-semibold text-zinc-200">{item.label}</span>
                        </div>
                        <p className="text-[11px] text-zinc-500 truncate">{item.desc}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: Context Menu Customization */}
          {activeTab === 'contextMenu' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-white">Right-Click Context Menu Sections</h3>
                <p className="text-xs text-zinc-400">
                  Select which sections appear in the image viewer right-click context menu:
                </p>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    key: 'showFitModes' as const,
                    label: 'View & Scaling Modes',
                    desc: 'Fit to Window, Fit Width, Fit Height, 1:1 Original, Fill Screen, Webtoon Mode',
                    icon: <Columns className="h-4 w-4 text-sky-400" />,
                  },
                  {
                    key: 'showNavigation' as const,
                    label: 'Navigation & Playback',
                    desc: 'Previous Image (A/←), Next Image (D/→), Play/Pause Slideshow (P)',
                    icon: <Play className="h-4 w-4 text-emerald-400" />,
                  },
                  {
                    key: 'showTransformations' as const,
                    label: 'Transformations',
                    desc: 'Rotate 90° CW, Rotate 90° CCW, Flip Horizontal, Flip Vertical, Reset Zoom',
                    icon: <RotateCw className="h-4 w-4 text-amber-400" />,
                  },
                  {
                    key: 'showClipboard' as const,
                    label: 'Clipboard Actions',
                    desc: 'Copy Image to Clipboard, Copy File Path, Copy File Name',
                    icon: <Copy className="h-4 w-4 text-indigo-400" />,
                  },
                  {
                    key: 'showDetails' as const,
                    label: 'Metadata, Tags & Favorites',
                    desc: 'Toggle Metadata Inspector (I), Edit Booru Tags (T), Add/Remove Favorite (S)',
                    icon: <TagIcon className="h-4 w-4 text-rose-400" />,
                  },
                  {
                    key: 'showQuickConfig' as const,
                    label: 'Viewer Layout & Quick Config',
                    desc: 'Pin Top Header, Click Zone Width Selector, Fullscreen (F)',
                    icon: <Sliders className="h-4 w-4 text-zinc-400" />,
                  },
                ].map((item) => {
                  const isChecked = currentContextMenu[item.key] !== false;
                  return (
                    <label
                      key={item.key}
                      className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-all ${
                        isChecked
                          ? 'border-sky-500/40 bg-sky-950/20 text-white'
                          : 'border-zinc-800/80 bg-zinc-900/30 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => handleUpdateContextMenu(item.key, e.target.checked)}
                        className="mt-0.5 accent-sky-500 h-4 w-4 rounded shrink-0 cursor-pointer"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          {item.icon}
                          <span className="text-xs font-semibold text-zinc-200">{item.label}</span>
                        </div>
                        <p className="text-[11px] text-zinc-500">{item.desc}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: Gestures & Navigation */}
          {activeTab === 'gestures' && (
            <div className="space-y-4">
              {/* Mouse Wheel Action */}
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4">
                <label className="text-xs font-semibold text-zinc-300 block mb-1">
                  Mouse Wheel Action
                </label>
                <p className="text-[11px] text-zinc-500 mb-2">
                  Action performed when scrolling mouse wheel over image canvas:
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { val: 'zoom' as MouseWheelAction, label: 'Zoom In / Out' },
                    { val: 'navigate' as MouseWheelAction, label: 'Next / Prev Image' },
                    { val: 'pan' as MouseWheelAction, label: 'Pan Vertically' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => onUpdateSetting('mouseWheelAction', opt.val)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors text-center ${
                        settings.mouseWheelAction === opt.val
                          ? 'bg-sky-500 text-white font-semibold'
                          : 'bg-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Double Click Action */}
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4">
                <label className="text-xs font-semibold text-zinc-300 block mb-1">
                  Double Click Action
                </label>
                <p className="text-[11px] text-zinc-500 mb-2">
                  Action performed when double-clicking on an image:
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { val: 'toggleZoom' as ClickAction, label: 'Toggle Zoom' },
                    { val: 'fullscreen' as ClickAction, label: 'Fullscreen' },
                    { val: 'reset' as ClickAction, label: 'Reset Fit' },
                    { val: 'openInfo' as ClickAction, label: 'Metadata' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => onUpdateSetting('doubleClickAction', opt.val)}
                      className={`px-2 py-1.5 rounded-lg text-xs font-medium transition-colors text-center ${
                        settings.doubleClickAction === opt.val
                          ? 'bg-sky-500 text-white font-semibold'
                          : 'bg-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Side Click Zones Width */}
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-zinc-300">
                    Side Click Navigation Zones
                  </label>
                  <span className="text-sky-400 font-mono text-xs font-bold">
                    {settings.viewerNavZoneWidthPercent || 20}%
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 mb-2">
                  Width of the left and right invisible screen edges for clicking previous/next:
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {[15, 20, 25, 30].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onUpdateSetting('viewerNavZoneWidthPercent', w)}
                      className={`px-2 py-1.5 rounded-lg text-xs font-mono transition-colors text-center ${
                        (settings.viewerNavZoneWidthPercent || 20) === w
                          ? 'bg-sky-500 text-white font-bold'
                          : 'bg-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {w}% Width
                    </button>
                  ))}
                </div>
              </div>

              {/* Webtoon Column Width */}
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4">
                <label className="text-xs font-semibold text-zinc-300 block mb-1">
                  Webtoon Waterfall Max Width
                </label>
                <p className="text-[11px] text-zinc-500 mb-2">
                  Maximum column width when reading in continuous Webtoon mode:
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { val: 'compact' as const, label: 'Compact (800px)' },
                    { val: 'medium' as const, label: 'Medium (1100px)' },
                    { val: 'full' as const, label: 'Full Width (100%)' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => onUpdateSetting('webtoonMaxWidth', opt.val)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors text-center ${
                        (settings.webtoonMaxWidth || 'medium') === opt.val
                          ? 'bg-sky-500 text-white font-semibold'
                          : 'bg-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-4 border-t border-zinc-800/80 shrink-0">
          <span className="text-[11px] text-zinc-500">
            Settings are automatically saved and applied instantly
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold shadow-md shadow-sky-500/20 transition-all active:scale-95"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
