import React, { useState } from 'react';
import { 
  X, 
  MousePointer, 
  Keyboard, 
  Cpu, 
  Palette, 
  Tag as TagIcon, 
  Database, 
  RotateCcw, 
  Save, 
  Plus, 
  Trash2,
  Check,
  ShieldAlert,
  Search,
  Clock,
  History
} from 'lucide-react';
import { AppTheme, CustomTagCategory, FitMode, MouseWheelAction, ClickAction, ViewerSettings } from '../types';
import { DEFAULT_SETTINGS, formatBytes } from '../utils/storage';
import { clearVaultSearchHistory, clearAllSearchHistory } from '../utils/vaultHistory';

interface SettingsModalProps {
  settings: ViewerSettings;
  imageCount: number;
  totalStorageBytes: number;
  activeVaultId?: string | null;
  activeVaultName?: string;
  onSaveSettings: (newSettings: ViewerSettings) => void;
  onResetToDefaults: () => void;
  onClearAllData: () => void;
  onClose: () => void;
}

type TabType = 'mouse' | 'keyboard' | 'performance' | 'appearance' | 'booru' | 'data';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  imageCount,
  totalStorageBytes,
  activeVaultId,
  activeVaultName,
  onSaveSettings,
  onResetToDefaults,
  onClearAllData,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('mouse');
  const [current, setCurrent] = useState<ViewerSettings>({ ...settings });
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#ec4899');
  const [savedNotice, setSavedNotice] = useState(false);
  const [historyNotice, setHistoryNotice] = useState<string | null>(null);

  const updateSetting = <K extends keyof ViewerSettings>(key: K, value: ViewerSettings[K]) => {
    const updated = { ...current, [key]: value };
    setCurrent(updated);
    onSaveSettings(updated);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1500);
  };

  const handleAddCustomTagCategory = () => {
    if (!newCatName.trim()) return;
    const id = newCatName.trim().toLowerCase().replace(/\s+/g, '_');
    if (current.customTagCategories.some((c) => c.id === id)) return;

    const newCat: CustomTagCategory = {
      id,
      name: newCatName.trim(),
      color: newCatColor,
      bgColor: `${newCatColor}20`,
      borderColor: newCatColor,
    };

    const updated = {
      ...current,
      customTagCategories: [...current.customTagCategories, newCat],
    };
    setCurrent(updated);
    onSaveSettings(updated);
    setNewCatName('');
  };

  const handleRemoveCustomTagCategory = (id: string) => {
    const updated = {
      ...current,
      customTagCategories: current.customTagCategories.filter((c) => c.id !== id),
    };
    setCurrent(updated);
    onSaveSettings(updated);
  };

  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'mouse', label: 'Mouse & Controls', icon: <MousePointer className="h-4 w-4" /> },
    { id: 'keyboard', label: 'Keyboard Shortcuts', icon: <Keyboard className="h-4 w-4" /> },
    { id: 'performance', label: 'Memory & Preload', icon: <Cpu className="h-4 w-4" /> },
    { id: 'appearance', label: 'Theme & Layout', icon: <Palette className="h-4 w-4" /> },
    { id: 'booru', label: 'Booru Tag Categories', icon: <TagIcon className="h-4 w-4" /> },
    { id: 'data', label: 'Local Storage & Data', icon: <Database className="h-4 w-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md animate-in fade-in duration-150">
      <div className="flex h-[85vh] w-full max-w-4xl flex-col rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-white">App Settings & Preferences</h2>
            {savedNotice && (
              <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
                <Check className="h-3 w-3" />
                Saved & Remembered
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body (Tab Nav + Tab Content) */}
        <div className="flex flex-1 overflow-hidden flex-col md:flex-row">
          {/* Tabs Column */}
          <div className="w-full md:w-56 border-b md:border-b-0 md:border-r border-zinc-800 bg-zinc-900/40 p-3 space-y-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'bg-zinc-800 text-white shadow-sm'
                    : 'text-zinc-400 hover:bg-zinc-850 hover:text-zinc-200'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Panel Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {/* Mouse & Controls */}
            {activeTab === 'mouse' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-semibold text-white">Mouse Controls & Interactions</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Customize how your mouse wheel, clicks, and drag behave in the viewer.
                  </p>
                </div>

                <div className="space-y-4 text-xs">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1.5">
                      Mouse Wheel Action:
                    </label>
                    <select
                      value={current.mouseWheelAction}
                      onChange={(e) => updateSetting('mouseWheelAction', e.target.value as MouseWheelAction)}
                      className="w-full max-w-xs rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-white focus:outline-none"
                    >
                      <option value="zoom">Zoom In / Zoom Out (Default)</option>
                      <option value="navigate">Next / Previous Image (Fast Scrubbing)</option>
                      <option value="pan">Pan Vertically</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1.5">
                      Double Click Action:
                    </label>
                    <select
                      value={current.doubleClickAction}
                      onChange={(e) => updateSetting('doubleClickAction', e.target.value as ClickAction)}
                      className="w-full max-w-xs rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-white focus:outline-none"
                    >
                      <option value="toggleZoom">Toggle Zoom (Fit &lt;-&gt; 200%)</option>
                      <option value="fullscreen">Toggle Fullscreen</option>
                      <option value="reset">Reset Zoom & Pan</option>
                      <option value="openInfo">Toggle Info Inspector</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1.5">
                      Middle Click Action:
                    </label>
                    <select
                      value={current.middleClickAction}
                      onChange={(e) => updateSetting('middleClickAction', e.target.value as ClickAction)}
                      className="w-full max-w-xs rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-white focus:outline-none"
                    >
                      <option value="resetZoom">Reset Zoom to Fit</option>
                      <option value="closeViewer">Close Viewer</option>
                      <option value="toggleFit">Toggle 1:1 Original Size</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1.5">
                      Zoom Step Sensitivity:
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min="0.1"
                        max="0.5"
                        step="0.05"
                        value={current.zoomStep}
                        onChange={(e) => updateSetting('zoomStep', parseFloat(e.target.value))}
                        className="w-48 accent-sky-500"
                      />
                      <span className="font-mono text-zinc-300">{Math.round(current.zoomStep * 100)}%</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Keyboard Shortcuts */}
            {activeTab === 'keyboard' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-semibold text-white">Keyboard Navigation & Shortcuts</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Standard shortcuts designed for high-speed single-handed or dual-handed image curation.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {[
                    { key: '→ / D', desc: 'Next Image' },
                    { key: '← / A', desc: 'Previous Image' },
                    { key: 'Space / K / P', desc: 'Play / Pause Animation' },
                    { key: '. (Period)', desc: 'Step 1 Frame Forward' },
                    { key: ', (Comma)', desc: 'Step 1 Frame Backward' },
                    { key: '[ / ]', desc: 'Decrease / Increase Speed' },
                    { key: '+ / =', desc: 'Zoom In' },
                    { key: '- / _', desc: 'Zoom Out' },
                    { key: '0', desc: 'Reset Zoom (Fit to Screen)' },
                    { key: '1', desc: '100% Original Resolution' },
                    { key: 'F', desc: 'Toggle Fullscreen' },
                    { key: 'R', desc: 'Rotate 90° Clockwise' },
                    { key: 'L', desc: 'Rotate 90° Counter-Clockwise' },
                    { key: 'H', desc: 'Flip Horizontal' },
                    { key: 'V', desc: 'Flip Vertical' },
                    { key: 'S', desc: 'Toggle Favorite (Star)' },
                    { key: 'T', desc: 'Open Booru Tags Manager' },
                    { key: 'M / Shift+T', desc: 'Toggle Thumbnail Filmstrip' },
                    { key: 'Ctrl + B', desc: 'Toggle Sidebar' },
                    { key: 'I', desc: 'Toggle EXIF / Metadata Inspector' },
                    { key: 'Delete', desc: 'Delete Current Image' },
                    { key: 'Esc', desc: 'Close Viewer / Exit Modals' },
                  ].map((sc) => (
                    <div
                      key={sc.key}
                      className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3.5 py-2"
                    >
                      <span className="text-zinc-300">{sc.desc}</span>
                      <kbd className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-200 border border-zinc-700">
                        {sc.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Performance & Memory */}
            {activeTab === 'performance' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-semibold text-white">Memory Efficiency & Preload Buffer</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Fine-tune memory management for large directories and high-resolution galleries.
                  </p>
                </div>

                <div className="space-y-5 text-xs">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                    <label className="block font-medium text-zinc-200 mb-1">
                      Max Preloaded Images Buffer:
                    </label>
                    <p className="text-zinc-400 mb-3 text-[11px]">
                      Controls how many adjacent images are pre-cached in memory ahead and behind. Lower values save RAM for systems with thousands of 4K photos; higher values yield instant transitions.
                    </p>
                    <div className="flex items-center gap-4">
                      <input
                        type="range"
                        min="1"
                        max="10"
                        step="1"
                        value={current.maxPreloadImages}
                        onChange={(e) => updateSetting('maxPreloadImages', parseInt(e.target.value, 10))}
                        className="w-56 accent-sky-500"
                      />
                      <span className="font-bold text-sky-400 text-sm">{current.maxPreloadImages} images</span>
                      <span className="text-[11px] text-zinc-500">
                        ({current.maxPreloadImages} ahead, {current.maxPreloadImages} behind)
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                    <label className="block font-medium text-zinc-200 mb-1">
                      Maximum Image Memory Cache (RAM):
                    </label>
                    <p className="text-zinc-400 mb-3 text-[11px]">
                      Caps decoded image pixel texture memory in browser RAM between 100 MB and 500 MB. Smooths image streaming and prevents lags or memory exhaustion when browsing large vaults with thousands of high-resolution images.
                    </p>
                    <div className="flex items-center gap-4">
                      <input
                        type="range"
                        min="100"
                        max="500"
                        step="25"
                        value={current.maxMemoryCacheMb ?? 250}
                        onChange={(e) => updateSetting('maxMemoryCacheMb', parseInt(e.target.value, 10))}
                        className="w-56 accent-sky-500"
                      />
                      <span className="font-bold text-sky-400 text-sm">{current.maxMemoryCacheMb ?? 250} MB</span>
                      <span className="text-[11px] text-zinc-500">
                        (Recommended: 250 MB)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                    <div>
                      <p className="font-medium text-zinc-200">Priority Local Image Viewing First</p>
                      <p className="text-zinc-400 text-[11px] mt-0.5">
                        Prioritizes offline browser cache and disk assets before querying remote sources.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={current.priorityLocalFirst}
                      onChange={(e) => updateSetting('priorityLocalFirst', e.target.checked)}
                      className="h-4 w-4 accent-sky-500 rounded"
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                    <div>
                      <p className="font-medium text-zinc-200">Loop Gallery Navigation</p>
                      <p className="text-zinc-400 text-[11px] mt-0.5">
                        Wrap around from last image to first image smoothly.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={current.loopNavigation}
                      onChange={(e) => updateSetting('loopNavigation', e.target.checked)}
                      className="h-4 w-4 accent-sky-500 rounded"
                    />
                  </div>

                  {/* Animated Media Settings */}
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-4">
                    <div className="border-b border-zinc-800/80 pb-2">
                      <p className="font-medium text-white flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                        Animated Pictures & Media Controls
                      </p>
                      <p className="text-zinc-400 text-[11px] mt-0.5">
                        Settings for GIF, animated WebP, APNG, animated SVG, and video loops.
                      </p>
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-zinc-200">Autoplay Animated Pictures</p>
                        <p className="text-zinc-400 text-[11px] mt-0.5">
                          Automatically start playback when opening animated images.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={current.autoplayAnimations !== false}
                        onChange={(e) => updateSetting('autoplayAnimations', e.target.checked)}
                        className="h-4 w-4 accent-emerald-500 rounded"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-zinc-200">Continuous Animation Looping</p>
                        <p className="text-zinc-400 text-[11px] mt-0.5">
                          Keep animated frames looping seamlessly instead of stopping after 1 iteration.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={current.loopAnimations !== false}
                        onChange={(e) => updateSetting('loopAnimations', e.target.checked)}
                        className="h-4 w-4 accent-emerald-500 rounded"
                      />
                    </div>

                    <div>
                      <label className="block font-medium text-zinc-200 mb-1">
                        Gallery Grid Thumbnail Animation:
                      </label>
                      <p className="text-zinc-400 text-[11px] mb-2">
                        Configure how animated GIFs and WebP are rendered in the gallery grid. Hover or static modes significantly reduce CPU and GPU usage on large collections.
                      </p>
                      <select
                        value={current.animateThumbnails || 'always'}
                        onChange={(e) =>
                          updateSetting('animateThumbnails', e.target.value as 'always' | 'hover' | 'never')
                        }
                        className="w-full max-w-xs rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                      >
                        <option value="always">Always Animate (Full motion grid)</option>
                        <option value="hover">Animate on Hover Only (Balanced performance)</option>
                        <option value="never">Static Only (Maximum battery & RAM efficiency)</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Appearance & Themes */}
            {activeTab === 'appearance' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-semibold text-white">Appearance, Theme & Layout</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Customize dark-room themes, grid densities, and default fit modes.
                  </p>
                </div>

                <div className="space-y-4 text-xs">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-2">Theme Archetype:</label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-w-lg">
                      {[
                        { id: 'dark', label: 'Dark Studio (Default)', color: '#090d16' },
                        { id: 'oled', label: 'Pure OLED Black', color: '#000000' },
                        { id: 'slate', label: 'Slate Blue', color: '#0f172a' },
                        { id: 'studio', label: 'Neutral Studio Gray', color: '#18181b' },
                        { id: 'light', label: 'Clean Studio Light', color: '#f8fafc' },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => updateSetting('theme', t.id as AppTheme)}
                          className={`flex items-center gap-2 rounded-xl border p-2.5 transition-all text-left ${
                            current.theme === t.id
                              ? 'border-sky-500 ring-2 ring-sky-500/30'
                              : 'border-zinc-800 bg-zinc-900 hover:border-zinc-700'
                          }`}
                        >
                          <span
                            className="h-4 w-4 rounded-full border border-white/20"
                            style={{ backgroundColor: t.color }}
                          />
                          <span className="truncate text-zinc-200">{t.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1.5">
                      Thumbnail Gallery Size:
                    </label>
                    <div className="flex gap-2">
                      {[
                        { id: 'sm', label: 'Small' },
                        { id: 'md', label: 'Medium' },
                        { id: 'lg', label: 'Large' },
                        { id: 'xl', label: 'Extra Large' },
                      ].map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => updateSetting('thumbnailSize', s.id as any)}
                          className={`rounded-xl border px-3 py-1.5 font-medium transition-colors ${
                            current.thumbnailSize === s.id
                              ? 'border-sky-500 bg-sky-500/10 text-sky-300'
                              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1.5">
                      Gallery Layout Mode:
                    </label>
                    <div className="flex gap-2">
                      {[
                        { id: 'grid', label: 'Grid Cards' },
                        { id: 'masonry', label: 'Masonry (Pinterest)' },
                        { id: 'list', label: 'List View' },
                      ].map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => updateSetting('galleryLayout', l.id as any)}
                          className={`rounded-xl border px-3.5 py-1.5 font-medium transition-colors ${
                            current.galleryLayout === l.id
                              ? 'border-sky-500 bg-sky-500/10 text-sky-300'
                              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {l.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1.5">
                      Gallery Display Mode:
                    </label>
                    <div className="flex gap-2">
                      {[
                        { id: 'infinite', label: '∞ Infinite Feed' },
                        { id: 'paginated', label: '📑 Paginated Pages' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateSetting('galleryMode', m.id as any)}
                          className={`rounded-xl border px-3.5 py-1.5 font-medium transition-colors ${
                            current.galleryMode === m.id
                              ? 'border-sky-500 bg-sky-500/10 text-sky-300'
                              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1.5">
                      Items Per Page / Load Batch:
                    </label>
                    <div className="flex gap-2">
                      {[25, 50, 100, 250, 500].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => updateSetting('itemsPerPage', num)}
                          className={`rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                            current.itemsPerPage === num
                              ? 'border-sky-500 bg-sky-500/10 text-sky-300'
                              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1.5">
                      Default Viewer Fit Mode:
                    </label>
                    <select
                      value={current.fitMode}
                      onChange={(e) => updateSetting('fitMode', e.target.value as FitMode)}
                      className="w-full max-w-xs rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-white focus:outline-none"
                    >
                      <option value="contain">Fit to Screen (Contain)</option>
                      <option value="cover">Fill Screen (Cover)</option>
                      <option value="original">100% Original 1:1</option>
                      <option value="fitWidth">Fit to Width</option>
                      <option value="fitHeight">Fit to Height</option>
                      <option value="webtoon">Webtoon Mode (Continuous Scroll)</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5 max-w-xs">
                      <label className="font-medium text-zinc-300">
                        Side Navigation Click Zone Width:
                      </label>
                      <span className="font-mono text-xs text-sky-400 font-semibold">
                        {current.viewerNavZoneWidthPercent || 20}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={40}
                      step={5}
                      value={current.viewerNavZoneWidthPercent || 20}
                      onChange={(e) => updateSetting('viewerNavZoneWidthPercent', Number(e.target.value))}
                      className="w-full max-w-xs accent-sky-500 cursor-pointer"
                    />
                    <p className="mt-1 text-xs text-zinc-500">
                      Width of the left (&lt;) and right (&gt;) click navigation areas on the screen.
                    </p>
                  </div>

                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={current.viewerHeaderPinned || false}
                      onChange={(e) => updateSetting('viewerHeaderPinned', e.target.checked)}
                      className="h-4 w-4 rounded border-zinc-700 bg-zinc-800 text-sky-500 focus:ring-sky-500 focus:ring-offset-zinc-900"
                    />
                    <div>
                      <span className="text-zinc-200 font-medium">Pin Viewer Top Header by Default</span>
                      <p className="text-xs text-zinc-500">
                        Keep the header menu permanently visible instead of auto-hiding on mouse inactivity.
                      </p>
                    </div>
                  </label>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1.5">
                      Viewer Filmstrip Dock Position:
                    </label>
                    <select
                      value={current.filmstripPosition || 'bottom'}
                      onChange={(e) => {
                        const pos = e.target.value as any;
                        updateSetting('filmstripPosition', pos);
                        localStorage.setItem('vf_filmstrip_dock', pos);
                      }}
                      className="w-full max-w-xs rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-white focus:outline-none"
                    >
                      <option value="bottom">Bottom Dock (Horizontal)</option>
                      <option value="top">Top Dock (Horizontal)</option>
                      <option value="left">Left Dock (Vertical Column)</option>
                      <option value="right">Right Dock (Vertical Column)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1.5">
                      Viewer Filmstrip Default State:
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          updateSetting('filmstripVisible', true);
                          localStorage.setItem('vf_filmstrip_visible', 'true');
                        }}
                        className={`rounded-xl border px-3.5 py-1.5 font-medium transition-colors ${
                          current.filmstripVisible !== false
                            ? 'border-sky-500 bg-sky-500/10 text-sky-300'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Visible / Open
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateSetting('filmstripVisible', false);
                          localStorage.setItem('vf_filmstrip_visible', 'false');
                        }}
                        className={`rounded-xl border px-3.5 py-1.5 font-medium transition-colors ${
                          current.filmstripVisible === false
                            ? 'border-sky-500 bg-sky-500/10 text-sky-300'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Collapsed / Hidden
                      </button>
                    </div>
                  </div>

                  {/* Image Viewer Background Opacity */}
                  <div className="pt-2 border-t border-zinc-800/80">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block font-medium text-zinc-300">
                        Image Viewer Background Opacity:
                      </label>
                      <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-500/40 text-sky-300 font-mono text-xs font-bold">
                        {current.viewerBackgroundOpacity ?? 95}%
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mb-2">
                      Adjust how dark the viewer overlay is. Lower values reveal the gallery underlying the image.
                    </p>
                    <div className="flex items-center gap-3 max-w-md">
                      <span className="text-[11px] text-zinc-500 font-mono">20%</span>
                      <input
                        type="range"
                        min="20"
                        max="100"
                        step="5"
                        value={current.viewerBackgroundOpacity ?? 95}
                        onChange={(e) => updateSetting('viewerBackgroundOpacity', Number(e.target.value))}
                        className="flex-1 h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
                      />
                      <span className="text-[11px] text-zinc-500 font-mono">100%</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-zinc-800/80 space-y-2">
                    <label className="block font-medium text-zinc-300">
                      Header Menu Bar Customization:
                    </label>
                    <p className="text-[11px] text-zinc-400">
                      Choose which buttons appear in the top header navbar to keep your interface clean. Hidden actions remain accessible via right-click context menus.
                    </p>
                    <div className="grid grid-cols-2 gap-2 pt-1 max-w-md">
                      {[
                        { key: 'showVaults', label: 'Vaults Button' },
                        { key: 'showOpenFolder', label: 'Open Folder Button' },
                        { key: 'showAddImages', label: 'Add Images Button' },
                        { key: 'showGalleryDl', label: 'gallery-dl Button' },
                        { key: 'showDuplicates', label: 'Duplicates Button' },
                        { key: 'showSort', label: 'Sort Dropdown' },
                      ].map((item) => {
                        const currentVal = (current.navbarButtons as any)?.[item.key] !== false;
                        return (
                          <label
                            key={item.key}
                            className={`flex items-center gap-2 rounded-xl border p-2.5 cursor-pointer transition-colors ${
                              currentVal
                                ? 'border-sky-500/50 bg-sky-950/20 text-white'
                                : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={currentVal}
                              onChange={(e) => {
                                const nextConfig = {
                                  ...(current.navbarButtons || {}),
                                  [item.key]: e.target.checked,
                                };
                                updateSetting('navbarButtons', nextConfig as any);
                              }}
                              className="accent-sky-500 h-3.5 w-3.5 rounded"
                            />
                            <span className="text-xs truncate">{item.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Viewer Action Bar Buttons Customization */}
                  <div className="pt-4 border-t border-zinc-800/80">
                    <label className="text-xs font-semibold text-zinc-300 block mb-1">
                      Full Image Viewer Toolbar Customization
                    </label>
                    <p className="text-[11px] text-zinc-500 mb-3">
                      Select which control buttons appear in the top action bar when viewing images full-screen:
                    </p>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[
                        { key: 'showZoom', label: 'Zoom Controls (+ / - / Fit)' },
                        { key: 'showAnimToggle', label: 'Animation Toggle (GIFs)' },
                        { key: 'showSlideshow', label: 'Slideshow Play/Pause' },
                        { key: 'showFavorite', label: 'Favorite Heart (S)' },
                        { key: 'showTags', label: 'Booru Tags Badge (T)' },
                        { key: 'showTransform', label: 'Rotate & Flip (R / H)' },
                        { key: 'showDownload', label: 'Download File' },
                        { key: 'showFilmstrip', label: 'Filmstrip Scrubber (M)' },
                        { key: 'showInfo', label: 'Metadata Inspector (I)' },
                        { key: 'showFullscreen', label: 'Fullscreen Toggle (F)' },
                      ].map((item) => {
                        const currentVal = (current.viewerButtons as any)?.[item.key] !== false;
                        return (
                          <label
                            key={item.key}
                            className={`flex items-center gap-2 rounded-xl border p-2.5 cursor-pointer transition-colors ${
                              currentVal
                                ? 'border-sky-500/50 bg-sky-950/20 text-white'
                                : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={currentVal}
                              onChange={(e) => {
                                const nextConfig = {
                                  ...(current.viewerButtons || {}),
                                  [item.key]: e.target.checked,
                                };
                                updateSetting('viewerButtons', nextConfig as any);
                              }}
                              className="accent-sky-500 h-3.5 w-3.5 rounded"
                            />
                            <span className="text-xs truncate">{item.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Viewer Context Menu Customization */}
                  <div className="pt-4 border-t border-zinc-800/80">
                    <label className="text-xs font-semibold text-zinc-300 block mb-1">
                      Full Image Viewer Right-Click Context Menu Customization
                    </label>
                    <p className="text-[11px] text-zinc-500 mb-3">
                      Select which sections appear in the right-click menu when viewing images full-screen:
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {[
                        { key: 'showFitModes', label: 'View & Scaling Modes (Fit, 1:1, Cover, Webtoon)' },
                        { key: 'showNavigation', label: 'Navigation & Playback (Next, Prev, Slideshow)' },
                        { key: 'showTransformations', label: 'Transformations (Rotate, Flip, Reset Zoom)' },
                        { key: 'showClipboard', label: 'Clipboard Actions (Copy Image, Path, Name)' },
                        { key: 'showDetails', label: 'Metadata & Tags (Info, Booru Tags, Favorite)' },
                        { key: 'showQuickConfig', label: 'Viewer Configuration (Pin, Nav Zones, Fullscreen)' },
                      ].map((item) => {
                        const currentVal = (current.viewerContextMenu as any)?.[item.key] !== false;
                        return (
                          <label
                            key={item.key}
                            className={`flex items-center gap-2 rounded-xl border p-2.5 cursor-pointer transition-colors ${
                              currentVal
                                ? 'border-sky-500/50 bg-sky-950/20 text-white'
                                : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={currentVal}
                              onChange={(e) => {
                                const nextConfig = {
                                  ...(current.viewerContextMenu || {}),
                                  [item.key]: e.target.checked,
                                };
                                updateSetting('viewerContextMenu', nextConfig as any);
                              }}
                              className="accent-sky-500 h-3.5 w-3.5 rounded"
                            />
                            <span className="text-xs truncate">{item.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Booru Tag Categories */}
            {activeTab === 'booru' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-semibold text-white">Custom Booru Tag Categories</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Define custom tag namespaces, color assignments, and taxonomy rules.
                  </p>
                </div>

                <div className="space-y-3">
                  {current.customTagCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="font-medium text-white">{cat.name}</span>
                        <span className="font-mono text-[11px] text-zinc-500">({cat.id})</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className="rounded px-2 py-0.5 text-[10px] font-semibold uppercase"
                          style={{ backgroundColor: `${cat.color}20`, color: cat.color }}
                        >
                          Example Tag
                        </span>
                        {!['general', 'artist', 'copyright', 'character', 'meta'].includes(cat.id) && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomTagCategory(cat.id)}
                            className="rounded p-1 text-zinc-400 hover:text-rose-400"
                            title="Delete category"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Add new custom category */}
                  <div className="rounded-xl border border-dashed border-zinc-800 p-4 mt-4">
                    <p className="text-xs font-medium text-zinc-300 mb-2">Create Custom Tag Category</p>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="Category Name (e.g. Lore, Weapon, Vehicle)..."
                        className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none"
                      />
                      <input
                        type="color"
                        value={newCatColor}
                        onChange={(e) => setNewCatColor(e.target.value)}
                        className="h-8 w-10 cursor-pointer rounded border border-zinc-700 bg-transparent p-0.5"
                        title="Choose Color"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomTagCategory}
                        className="flex items-center gap-1 rounded-xl bg-zinc-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-700"
                      >
                        <Plus className="h-4 w-4" />
                        Add Category
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Local Storage & Data */}
            {activeTab === 'data' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-semibold text-white">Local Storage & Memory Stats</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Your entire library, booru tags, folders, and preferences run 100% offline in your browser.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                    <span className="text-zinc-400">Total Images in Library</span>
                    <p className="text-xl font-bold text-white mt-1">{imageCount} items</p>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                    <span className="text-zinc-400">Disk Cache / Storage</span>
                    <p className="text-xl font-bold text-sky-400 mt-1">{formatBytes(totalStorageBytes)}</p>
                  </div>
                </div>

                {/* Search Query History (Vault-Specific) */}
                <div className="pt-4 border-t border-zinc-800/80 space-y-3">
                  <div>
                    <h4 className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-sky-400" />
                      <span>Search & Query History (Per-Vault)</span>
                    </h4>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Query history and bookmarked searches are saved independently per vault.
                    </p>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 text-xs">
                    <div>
                      <p className="font-semibold text-white">Record Search Query History</p>
                      <p className="text-zinc-400 text-[11px] mt-0.5">
                        Automatically log searches and queries into the active vault's history dropdown.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={current.recordSearchHistory !== false}
                      onChange={(e) => updateSetting('recordSearchHistory', e.target.checked)}
                      className="h-4 w-4 accent-sky-500 rounded cursor-pointer"
                    />
                  </div>

                  {historyNotice && (
                    <div className="text-xs text-emerald-400 px-3 py-1.5 rounded-lg bg-emerald-950/40 border border-emerald-800/50 flex items-center gap-2">
                      <Check className="w-3.5 h-3.5" />
                      <span>{historyNotice}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        clearVaultSearchHistory(activeVaultId);
                        setHistoryNotice(`Cleared search history for ${activeVaultName || 'active vault'}`);
                        setTimeout(() => setHistoryNotice(null), 3000);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-zinc-700 hover:border-zinc-500 bg-zinc-800/80 hover:bg-zinc-700 text-xs text-zinc-300 hover:text-white transition-colors flex items-center gap-1.5"
                    >
                      <Clock className="w-3.5 h-3.5 text-amber-400" />
                      <span>Clear {activeVaultName || 'Active Vault'} History</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Clear all search query histories and bookmarks across ALL vaults?')) {
                          clearAllSearchHistory();
                          setHistoryNotice('Cleared search histories and bookmarks across all vaults');
                          setTimeout(() => setHistoryNotice(null), 3000);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-rose-900/50 hover:border-rose-700 bg-rose-950/20 hover:bg-rose-900/30 text-xs text-rose-300 hover:text-rose-200 transition-colors flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                      <span>Clear All Vaults Search History</span>
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t border-zinc-800/80 space-y-3">
                  <div className="flex items-center justify-between rounded-xl border border-rose-900/30 bg-rose-950/20 p-4 text-xs">
                    <div>
                      <p className="font-semibold text-rose-300">Clear Library Data</p>
                      <p className="text-rose-400/80 text-[11px] mt-0.5">
                        Removes all stored local images and tag records from the browser database.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onClearAllData}
                      className="rounded-xl bg-rose-600/80 px-4 py-2 font-medium text-white hover:bg-rose-500 transition-colors"
                    >
                      Clear Data
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
