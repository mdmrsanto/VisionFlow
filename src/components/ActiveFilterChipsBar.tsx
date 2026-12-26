import React from 'react';
import { X, Filter, Folder, Tag, Star, Clock, FileCode, Layers, RotateCcw, Search, Heart, Eye } from 'lucide-react';
import { extractActiveFilterChips, ActiveFilterChip } from '../utils/searchFilter';

interface ActiveFilterChipsBarProps {
  query: string;
  stackedQueries: string[];
  activeFolder: string | null;
  activeCategory: string | null;
  activeFormat: string | null;
  showFavoritesOnly: boolean;
  showHistoryOnly: boolean;
  selectedTagNames: string[];
  totalMatches: number;
  onRemoveQueryToken: (rawToken: string) => void;
  onRemoveStackedQuery: (query: string) => void;
  onRemoveFolder: () => void;
  onRemoveCategory: () => void;
  onRemoveFormat: () => void;
  onRemoveFavoritesOnly: () => void;
  onRemoveHistoryOnly: () => void;
  onRemoveTag: (tagName: string) => void;
  onClearAllFilters: () => void;
}

export const ActiveFilterChipsBar: React.FC<ActiveFilterChipsBarProps> = ({
  query,
  stackedQueries,
  activeFolder,
  activeCategory,
  activeFormat,
  showFavoritesOnly,
  showHistoryOnly,
  selectedTagNames,
  totalMatches,
  onRemoveQueryToken,
  onRemoveStackedQuery,
  onRemoveFolder,
  onRemoveCategory,
  onRemoveFormat,
  onRemoveFavoritesOnly,
  onRemoveHistoryOnly,
  onRemoveTag,
  onClearAllFilters,
}) => {
  const chips = extractActiveFilterChips(
    query,
    stackedQueries,
    activeFolder,
    activeCategory,
    activeFormat,
    showFavoritesOnly,
    showHistoryOnly,
    selectedTagNames
  );

  if (chips.length === 0) return null;

  const handleRemoveChip = (chip: ActiveFilterChip) => {
    switch (chip.type) {
      case 'stackedQuery':
        onRemoveStackedQuery(chip.rawQuery || chip.label);
        break;
      case 'folder':
        onRemoveFolder();
        break;
      case 'category':
        onRemoveCategory();
        break;
      case 'format':
        onRemoveFormat();
        break;
      case 'favorite':
        onRemoveFavoritesOnly();
        break;
      case 'history':
        onRemoveHistoryOnly();
        break;
      case 'tag': {
        const tagName = chip.label.replace(/^Tag:\s*/, '');
        onRemoveTag(tagName);
        break;
      }
      case 'queryToken': {
        const raw = chip.tooltip?.replace(/^Query term:\s*/, '') || chip.label.replace(/^Query:\s*/, '');
        onRemoveQueryToken(raw);
        break;
      }
    }
  };

  const getChipStyle = (label: string, type: ActiveFilterChip['type']) => {
    if (label.startsWith('Exclude: ') || label.startsWith('-')) {
        return 'bg-rose-950/20 border-rose-500/30 text-rose-300';
    }
    
    switch (type) {
      case 'stackedQuery':
        return 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300';
      case 'folder':
        return 'bg-sky-500/15 border-sky-500/30 text-sky-300';
      case 'category':
        return 'bg-violet-500/15 border-violet-500/30 text-violet-300';
      case 'format':
        return 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300';
      case 'favorite':
        return 'bg-rose-500/15 border-rose-500/30 text-rose-300';
      case 'history':
        return 'bg-amber-500/15 border-amber-500/30 text-amber-300';
      case 'tag':
        return 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300';
      case 'queryToken':
      default:
        return 'bg-slate-800/80 border-slate-700/60 text-slate-200';
    }
  };

  const getChipIcon = (label: string, type: ActiveFilterChip['type']) => {
    if (label.includes('Favorites')) return <Heart className="w-3 h-3 text-rose-400 fill-current" />;
    if (label.includes('Recently Viewed')) return <Eye className="w-3 h-3 text-amber-400" />;
    
    switch (type) {
      case 'stackedQuery':
        return <Search className="w-3 h-3 text-cyan-400" />;
      case 'folder':
        return <Folder className="w-3 h-3 text-sky-400" />;
      case 'category':
        return <Layers className="w-3 h-3 text-violet-400" />;
      case 'format':
        return <FileCode className="w-3 h-3 text-emerald-400" />;
      case 'tag':
        return <Tag className="w-3 h-3 text-emerald-400" />;
      case 'queryToken':
      default:
        return <Filter className="w-3 h-3 text-slate-400" />;
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-950/60 px-4 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
        <span className="text-zinc-500 text-[11px] font-medium uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1">
          <Filter className="w-3 h-3 text-zinc-400" />
          <span>Filters ({chips.length}):</span>
        </span>

        {chips.map((chip) => (
          <span
            key={chip.id}
            title={chip.tooltip || chip.label}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-medium transition-all ${getChipStyle(
              chip.label,
              chip.type
            )}`}
          >
            {getChipIcon(chip.label, chip.type)}
            <span className="truncate max-w-[200px]">{chip.label}</span>
            <button
              type="button"
              onClick={() => handleRemoveChip(chip)}
              className="p-0.5 rounded hover:bg-black/20 hover:text-white transition-colors ml-0.5"
              title="Remove filter"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span className="text-[11px] text-zinc-400 font-mono">
          <span className="text-white font-semibold">{totalMatches}</span> matches
        </span>

        <button
          type="button"
          onClick={onClearAllFilters}
          className="flex items-center gap-1 text-[11px] font-semibold text-rose-400 hover:text-rose-300 hover:underline transition-colors px-1 py-0.5"
          title="Clear all active filters and search query"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Clear All</span>
        </button>
      </div>
    </div>
  );
};
