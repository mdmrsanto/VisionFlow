import React, { useState } from 'react';
import { X, Plus, Trash2, Tag as TagIcon, Layers } from 'lucide-react';
import { CustomTagCategory, ImageItem, ImageTag, TagCategoryType } from '../types';
import { TagPill } from './TagPill';

interface BulkTagModalProps {
  selectedImages: ImageItem[];
  customCategories: CustomTagCategory[];
  onApplyBulkTags: (addTags: ImageTag[], removeTagNames: string[]) => void;
  onClose: () => void;
}

export const BulkTagModal: React.FC<BulkTagModalProps> = ({
  selectedImages,
  customCategories,
  onApplyBulkTags,
  onClose,
}) => {
  const [tagsToAdd, setTagsToAdd] = useState<ImageTag[]>([]);
  const [tagsToRemove, setTagsToRemove] = useState<string[]>([]);
  const [newTagName, setNewTagName] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<TagCategoryType>('general');
  const [removeInput, setRemoveInput] = useState('');

  const categoryOptions: { id: TagCategoryType; label: string; color: string }[] = [
    { id: 'general', label: 'General', color: '#38bdf8' },
    { id: 'artist', label: 'Artist', color: '#f43f5e' },
    { id: 'copyright', label: 'Series', color: '#c084fc' },
    { id: 'character', label: 'Character', color: '#4ade80' },
    { id: 'meta', label: 'Meta', color: '#fbbf24' },
    ...customCategories.map((c) => ({ id: c.id, label: c.name, color: c.color })),
  ];

  const handleAdd = () => {
    const formatted = newTagName.trim().toLowerCase().replace(/\s+/g, '_');
    if (!formatted) return;
    if (tagsToAdd.some((t) => t.name === formatted)) return;
    setTagsToAdd([...tagsToAdd, { name: formatted, category: selectedCategory }]);
    setNewTagName('');
  };

  const handleAddRemove = () => {
    const formatted = removeInput.trim().toLowerCase().replace(/\s+/g, '_');
    if (!formatted) return;
    if (!tagsToRemove.includes(formatted)) {
      setTagsToRemove([...tagsToRemove, formatted]);
    }
    setRemoveInput('');
  };

  const handleSubmit = () => {
    onApplyBulkTags(tagsToAdd, tagsToRemove);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">Bulk Tag Editor</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 rounded-lg bg-zinc-900/60 p-3 text-xs text-zinc-300 border border-zinc-800/50">
          Editing <span className="font-semibold text-emerald-400">{selectedImages.length}</span> selected images. Tags added here will be merged into each image; tags marked for removal will be stripped.
        </div>

        {/* Tags to Add */}
        <div className="mt-5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400 mb-2">
            <Plus className="h-3.5 w-3.5" />
            <span>Tags to Add</span>
          </div>

          <div className="flex flex-wrap gap-1.5 mb-2">
            {categoryOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedCategory(opt.id)}
                style={{
                  borderColor: selectedCategory === opt.id ? opt.color : 'transparent',
                  backgroundColor: selectedCategory === opt.id ? `${opt.color}20` : '#18181b',
                  color: opt.color,
                }}
                className="rounded-lg border px-2 py-0.5 text-[11px] font-medium transition-all"
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAdd();
                }
              }}
              placeholder="Tag name to add to all..."
              className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-zinc-700 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAdd}
              className="rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
            >
              Add
            </button>
          </div>

          <div className="mt-2 flex min-h-[40px] flex-wrap gap-1 rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-2">
            {tagsToAdd.length === 0 ? (
              <span className="text-[11px] text-zinc-500">No tags queued to add</span>
            ) : (
              tagsToAdd.map((t, idx) => (
                <TagPill
                  key={t.name}
                  name={t.name}
                  category={t.category}
                  customCategories={customCategories}
                  onRemove={() => setTagsToAdd(tagsToAdd.filter((_, i) => i !== idx))}
                  size="sm"
                />
              ))
            )}
          </div>
        </div>

        {/* Tags to Remove */}
        <div className="mt-5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-400 mb-2">
            <Trash2 className="h-3.5 w-3.5" />
            <span>Tags to Remove</span>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={removeInput}
              onChange={(e) => setRemoveInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddRemove();
                }
              }}
              placeholder="Tag name to strip from all selected..."
              className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-zinc-700 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddRemove}
              className="rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
            >
              Queue Removal
            </button>
          </div>

          <div className="mt-2 flex min-h-[40px] flex-wrap gap-1 rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-2">
            {tagsToRemove.length === 0 ? (
              <span className="text-[11px] text-zinc-500">No tags queued to remove</span>
            ) : (
              tagsToRemove.map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1 rounded bg-rose-500/10 border border-rose-500/30 px-2 py-0.5 text-xs text-rose-300"
                >
                  <span>{name}</span>
                  <button
                    type="button"
                    onClick={() => setTagsToRemove(tagsToRemove.filter((n) => n !== name))}
                    className="hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2 border-t border-zinc-800/80 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-medium text-zinc-400 hover:bg-zinc-900 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={tagsToAdd.length === 0 && tagsToRemove.length === 0}
            className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 disabled:pointer-events-none transition-colors"
          >
            Apply Changes to {selectedImages.length} Images
          </button>
        </div>
      </div>
    </div>
  );
};
