import React from 'react';
import { TagCategoryType, CustomTagCategory } from '../types';
import { X } from 'lucide-react';

interface TagPillProps {
  name: string;
  category: TagCategoryType;
  customCategories?: CustomTagCategory[];
  onRemove?: () => void;
  onClick?: () => void;
  size?: 'xs' | 'sm' | 'md';
  count?: number;
}

export const TagPill: React.FC<TagPillProps> = ({
  name,
  category,
  customCategories = [],
  onRemove,
  onClick,
  size = 'sm',
  count,
}) => {
  // Built-in booru colors
  let color = '#38bdf8';
  let bgColor = 'rgba(56, 189, 248, 0.12)';
  let borderColor = '#0284c7';

  switch (category) {
    case 'artist':
      color = '#f43f5e';
      bgColor = 'rgba(244, 63, 94, 0.12)';
      borderColor = '#e11d48';
      break;
    case 'copyright':
      color = '#c084fc';
      bgColor = 'rgba(192, 132, 252, 0.12)';
      borderColor = '#9333ea';
      break;
    case 'character':
      color = '#4ade80';
      bgColor = 'rgba(74, 222, 128, 0.12)';
      borderColor = '#16a34a';
      break;
    case 'meta':
      color = '#fbbf24';
      bgColor = 'rgba(251, 191, 36, 0.12)';
      borderColor = '#d97706';
      break;
    default: {
      const found = customCategories.find((c) => c.id === category || c.name.toLowerCase() === category.toLowerCase());
      if (found) {
        color = found.color;
        bgColor = found.bgColor;
        borderColor = found.borderColor;
      }
      break;
    }
  }

  const sizeClasses = {
    xs: 'text-[10px] px-1.5 py-0.5 gap-1',
    sm: 'text-xs px-2 py-0.5 gap-1.5',
    md: 'text-xs px-2.5 py-1 gap-1.5',
  }[size];

  return (
    <span
      style={{ color, backgroundColor: bgColor, borderColor }}
      onClick={onClick}
      className={`inline-flex items-center rounded-md border font-medium transition-all select-none whitespace-nowrap ${sizeClasses} ${
        onClick ? 'cursor-pointer hover:brightness-125' : ''
      }`}
    >
      <span>{name.replace(/_/g, ' ')}</span>
      {count !== undefined && (
        <span className="opacity-70 text-[10px] font-mono">({count})</span>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="hover:opacity-100 opacity-60 transition-opacity ml-0.5 focus:outline-none"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  );
};
