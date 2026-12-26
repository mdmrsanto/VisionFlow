import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ArrowRight,
  ArrowUpToLine,
} from 'lucide-react';

export interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
  onScrollToTop?: () => void;
  position?: 'top' | 'bottom';
  className?: string;
}

/**
 * Calculates the visible page numbers and ellipsis indicators.
 * Produces an array with 1, ..., currentPage - 2 to currentPage + 2, ..., totalPages.
 */
function getVisiblePaginationItems(
  currentPage: number,
  totalPages: number,
  siblingCount = 2
): (number | 'ellipsis-start' | 'ellipsis-end')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const leftSiblingIndex = Math.max(currentPage - siblingCount, 1);
  const rightSiblingIndex = Math.min(currentPage + siblingCount, totalPages);

  const shouldShowLeftDots = leftSiblingIndex > 2;
  const shouldShowRightDots = rightSiblingIndex < totalPages - 1;

  if (!shouldShowLeftDots && shouldShowRightDots) {
    const leftItemCount = 3 + 2 * siblingCount;
    const leftRange = Array.from({ length: leftItemCount }, (_, i) => i + 1);
    return [...leftRange, 'ellipsis-end', totalPages];
  }

  if (shouldShowLeftDots && !shouldShowRightDots) {
    const rightItemCount = 3 + 2 * siblingCount;
    const rightRange = Array.from(
      { length: rightItemCount },
      (_, i) => totalPages - rightItemCount + 1 + i
    );
    return [1, 'ellipsis-start', ...rightRange];
  }

  const middleRange: number[] = [];
  for (let i = leftSiblingIndex; i <= rightSiblingIndex; i++) {
    middleRange.push(i);
  }
  return [1, 'ellipsis-start', ...middleRange, 'ellipsis-end', totalPages];
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  currentPage,
  totalPages,
  totalItems,
  itemsPerPage,
  onPageChange,
  onScrollToTop,
  position = 'bottom',
  className = '',
}) => {
  const [jumpValue, setJumpValue] = useState<string>('');
  const jumpInputRef = useRef<HTMLInputElement>(null);

  // Keep jump input value synced or empty
  useEffect(() => {
    setJumpValue('');
  }, [currentPage]);

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(jumpValue.trim(), 10);
    if (!isNaN(parsed)) {
      const clamped = Math.max(1, Math.min(totalPages, parsed));
      onPageChange(clamped);
      setJumpValue('');
    }
  };

  const handleEllipsisClick = () => {
    if (jumpInputRef.current) {
      jumpInputRef.current.focus();
      jumpInputRef.current.select();
    }
  };

  if (totalPages <= 1) return null;

  const startItem = (currentPage - 1) * itemsPerPage + 1;
  const endItem = Math.min(currentPage * itemsPerPage, totalItems);
  const items = getVisiblePaginationItems(currentPage, totalPages, 2);

  const isTop = position === 'top';

  return (
    <nav
      aria-label={`Gallery pagination (${position})`}
      className={`flex flex-wrap items-center justify-between gap-3 px-4 ${
        isTop
          ? 'border-b border-zinc-800/80 bg-zinc-950/70 py-2.5 backdrop-blur-sm'
          : 'mt-auto border-t border-zinc-800/80 bg-zinc-950/80 py-4 backdrop-blur-sm'
      } ${className}`}
    >
      {/* Left: Summary context & Top button */}
      <div className="flex items-center gap-2 text-xs text-zinc-400">
        {onScrollToTop && (
          <button
            type="button"
            onClick={onScrollToTop}
            className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-300 hover:border-sky-500/50 hover:bg-zinc-800 hover:text-white transition-all shadow-xs"
            title="Scroll to top of page (Home)"
          >
            <ArrowUpToLine className="h-3 w-3 text-sky-400" />
            <span className="hidden sm:inline">Top</span>
          </button>
        )}
        <span className="font-medium text-zinc-200">
          Page {currentPage} of {totalPages}
        </span>
        <span className="text-zinc-600 hidden sm:inline">•</span>
        <span className="font-mono text-[11px] text-zinc-500 hidden sm:inline">
          {startItem.toLocaleString()}–{endItem.toLocaleString()} of {totalItems.toLocaleString()} items
        </span>
      </div>

      {/* Center & Right: Navigation Controls + Direct Jump */}
      <div className="flex flex-wrap items-center gap-1.5 ml-auto">
        {/* First Page */}
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={currentPage === 1}
          className="flex h-8 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
          title="First Page (1)"
        >
          <ChevronsLeft className="h-3.5 w-3.5" />
          <span className="hidden md:inline">First</span>
        </button>

        {/* Previous Page */}
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="flex h-8 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
          title="Previous Page"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Prev</span>
        </button>

        {/* Numbered Page Buttons & Interactive Ellipses */}
        <div className="flex items-center gap-1">
          {items.map((item, idx) => {
            if (item === 'ellipsis-start' || item === 'ellipsis-end') {
              return (
                <button
                  key={`${item}-${idx}`}
                  type="button"
                  onClick={handleEllipsisClick}
                  className="group relative flex h-8 min-w-[28px] items-center justify-center rounded-lg px-1.5 text-xs font-semibold text-zinc-500 hover:bg-zinc-800/70 hover:text-sky-400 transition-all cursor-pointer"
                  title="Click to jump to a hidden page"
                >
                  <span className="group-hover:hidden">...</span>
                  <span className="hidden group-hover:inline text-[10px] font-mono text-sky-400 font-bold">
                    Go
                  </span>
                </button>
              );
            }

            const pageNum = item as number;
            const isCurrent = currentPage === pageNum;

            return (
              <button
                key={pageNum}
                type="button"
                onClick={() => onPageChange(pageNum)}
                aria-current={isCurrent ? 'page' : undefined}
                className={`flex h-8 min-w-[32px] px-2 items-center justify-center rounded-lg text-xs font-semibold transition-all ${
                  isCurrent
                    ? 'bg-sky-500 text-white shadow-md shadow-sky-500/25 ring-1 ring-sky-400/40'
                    : 'border border-zinc-800 bg-zinc-900/80 text-zinc-400 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                {pageNum}
              </button>
            );
          })}
        </div>

        {/* Next Page */}
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          className="flex h-8 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
          title="Next Page"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>

        {/* Last Page */}
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage === totalPages}
          className="flex h-8 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
          title={`Last Page (${totalPages})`}
        >
          <span className="hidden md:inline">Last</span>
          <ChevronsRight className="h-3.5 w-3.5" />
        </button>

        {/* Direct Page Jump Form */}
        <form
          onSubmit={handleJumpSubmit}
          className="flex items-center gap-1 ml-1 sm:ml-2 pl-1 sm:pl-2 border-l border-zinc-800/80"
        >
          <span className="text-[11px] text-zinc-400 select-none hidden lg:inline">Go to:</span>
          <input
            ref={jumpInputRef}
            type="number"
            min={1}
            max={totalPages}
            value={jumpValue}
            onChange={(e) => setJumpValue(e.target.value)}
            placeholder={String(currentPage)}
            className="w-12 h-8 rounded-lg border border-zinc-800 bg-zinc-900 px-1 text-center font-mono text-xs font-semibold text-zinc-200 placeholder-zinc-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            title={`Enter page number (1-${totalPages}) and press Enter`}
          />
          <button
            type="submit"
            disabled={!jumpValue.trim()}
            className="flex h-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 px-2 text-xs font-medium text-zinc-300 hover:bg-sky-500 hover:text-white hover:border-sky-500 disabled:opacity-30 disabled:pointer-events-none transition-colors shadow-xs"
            title="Jump to entered page"
          >
            <ArrowRight className="h-3 w-3" />
          </button>
        </form>
      </div>
    </nav>
  );
};
