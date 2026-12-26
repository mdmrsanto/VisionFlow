import React, { useState, useMemo } from 'react';
import { X, Plus, Tag as TagIcon, Sparkles } from 'lucide-react';
import { CustomTagCategory, ImageItem, ImageTag, TagCategoryType } from '../types';
import { TagPill } from './TagPill';

interface TagModalProps {
  image: ImageItem;
  allExistingTags: ImageTag[];
  customCategories: CustomTagCategory[];
  onSave: (imageId: string, tags: ImageTag[]) => void;
  onClose: () => void;
}

export const TagModal: React.FC<TagModalProps> = ({
  image,
  allExistingTags,
  customCategories,
  onSave,
  onClose,
}) => {
  const [tags, setTags] = useState<ImageTag[]>([...image.tags]);
  const [newTagName, setNewTagName] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<TagCategoryType>('general');

  const categoryOptions: { id: TagCategoryType; label: string; color: string }[] = [
    { id: 'general', label: 'General', color: '#38bdf8' },
    { id: 'artist', label: 'Artist', color: '#f43f5e' },
    { id: 'copyright', label: 'Series', color: '#c084fc' },
    { id: 'character', label: 'Character', color: '#4ade80' },
    { id: 'meta', label: 'Meta', color: '#fbbf24' },
    ...customCategories.map((c) => ({ id: c.id, label: c.name, color: c.color }))
  ];

  // Autocomplete suggestions
  const suggestions = useMemo(() => {
    if (!newTagName.trim()) return [];
    const query = newTagName.toLowerCase().replace(/\s+/g, '_');
    return allExistingTags
      .filter((t) => t.name.toLowerCase().includes(query) && !tags.some((cur) => cur.name === t.name))
      .slice(0, 8);
  }, [newTagName, allExistingTags, tags]);

  const handleAddTag = (name: string, category: TagCategoryType) => {
    const formatted = name.trim().toLowerCase().replace(/\s+/g, '_');
    if (!formatted) return;
    if (tags.some((t) => t.name.toLowerCase() === formatted)) return;

    setTags([...tags, { name: formatted, category }]);
    setNewTagName('');
  };

  const handleRemoveTag = (index: number) => {
    setTags(tags.filter((_, i) => i !== index));
  };

  const handleSave = () => {
    onSave(image.id, tags);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
          <div className="flex items-center gap-2">
            <TagIcon className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">Booru Tags Manager</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <img
            src={image.thumbnailSrc || image.src}
            alt={image.name}
            className="h-16 w-16 rounded-lg object-cover border border-zinc-800"
          />
          <div className="overflow-hidden text-xs">
            <p className="font-medium text-zinc-200 truncate">{image.name}</p>
            <p className="text-zinc-500 mt-0.5">{image.width} × {image.height} px • {image.format.toUpperCase()} • Folder: {image.folder}</p>
          </div>
        </div>

        {/* Tag Category Selector */}
        <div className="mt-5">
          <label className="text-xs font-medium text-zinc-400">Tag Type / Category:</label>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {categoryOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedCategory(opt.id)}
                style={{
                  borderColor: selectedCategory === opt.id ? opt.color : 'transparent',
                  backgroundColor: selectedCategory === opt.id ? `${opt.color}20` : '#18181b',
                  color: opt.color
                }}
                className="rounded-lg border px-2.5 py-1 text-xs font-medium transition-all"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Input & Autocomplete */}
        <div className="mt-4 relative">
          <div className="flex gap-2">
            <input
              type="text"
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddTag(newTagName, selectedCategory);
                }
              }}
              placeholder="Type tag (e.g. blue_sky, solo, 1girl) + Enter"
              className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:border-zinc-700 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleAddTag(newTagName, selectedCategory)}
              className="flex items-center gap-1 rounded-xl bg-zinc-800 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700 transition-colors"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>

          {suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 z-10 rounded-xl border border-zinc-800 bg-zinc-900/95 p-1.5 shadow-xl backdrop-blur-md">
              <div className="text-[10px] uppercase font-semibold text-zinc-500 px-2 py-1">Suggestions</div>
              <div className="flex flex-wrap gap-1 p-1 max-h-48 overflow-y-auto modern-scrollbar">
                {suggestions.map((sug) => (
                  <button
                    key={sug.name}
                    type="button"
                    onClick={() => handleAddTag(sug.name, sug.category)}
                    className="flex items-center gap-1 rounded px-2 py-1 text-xs hover:bg-zinc-800 text-zinc-300"
                  >
                    <span>{sug.name}</span>
                    <span className="text-[10px] text-zinc-500 capitalize">({sug.category})</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Active Tags Display */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
            <span>Applied Tags ({tags.length})</span>
            {tags.length > 0 && (
              <button
                type="button"
                onClick={() => setTags([])}
                className="text-[11px] text-rose-400 hover:underline"
              >
                Clear All
              </button>
            )}
          </div>
          <div className="flex min-h-[120px] max-h-64 flex-wrap content-start gap-1.5 overflow-y-auto modern-scrollbar overscroll-contain rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3">
            {tags.length === 0 ? (
              <div className="flex w-full items-center justify-center py-6 text-xs text-zinc-500">
                No tags added yet. Enter a tag above!
              </div>
            ) : (
              tags.map((tag, idx) => (
                <TagPill
                  key={`${tag.name}-${idx}`}
                  name={tag.name}
                  category={tag.category}
                  customCategories={customCategories}
                  onRemove={() => handleRemoveTag(idx)}
                  size="md"
                />
              ))
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 flex items-center justify-end gap-2 border-t border-zinc-800/80 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-medium text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
          >
            Save Tags
          </button>
        </div>
      </div>
    </div>
  );
};
