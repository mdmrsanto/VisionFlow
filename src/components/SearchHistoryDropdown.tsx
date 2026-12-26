import React, { useEffect, useState, useRef } from 'react';
import {
  Clock,
  Star,
  Trash2,
  X,
  Search,
  Sparkles,
  EyeOff,
  SlidersHorizontal,
  Bookmark,
  BookmarkCheck,
  ChevronRight,
} from 'lucide-react';
import {
  getVaultSearchHistory,
  removeVaultSearchHistory,
  clearVaultSearchHistory,
  getVaultQueryBookmarks,
  toggleVaultQueryBookmark,
} from '../utils/vaultHistory';

interface SearchHistoryDropdownProps {
  vaultId?: string | null;
  vaultName?: string;
  currentQuery: string;
  isOpen: boolean;
  onClose: () => void;
  onSelectQuery: (query: string) => void;
  onAppendToken: (token: string) => void;
  recordHistory: boolean;
}

export const SearchHistoryDropdown: React.FC<SearchHistoryDropdownProps> = ({
  vaultId,
  vaultName,
  currentQuery,
  isOpen,
  onClose,
  onSelectQuery,
  onAppendToken,
  recordHistory,
}) => {
  const [history, setHistory] = useState<string[]>([]);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load vault-specific history and bookmarks whenever vault changes or isOpen becomes true
  useEffect(() => {
    if (isOpen) {
      setHistory(getVaultSearchHistory(vaultId));
      setBookmarks(getVaultQueryBookmarks(vaultId));
    }
  }, [isOpen, vaultId]);

  // Click outside listener
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleRemoveHistory = (e: React.MouseEvent, q: string) => {
    e.stopPropagation();
    const updated = removeVaultSearchHistory(vaultId, q);
    setHistory(updated);
  };

  const handleClearHistory = (e: React.MouseEvent) => {
    e.stopPropagation();
    clearVaultSearchHistory(vaultId);
    setHistory([]);
  };

  const handleToggleBookmark = (e: React.MouseEvent, q: string) => {
    e.stopPropagation();
    const result = toggleVaultQueryBookmark(vaultId, q);
    setBookmarks(result.bookmarks);
  };

  const isCurrentBookmarked = currentQuery.trim()
    ? bookmarks.some(b => b.toLowerCase() === currentQuery.trim().toLowerCase())
    : false;

  const quickShortcuts = [
    { label: '-viewed', desc: 'Exclude viewed', token: '-viewed', icon: EyeOff },
    { label: '-fav', desc: 'Exclude favorites', token: '-fav', icon: Star },
    { label: 'rating:>=4', desc: '4+ stars', token: 'rating:>=4', icon: Sparkles },
    { label: 'format:png', desc: 'PNG images', token: 'format:png', icon: SlidersHorizontal },
    { label: 'mediaType:animated', desc: 'Animations', token: 'mediaType:animated', icon: SlidersHorizontal },
    { label: 'mediaType:photo', desc: 'Static photos', token: 'mediaType:photo', icon: SlidersHorizontal },
  ];

  return (
    <div
      ref={dropdownRef}
      className="absolute top-full left-0 right-0 mt-2 z-50 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-slate-700/60 shadow-2xl overflow-hidden text-sm text-slate-200 animate-in fade-in slide-in-from-top-2 duration-150"
      style={{ maxHeight: '75vh', display: 'flex', flexDirection: 'column' }}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-800/50 border-b border-slate-700/40 text-xs text-slate-400">
        <div className="flex items-center gap-1.5 font-medium">
          <Search className="w-3.5 h-3.5 text-sky-400" />
          <span>Vault Scope:</span>
          <span className="text-sky-300 font-semibold truncate max-w-[150px]">
            {vaultName || 'Active Vault'}
          </span>
        </div>
        {currentQuery.trim() && (
          <button
            onClick={(e) => handleToggleBookmark(e, currentQuery.trim())}
            className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-all ${
              isCurrentBookmarked
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'hover:bg-slate-700 text-slate-300 border border-slate-600/40'
            }`}
            title={isCurrentBookmarked ? 'Remove bookmark' : 'Bookmark this query'}
          >
            {isCurrentBookmarked ? (
              <>
                <BookmarkCheck className="w-3 h-3 text-amber-400" />
                <span>Bookmarked</span>
              </>
            ) : (
              <>
                <Bookmark className="w-3 h-3 text-slate-400" />
                <span>Bookmark Query</span>
              </>
            )}
          </button>
        )}
      </div>

      <div className="overflow-y-auto overflow-x-hidden p-2 space-y-3 custom-scrollbar">
        {/* Quick Exclude & Filter Syntax Chips */}
        <div>
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2 mb-1.5 flex items-center justify-between">
            <span>Filter Syntax Shortcuts</span>
            <span className="text-[10px] text-slate-500 font-normal">Click to insert</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 px-1">
            {quickShortcuts.map(item => {
              const Icon = item.icon;
              return (
                <button
                  key={item.token}
                  onClick={() => onAppendToken(item.token)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/40 hover:bg-sky-500/10 hover:border-sky-500/30 border border-slate-700/40 text-left transition-all group"
                >
                  <Icon className="w-3.5 h-3.5 text-sky-400/80 group-hover:text-sky-300 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-mono font-medium text-slate-200 group-hover:text-sky-200 truncate">
                      {item.label}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate leading-tight">
                      {item.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bookmarked Queries */}
        {bookmarks.length > 0 && (
          <div>
            <div className="text-[11px] font-semibold text-amber-400/90 uppercase tracking-wider px-2 mb-1 flex items-center gap-1.5">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              <span>Bookmarked Queries</span>
            </div>
            <div className="space-y-0.5">
              {bookmarks.map(query => (
                <div
                  key={query}
                  onClick={() => onSelectQuery(query)}
                  className="group flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-amber-500/10 hover:border-amber-500/20 border border-transparent cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <BookmarkCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="text-xs font-mono text-slate-200 group-hover:text-amber-200 truncate">
                      {query}
                    </span>
                  </div>
                  <button
                    onClick={(e) => handleToggleBookmark(e, query)}
                    className="opacity-0 group-hover:opacity-100 p-1 hover:bg-slate-700/60 rounded text-slate-400 hover:text-amber-300 transition-opacity"
                    title="Remove bookmark"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Search History */}
        <div>
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2 mb-1 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>Recent Searches</span>
              {!recordHistory && (
                <span className="text-[10px] text-amber-400/80 font-normal lowercase">(paused)</span>
              )}
            </div>
            {history.length > 0 && (
              <button
                onClick={handleClearHistory}
                className="text-[10px] text-slate-500 hover:text-rose-400 transition-colors flex items-center gap-1"
                title="Clear history for this vault"
              >
                <Trash2 className="w-2.5 h-2.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="text-xs text-slate-500 italic px-2.5 py-2">
              {recordHistory
                ? 'No recent searches in this vault yet.'
                : 'Search history recording is disabled in Settings.'}
            </div>
          ) : (
            <div className="space-y-0.5">
              {history.map(query => {
                const bookmarked = bookmarks.some(b => b.toLowerCase() === query.toLowerCase());
                return (
                  <div
                    key={query}
                    onClick={() => onSelectQuery(query)}
                    className="group flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-800/60 border border-transparent hover:border-slate-700/50 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <Clock className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-400 shrink-0" />
                      <span className="text-xs font-mono text-slate-300 group-hover:text-white truncate">
                        {query}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={(e) => handleToggleBookmark(e, query)}
                        className={`p-1 rounded transition-colors ${
                          bookmarked
                            ? 'text-amber-400'
                            : 'text-slate-400 hover:text-amber-300 hover:bg-slate-700/60'
                        }`}
                        title={bookmarked ? 'Remove bookmark' : 'Bookmark query'}
                      >
                        <Star className={`w-3.5 h-3.5 ${bookmarked ? 'fill-amber-400' : ''}`} />
                      </button>
                      <button
                        onClick={(e) => handleRemoveHistory(e, query)}
                        className="p-1 hover:bg-slate-700/60 rounded text-slate-400 hover:text-rose-400 transition-colors"
                        title="Remove from history"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
