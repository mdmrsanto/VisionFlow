import React, { useEffect, useRef } from 'react';
import {
  Tag,
  Folder,
  FileCode,
  Sparkles,
  Layers,
  HardDrive,
  EyeOff,
  Star,
  ChevronRight,
} from 'lucide-react';
import { SearchSuggestion } from '../utils/searchFilter';

interface SearchAutocompleteDropdownProps {
  suggestions: SearchSuggestion[];
  selectedIndex: number;
  isOpen: boolean;
  onSelect: (item: SearchSuggestion) => void;
  onClose: () => void;
}

export const SearchAutocompleteDropdown: React.FC<SearchAutocompleteDropdownProps> = ({
  suggestions,
  selectedIndex,
  isOpen,
  onSelect,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Scroll active item into view
  useEffect(() => {
    if (!containerRef.current) return;
    const activeEl = containerRef.current.querySelector('[data-selected="true"]');
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  // Click outside to dismiss
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  if (!isOpen || suggestions.length === 0) return null;

  const renderIcon = (item: SearchSuggestion) => {
    switch (item.type) {
      case 'tag':
        return <Tag className="w-3.5 h-3.5 shrink-0" style={{ color: item.color || '#38bdf8' }} />;
      case 'folder':
        return <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
      case 'category':
        return <Layers className="w-3.5 h-3.5 text-violet-400 shrink-0" />;
      case 'format':
        return <FileCode className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
      case 'path':
        return <HardDrive className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
      case 'operator':
        return <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />;
      case 'shortcut':
        if (item.value.includes('fav')) return <Star className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
        return <EyeOff className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
      default:
        return <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    }
  };

  return (
    <div
      ref={containerRef}
      className="absolute top-full left-0 right-0 mt-2 z-50 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-slate-700/60 shadow-2xl overflow-hidden text-sm text-slate-200 animate-in fade-in slide-in-from-top-1 duration-150"
      style={{ maxHeight: '60vh', display: 'flex', flexDirection: 'column' }}
    >
      {/* Suggestions Header */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-800/50 border-b border-slate-700/40 text-[11px] text-slate-400">
        <span className="font-semibold uppercase tracking-wider text-[10px] text-slate-400">
          Live Suggestions ({suggestions.length})
        </span>
        <span className="text-[10px] text-slate-500 font-mono">
          Press <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-300">Tab</kbd> or <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-300">↵</kbd> to insert
        </span>
      </div>

      {/* Suggestions List */}
      <div className="overflow-y-auto p-1.5 space-y-0.5 custom-scrollbar">
        {suggestions.map((item, idx) => {
          const isSelected = idx === selectedIndex;

          return (
            <div
              key={item.id}
              data-selected={isSelected ? 'true' : 'false'}
              onClick={() => onSelect(item)}
              onMouseEnter={() => {}}
              className={`group flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer transition-all ${
                isSelected
                  ? 'bg-sky-500/20 border border-sky-500/40 text-white shadow-sm'
                  : 'hover:bg-slate-800/70 border border-transparent text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {renderIcon(item)}
                <span className="font-mono text-xs font-medium text-slate-200 group-hover:text-white truncate">
                  {item.label}
                </span>

                {item.category && (
                  <span
                    className="text-[10px] px-1.5 py-0.2 rounded-md uppercase font-semibold tracking-wider shrink-0"
                    style={{
                      color: item.color || '#38bdf8',
                      backgroundColor: `${item.color || '#38bdf8'}15`,
                      border: `1px solid ${item.color || '#38bdf8'}30`,
                    }}
                  >
                    {item.category}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-2">
                {item.description && (
                  <span className="text-[11px] text-slate-400 truncate hidden sm:inline max-w-[150px]">
                    {item.description}
                  </span>
                )}

                {item.count !== undefined && (
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-400 border border-slate-700/50">
                    {item.count}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
