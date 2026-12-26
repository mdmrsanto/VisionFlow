import React, { useState, useMemo } from 'react';
import {
  X,
  Plus,
  Trash2,
  Tag,
  ArrowRightLeft,
  Search,
  AlertTriangle,
  Check,
  Sparkles,
  Pencil,
} from 'lucide-react';
import { CustomTagCategory, ImageItem } from '../types';

export interface TagCategoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  vaultId?: string | null;
  vaultName?: string;
  images: ImageItem[]; // Active vault images
  selectedImageIds?: string[];
  customCategories: CustomTagCategory[];
  onCreateCategory: (category: CustomTagCategory) => void;
  onUpdateCategory: (categoryId: string, updated: Partial<CustomTagCategory>) => void;
  onRemoveCategory: (categoryId: string) => void;
  onClearCategoryTags: (categoryId: string) => void;
  onAddTagToCategory: (tagName: string, categoryId: string, applyToImageIds?: string[]) => void;
  onRenameTagGlobally: (oldTagName: string, newTagName: string, categoryId: string) => void;
  onMoveTagCategory: (tagName: string, fromCategory: string, toCategory: string) => void;
  onDeleteTagGlobally: (tagName: string, category: string) => void;
}

const COLOR_PRESETS = [
  { name: 'Sky', color: '#38bdf8', bgColor: 'rgba(56, 189, 248, 0.12)', borderColor: '#0284c7' },
  { name: 'Rose', color: '#f43f5e', bgColor: 'rgba(244, 63, 94, 0.12)', borderColor: '#e11d48' },
  { name: 'Purple', color: '#c084fc', bgColor: 'rgba(192, 132, 252, 0.12)', borderColor: '#9333ea' },
  { name: 'Green', color: '#4ade80', bgColor: 'rgba(74, 222, 128, 0.12)', borderColor: '#16a34a' },
  { name: 'Amber', color: '#fbbf24', bgColor: 'rgba(251, 191, 36, 0.12)', borderColor: '#d97706' },
  { name: 'Indigo', color: '#818cf8', bgColor: 'rgba(129, 140, 248, 0.12)', borderColor: '#4f46e5' },
  { name: 'Pink', color: '#f472b6', bgColor: 'rgba(244, 114, 182, 0.12)', borderColor: '#db2777' },
  { name: 'Teal', color: '#2dd4bf', bgColor: 'rgba(45, 212, 191, 0.12)', borderColor: '#0d9488' },
  { name: 'Orange', color: '#fb923c', bgColor: 'rgba(251, 146, 60, 0.12)', borderColor: '#ea580c' },
];

export const TagCategoryManagerModal: React.FC<TagCategoryManagerModalProps> = ({
  isOpen,
  onClose,
  vaultId: _vaultId,
  vaultName,
  images,
  selectedImageIds = [],
  customCategories,
  onCreateCategory,
  onUpdateCategory,
  onRemoveCategory,
  onClearCategoryTags,
  onAddTagToCategory,
  onRenameTagGlobally,
  onMoveTagCategory,
  onDeleteTagGlobally,
}) => {
  const [selectedCatId, setSelectedCatId] = useState<string>('general');
  const [tagSearch, setTagSearch] = useState('');

  // Category creation state
  const [showAddCatForm, setShowAddCatForm] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatPresetIndex, setNewCatPresetIndex] = useState(0);

  // Category editing state
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatPresetIndex, setEditCatPresetIndex] = useState(0);

  // Tag creation state
  const [showAddTagForm, setShowAddTagForm] = useState(false);
  const [newTagNameInput, setNewTagNameInput] = useState('');
  const [applyToSelected, setApplyToSelected] = useState<boolean>(selectedImageIds.length > 0);

  // Tag renaming state
  const [renamingTagName, setRenamingTagName] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState('');

  // Confirmation dialogs
  const [confirmClearCat, setConfirmClearCat] = useState<string | null>(null);
  const [confirmDeleteCat, setConfirmDeleteCat] = useState<string | null>(null);
  const [confirmDeleteTag, setConfirmDeleteTag] = useState<string | null>(null);

  // Compute tag occurrences per category across active vault images + predefined tags
  const categoryStats = useMemo(() => {
    const catMap = new Map<string, Map<string, number>>();

    // Initialize map for all known categories
    customCategories.forEach((c) => {
      catMap.set(c.id.toLowerCase(), new Map<string, number>());
    });

    // Ensure default general category exists
    if (!catMap.has('general')) {
      catMap.set('general', new Map<string, number>());
    }

    // Add any predefinedTags registered in customCategories
    customCategories.forEach((c) => {
      const tagMap = catMap.get(c.id.toLowerCase()) || new Map<string, number>();
      if (c.predefinedTags && Array.isArray(c.predefinedTags)) {
        c.predefinedTags.forEach((tName) => {
          const norm = tName.trim();
          if (norm && !tagMap.has(norm)) {
            tagMap.set(norm, 0);
          }
        });
      }
      catMap.set(c.id.toLowerCase(), tagMap);
    });

    // Scan tags from images in active vault
    images.forEach((img) => {
      if (!img.tags || !Array.isArray(img.tags)) return;
      img.tags.forEach((t) => {
        const cat = (t.category || 'general').toLowerCase();
        if (!catMap.has(cat)) {
          catMap.set(cat, new Map<string, number>());
        }
        const tagCounts = catMap.get(cat)!;
        const normName = t.name.trim();
        tagCounts.set(normName, (tagCounts.get(normName) || 0) + 1);
      });
    });

    return catMap;
  }, [images, customCategories]);

  // Tags in currently selected category
  const activeTags = useMemo(() => {
    const tagMap = categoryStats.get(selectedCatId.toLowerCase());
    if (!tagMap) return [];
    const list = Array.from(tagMap.entries()).map(([name, count]) => ({ name, count }));
    list.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    if (!tagSearch.trim()) return list;
    const q = tagSearch.toLowerCase().trim();
    return list.filter((t) => t.name.toLowerCase().includes(q));
  }, [categoryStats, selectedCatId, tagSearch]);

  const selectedCategory = useMemo(() => {
    return (
      customCategories.find((c) => c.id.toLowerCase() === selectedCatId.toLowerCase()) || {
        id: selectedCatId,
        name: selectedCatId.charAt(0).toUpperCase() + selectedCatId.slice(1),
        color: '#38bdf8',
        bgColor: 'rgba(56, 189, 248, 0.12)',
        borderColor: '#0284c7',
      }
    );
  }, [customCategories, selectedCatId]);

  if (!isOpen) return null;

  // Handle Category Creation
  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const id = trimmed.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    if (customCategories.some((c) => c.id.toLowerCase() === id)) {
      alert(`Category "${trimmed}" already exists.`);
      return;
    }
    const preset = COLOR_PRESETS[newCatPresetIndex];
    const newCategory: CustomTagCategory = {
      id,
      name: trimmed,
      color: preset.color,
      bgColor: preset.bgColor,
      borderColor: preset.borderColor,
      predefinedTags: [],
    };
    onCreateCategory(newCategory);
    setNewCatName('');
    setShowAddCatForm(false);
    setSelectedCatId(id);
  };

  // Start Editing a Category
  const handleStartEditCategory = (cat: CustomTagCategory) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    const foundIdx = COLOR_PRESETS.findIndex((p) => p.color.toLowerCase() === cat.color.toLowerCase());
    setEditCatPresetIndex(foundIdx >= 0 ? foundIdx : 0);
  };

  // Save Category Edit
  const handleSaveEditCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCatId) return;
    const trimmed = editCatName.trim();
    if (!trimmed) return;
    const preset = COLOR_PRESETS[editCatPresetIndex];

    onUpdateCategory(editingCatId, {
      name: trimmed,
      color: preset.color,
      bgColor: preset.bgColor,
      borderColor: preset.borderColor,
    });
    setEditingCatId(null);
  };

  // Handle Tag Creation
  const handleAddTagSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newTagNameInput.trim();
    if (!raw) return;

    // Split by commas for batch entry
    const tagNames = raw
      .split(',')
      .map((s) => s.trim().toLowerCase().replace(/\s+/g, '_'))
      .filter((s) => s.length > 0);

    const imageTargets = applyToSelected && selectedImageIds.length > 0 ? selectedImageIds : undefined;

    tagNames.forEach((tName) => {
      onAddTagToCategory(tName, selectedCatId, imageTargets);
    });

    setNewTagNameInput('');
    setShowAddTagForm(false);
  };

  // Start Renaming Tag
  const handleStartRenameTag = (name: string) => {
    setRenamingTagName(name);
    setRenameInput(name);
  };

  // Save Tag Rename
  const handleSaveRenameTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingTagName) return;
    const formatted = renameInput.trim().toLowerCase().replace(/\s+/g, '_');
    if (!formatted) return;

    if (formatted !== renamingTagName.toLowerCase()) {
      onRenameTagGlobally(renamingTagName, formatted, selectedCatId);
    }
    setRenamingTagName(null);
  };

  const handleConfirmClear = (catId: string) => {
    onClearCategoryTags(catId);
    setConfirmClearCat(null);
  };

  const handleConfirmDeleteCategory = (catId: string) => {
    onRemoveCategory(catId);
    setConfirmDeleteCat(null);
    if (selectedCatId.toLowerCase() === catId.toLowerCase()) {
      setSelectedCatId('general');
    }
  };

  const handleConfirmDeleteTag = (tagName: string) => {
    onDeleteTagGlobally(tagName, selectedCatId);
    setConfirmDeleteTag(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl h-[85vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/60 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white tracking-wide">
                  Booru Tags & Category Manager
                </h2>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30">
                  {vaultName || 'Active Vault'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Organize, edit, rename, move, and clean Booru tags scoped to the current active vault.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Dual-Pane Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Pane: Categories List */}
          <div className="w-80 border-r border-slate-800 flex flex-col bg-slate-950/40 shrink-0">
            <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between shrink-0">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Categories ({customCategories.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowAddCatForm(!showAddCatForm);
                  setEditingCatId(null);
                }}
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 border border-sky-500/30 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New</span>
              </button>
            </div>

            {/* Inline New Category Form */}
            {showAddCatForm && (
              <form onSubmit={handleCreateCategory} className="p-3 bg-slate-800/40 border-b border-slate-700/60 space-y-2.5 shrink-0 animate-in fade-in slide-in-from-top-1">
                <div className="text-xs font-semibold text-white">Create New Category</div>
                <input
                  type="text"
                  placeholder="e.g. clothing, style, studio..."
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 focus:border-sky-500 focus:outline-none text-white"
                  autoFocus
                />
                <div className="space-y-1">
                  <div className="text-[11px] text-slate-400">Accent Color:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_PRESETS.map((preset, idx) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => setNewCatPresetIndex(idx)}
                        className={`w-5 h-5 rounded-full border transition-all ${
                          newCatPresetIndex === idx
                            ? 'scale-110 ring-2 ring-white border-transparent'
                            : 'border-slate-600 opacity-70 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: preset.color }}
                        title={preset.name}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex gap-2 justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddCatForm(false)}
                    className="px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!newCatName.trim()}
                    className="px-3 py-1 text-xs font-medium rounded bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40"
                  >
                    Create
                  </button>
                </div>
              </form>
            )}

            {/* Inline Edit Category Form */}
            {editingCatId && (
              <form onSubmit={handleSaveEditCategory} className="p-3 bg-slate-800/60 border-b border-sky-500/50 space-y-2.5 shrink-0 animate-in fade-in slide-in-from-top-1">
                <div className="flex items-center justify-between text-xs font-semibold text-sky-300">
                  <span>Edit Category</span>
                  <button
                    type="button"
                    onClick={() => setEditingCatId(null)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="Category Name"
                  value={editCatName}
                  onChange={(e) => setEditCatName(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 focus:border-sky-500 focus:outline-none text-white font-medium"
                  autoFocus
                />
                <div className="space-y-1">
                  <div className="text-[11px] text-slate-400">Accent Color:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_PRESETS.map((preset, idx) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => setEditCatPresetIndex(idx)}
                        className={`w-5 h-5 rounded-full border transition-all ${
                          editCatPresetIndex === idx
                            ? 'scale-110 ring-2 ring-white border-transparent'
                            : 'border-slate-600 opacity-70 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: preset.color }}
                        title={preset.name}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex gap-2 justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingCatId(null)}
                    className="px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!editCatName.trim()}
                    className="px-3 py-1 text-xs font-medium rounded bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {/* Category list items */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1 modern-scrollbar">
              {customCategories.map((cat) => {
                const count = categoryStats.get(cat.id.toLowerCase())?.size || 0;
                const isSelected = selectedCatId.toLowerCase() === cat.id.toLowerCase();
                const isGeneral = cat.id.toLowerCase() === 'general';

                return (
                  <div
                    key={cat.id}
                    onClick={() => setSelectedCatId(cat.id)}
                    className={`group flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-sky-500/15 border border-sky-500/40 shadow-sm'
                        : 'hover:bg-slate-800/60 border border-transparent text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 shadow-sm"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span
                        className={`text-xs font-medium truncate ${
                          isSelected ? 'text-sky-200 font-semibold' : 'text-slate-200'
                        }`}
                      >
                        {cat.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-slate-800/80 text-slate-400 border border-slate-700/50">
                        {count}
                      </span>

                      {/* Edit Category Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartEditCategory(cat);
                        }}
                        className="p-1 text-slate-400 hover:text-sky-300 hover:bg-sky-500/20 rounded transition-colors"
                        title={`Edit ${cat.name} category`}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>

                      {/* Delete Category Button (all except General) */}
                      {!isGeneral && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteCat(cat.id);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-400 hover:bg-rose-500/20 rounded transition-colors"
                          title={`Delete ${cat.name} (tags move to General)`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Pane: Tags in Category */}
          <div className="flex-1 flex flex-col bg-slate-900/40 min-w-0">
            {/* Active Category Toolbar */}
            <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-3.5 h-3.5 rounded-full shadow-sm"
                  style={{ backgroundColor: selectedCategory.color }}
                />
                <h3 className="text-sm font-bold text-white capitalize">
                  {selectedCategory.name}
                </h3>
                <span className="text-xs text-slate-400 font-mono">
                  ({activeTags.length} {activeTags.length === 1 ? 'tag' : 'tags'})
                </span>

                {/* Edit Category Button in Header */}
                <button
                  type="button"
                  onClick={() => handleStartEditCategory(selectedCategory)}
                  className="flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-lg text-slate-300 hover:text-sky-300 hover:bg-sky-500/20 border border-slate-700/80 hover:border-sky-500/40 transition-colors ml-1"
                  title="Rename or edit color of this category"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>

                {/* Delete Category Button in Header (if not General) */}
                {selectedCategory.id.toLowerCase() !== 'general' && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCat(selectedCategory.id)}
                    className="flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-lg text-rose-300 hover:bg-rose-500/20 border border-rose-500/30 transition-colors"
                    title="Delete this category (tags move to General)"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {/* Search tags in category */}
                <div className="relative w-40 sm:w-56">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Filter tags..."
                    value={tagSearch}
                    onChange={(e) => setTagSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-500 focus:outline-none text-slate-200 placeholder:text-slate-500"
                  />
                  {tagSearch && (
                    <button
                      type="button"
                      onClick={() => setTagSearch('')}
                      className="absolute right-2 top-2 text-slate-500 hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Prominent "+ Add Tag" Button */}
                <button
                  type="button"
                  onClick={() => setShowAddTagForm(!showAddTagForm)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition-all"
                  title={`Add a new tag to ${selectedCategory.name}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Tag</span>
                </button>

                {/* Clear all tags in this category */}
                <button
                  type="button"
                  onClick={() => setConfirmClearCat(selectedCatId)}
                  disabled={activeTags.length === 0}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  title="Remove all tags in this category from active vault images"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Clear Tags</span>
                </button>
              </div>
            </div>

            {/* Inline "+ Add Tag" Form */}
            {showAddTagForm && (
              <form
                onSubmit={handleAddTagSubmit}
                className="p-3.5 bg-slate-800/80 border-b border-slate-700/80 space-y-2.5 shrink-0 animate-in fade-in slide-in-from-top-1 duration-150"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Add New Tag to <span className="text-sky-300">{selectedCategory.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddTagForm(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="Tag name or comma-separated tags (e.g. 1girl, solo, outdoors)"
                  value={newTagNameInput}
                  onChange={(e) => setNewTagNameInput(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-500 focus:outline-none text-white font-mono"
                  autoFocus
                />
                {selectedImageIds.length > 0 && (
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={applyToSelected}
                      onChange={(e) => setApplyToSelected(e.target.checked)}
                      className="rounded border-slate-700 bg-slate-900 text-sky-500 focus:ring-sky-500"
                    />
                    <span>
                      Attach to <strong className="text-white">{selectedImageIds.length}</strong> selected image(s) in active vault
                    </span>
                  </label>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddTagForm(false)}
                    className="px-3 py-1 text-xs text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!newTagNameInput.trim()}
                    className="px-3.5 py-1 text-xs font-semibold rounded bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40 transition-colors"
                  >
                    Add Tag(s)
                  </button>
                </div>
              </form>
            )}

            {/* Tags Grid / List */}
            <div className="flex-1 overflow-y-auto p-4 modern-scrollbar">
              {activeTags.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-500">
                  <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/50 mb-3 text-slate-400">
                    <Tag className="w-8 h-8 opacity-60" />
                  </div>
                  <div className="text-sm font-semibold text-slate-300">
                    No tags in {selectedCategory.name}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 max-w-sm">
                    {tagSearch
                      ? `No tags match "${tagSearch}". Try another search term.`
                      : `Click "+ Add Tag" above to create tags in this category, or move tags here from other categories.`}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {activeTags.map((tagItem) => {
                    const isRenaming = renamingTagName === tagItem.name;

                    return (
                      <div
                        key={tagItem.name}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-800/40 hover:bg-slate-800/80 border border-slate-700/50 transition-all group"
                      >
                        {isRenaming ? (
                          <form
                            onSubmit={handleSaveRenameTag}
                            className="flex items-center gap-1.5 flex-1 mr-2"
                          >
                            <input
                              type="text"
                              value={renameInput}
                              onChange={(e) => setRenameInput(e.target.value)}
                              className="flex-1 px-2 py-0.5 text-xs font-mono rounded bg-slate-950 border border-sky-500 text-white focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="submit"
                              className="p-1 text-emerald-400 hover:bg-emerald-500/20 rounded transition-colors"
                              title="Save tag name"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingTagName(null)}
                              className="p-1 text-slate-400 hover:bg-slate-700 rounded transition-colors"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
                            <Tag
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: selectedCategory.color }}
                            />
                            <span className="text-xs font-mono font-medium text-slate-200 truncate">
                              {tagItem.name}
                            </span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-mono shrink-0 ${
                                tagItem.count > 0
                                  ? 'bg-slate-900 text-slate-400'
                                  : 'bg-amber-950/60 text-amber-300 border border-amber-800/40'
                              }`}
                              title={
                                tagItem.count > 0
                                  ? `Found on ${tagItem.count} image(s)`
                                  : 'Category template tag (0 images)'
                              }
                            >
                              {tagItem.count}
                            </span>
                          </div>
                        )}

                        <div className="flex items-center gap-1 shrink-0">
                          {/* Rename Tag Button */}
                          {!isRenaming && (
                            <button
                              type="button"
                              onClick={() => handleStartRenameTag(tagItem.name)}
                              className="p-1 text-slate-400 hover:text-sky-300 hover:bg-sky-500/20 rounded transition-colors"
                              title="Rename this tag across all images"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}

                          {/* Move category select */}
                          <div className="flex items-center gap-1">
                            <ArrowRightLeft className="w-3 h-3 text-slate-500" />
                            <select
                              value={selectedCatId}
                              onChange={(e) => {
                                const targetCat = e.target.value;
                                if (targetCat !== selectedCatId) {
                                  onMoveTagCategory(tagItem.name, selectedCatId, targetCat);
                                }
                              }}
                              className="text-[11px] bg-slate-950 border border-slate-700/80 hover:border-sky-500 rounded px-1.5 py-0.5 text-slate-300 focus:outline-none cursor-pointer"
                              title="Move tag to another category"
                            >
                              <option value={selectedCatId} disabled>
                                Move to...
                              </option>
                              {customCategories.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Delete tag globally */}
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTag(tagItem.name)}
                            className="p-1 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 rounded transition-colors"
                            title="Delete tag from all images in active vault"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

        {/* Footer info bar */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between text-xs text-slate-400 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            <span>
              All modifications apply strictly to images within{' '}
              <span className="font-semibold text-slate-200">{vaultName || 'the active vault'}</span>.
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-white transition-colors"
          >
            Close
          </button>
        </div>

        {/* Confirm Clear Category Dialog */}
        {confirmClearCat && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="w-full max-w-md bg-slate-900 border border-rose-500/40 rounded-xl p-5 shadow-2xl space-y-4">
              <div className="flex items-center gap-3 text-rose-400">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <h4 className="font-bold text-white text-base">Clear All Tags in Category?</h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                This will remove all tags belonging to{' '}
                <span className="font-semibold text-white capitalize">{confirmClearCat}</span> from
                every image in <span className="font-semibold text-sky-300">{vaultName || 'the active vault'}</span>.
                This action cannot be undone.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmClearCat(null)}
                  className="px-3.5 py-1.5 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmClear(confirmClearCat)}
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-500 text-white"
                >
                  Yes, Clear Tags
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Confirm Delete Category Dialog */}
        {confirmDeleteCat && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="w-full max-w-md bg-slate-900 border border-rose-500/40 rounded-xl p-5 shadow-2xl space-y-4">
              <div className="flex items-center gap-3 text-rose-400">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <h4 className="font-bold text-white text-base">Delete Category?</h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Deleting this category will reassign any existing tags within it to the{' '}
                <span className="font-semibold text-sky-300">General</span> category.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteCat(null)}
                  className="px-3.5 py-1.5 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmDeleteCategory(confirmDeleteCat)}
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-500 text-white"
                >
                  Delete Category
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Confirm Delete Single Tag Dialog */}
        {confirmDeleteTag && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="w-full max-w-md bg-slate-900 border border-rose-500/40 rounded-xl p-5 shadow-2xl space-y-4">
              <div className="flex items-center gap-3 text-rose-400">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <h4 className="font-bold text-white text-base">Delete Tag Globally?</h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Remove tag <span className="font-mono text-sky-300 font-semibold">{confirmDeleteTag}</span> from all images in{' '}
                <span className="font-semibold text-white">{vaultName || 'the active vault'}</span>?
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTag(null)}
                  className="px-3.5 py-1.5 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmDeleteTag(confirmDeleteTag)}
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-500 text-white"
                >
                  Delete Tag
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
