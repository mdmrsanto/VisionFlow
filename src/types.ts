export type TagCategoryType = 'general' | 'artist' | 'copyright' | 'character' | 'meta' | string;

export interface ImageTag {
  name: string;
  category: TagCategoryType;
}

export interface CustomTagCategory {
  id: string;
  name: string;
  color: string;
  bgColor: string;
  borderColor: string;
  predefinedTags?: string[];
}

export type ImageFormat = 'jpg' | 'png' | 'gif' | 'webp' | 'svg' | 'bmp' | 'avif' | 'ico' | 'apng' | 'mp4' | 'webm' | 'other';

export type AnimationType = 'gif' | 'webp' | 'apng' | 'avif' | 'svg' | 'video';

export interface Vault {
  id: string;
  name: string;
  folderPaths: string[]; // one or more absolute folder paths; scan is recursive under each
  lastSynced: number;
  itemCount: number;
  subfolders: string[]; // recursive subfolder paths relative to first matching root
  createdAt: number;
  isDefault?: boolean;
  description?: string;
  pin?: string | null; // null = unlocked; hash = locked
  pinSalt?: string | null;
  pinHint?: string | null;
}

export type DuplicateAlgorithm = 'composite' | 'phash' | 'dhash' | 'ahash' | 'exact';

export interface ImageItem {
  id: string;
  name: string;
  src: string;
  thumbnailSrc?: string;
  size: number; // bytes
  width: number;
  height: number;
  format: ImageFormat;
  folder: string; // relative subfolder path or folder name
  dateAdded: number;
  category: string; // e.g. "Anime", "Photography", "Wallpapers", "Renders", "Memes", "Digital Art", "Animations"
  tags: ImageTag[];
  rating: number; // 0 - 5
  isFavorite: boolean;
  hash?: string; // perceptual dHash
  pHash?: string; // perceptual DCT pHash
  aHash?: string; // average luminance aHash
  exactHash?: string; // exact 64-bit cryptographic/pixel hash
  vaultId?: string; // associated Vault id
  vaultRootPath?: string; // root path of the parent vault
  relativePath?: string; // full relative path including subfolders, e.g. "wallpapers/anime/render_01.png"
  sourceUrl?: string;
  sourceSite?: string;
  notes?: string;
  rotation?: number; // degrees (0, 90, 180, 270)
  flipH?: boolean;
  flipV?: boolean;
  isAnimated?: boolean;
  animationType?: AnimationType;
  duration?: number; // seconds (if known or detected)
  frameCount?: number;
  fps?: number;
  viewCount?: number;
  lastViewedAt?: number;
}

export type FitMode = 'contain' | 'cover' | 'fitWidth' | 'fitHeight' | 'original' | 'webtoon';

export type AppTheme = 'dark' | 'oled' | 'slate' | 'studio' | 'light';

export type MouseWheelAction = 'zoom' | 'navigate' | 'pan';
export type ClickAction = 'toggleZoom' | 'fullscreen' | 'reset' | 'resetZoom' | 'openInfo' | 'next' | 'closeViewer' | 'toggleFit';

export interface NavbarButtonsConfig {
  showVaults?: boolean;
  showOpenFolder?: boolean;
  showAddImages?: boolean;
  showGalleryDl?: boolean;
  showDuplicates?: boolean;
  showSort?: boolean;
  showLayoutPicker?: boolean;
}

export interface ViewerButtonsConfig {
  showZoom?: boolean;
  showFitMode?: boolean;
  showPinHeader?: boolean;
  showSlideshow?: boolean;
  showFavorite?: boolean;
  showTags?: boolean;
  showTransform?: boolean;
  showDownload?: boolean;
  showFilmstrip?: boolean;
  showInfo?: boolean;
  showAnimToggle?: boolean;
  showFullscreen?: boolean;
}

export interface ViewerContextMenuConfig {
  showFitModes?: boolean;
  showNavigation?: boolean;
  showTransformations?: boolean;
  showClipboard?: boolean;
  showDetails?: boolean;
  showQuickConfig?: boolean;
}

export interface ViewerResumeSession {
  vaultId: string | null;
  imageId: string;
  imageName?: string;
  timestamp: number;
  searchQuery?: string;
  stackedQueries?: string[];
  activeCategory?: string | null;
  activeFolder?: string | null;
  selectedTagNames?: string[];
  activeFormat?: string | null;
  showFavoritesOnly?: boolean;
  showHistoryOnly?: boolean;
}

export interface ViewerSettings {
  mouseWheelAction: MouseWheelAction;
  doubleClickAction: ClickAction;
  middleClickAction: ClickAction;
  zoomStep: number;
  maxPreloadImages: number; // 1 to 10
  maxMemoryCacheMb?: number; // 100 to 500 MB RAM budget (default 250)
  fitMode: FitMode;
  viewerNavZoneWidthPercent?: number; // 10 to 40% (default 20)
  viewerHeaderPinned?: boolean; // header always visible if true
  viewerBackgroundOpacity?: number; // 20 to 100% (default 95)
  webtoonMaxWidth?: 'compact' | 'medium' | 'full'; // max width for webtoon view column
  theme: AppTheme;
  uiDensity: 'compact' | 'comfortable';
  thumbnailSize: 'sm' | 'md' | 'lg' | 'xl';
  galleryLayout: 'grid' | 'masonry' | 'list' | 'compact';
  galleryMode: 'infinite' | 'paginated';
  itemsPerPage: number;
  sortField?: SortField;
  sortOrder?: SortOrder;
  folderViewMode?: 'tree' | 'list';
  filmstripPosition: 'bottom' | 'top' | 'left' | 'right';
  filmstripVisible: boolean;
  filmstripSize: number;
  navbarButtons?: NavbarButtonsConfig;
  viewerButtons?: ViewerButtonsConfig;
  viewerContextMenu?: ViewerContextMenuConfig;
  autoHideControlsDelay: number; // seconds, 0 = never
  showExifInViewer: boolean;
  showAnimControls?: boolean;
  smoothTransitions: boolean;
  loopNavigation: boolean;
  priorityLocalFirst: boolean;
  confirmBeforeDelete: boolean;
  autoplayAnimations: boolean;
  loopAnimations: boolean;
  animateThumbnails: 'always' | 'hover' | 'never';
  recordSearchHistory?: boolean;
  customTagCategories: CustomTagCategory[];
  customCategories: string[];
  keybindings: Record<string, string>;
}

export type SortField = 'dateAdded' | 'name' | 'size' | 'resolution' | 'rating' | 'tagCount' | 'viewCount' | 'lastViewedAt';
export type SortOrder = 'asc' | 'desc';

export interface SortOption {
  field: SortField;
  order: SortOrder;
  label: string;
}

export interface DuplicateGroup {
  hash: string;
  similarity: number;
  items: ImageItem[];
  algorithmUsed?: DuplicateAlgorithm;
  metrics?: {
    hammingDist: number;
    pHashDist?: number;
    dHashDist?: number;
    aHashDist?: number;
    isExactMatch?: boolean;
  };
}

export type ContextMenuTargetType = 'image' | 'selection' | 'folder' | 'vault' | 'canvas';

export interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  targetType: ContextMenuTargetType;
  targetItem?: ImageItem;
  selectedIds: string[];
  targetFolder?: string;
  targetVault?: Vault;
}

export type ActiveView = 'gallery' | 'duplicates' | 'gallery-dl' | 'settings';
