import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Copy, 
  Trash2, 
  CheckCircle2, 
  AlertTriangle, 
  ArrowRight, 
  ShieldCheck, 
  Sparkles, 
  Filter,
  Eye,
  Sliders,
  Scale,
  Flame,
  Layers,
  Cpu,
  Fingerprint,
  Info
} from 'lucide-react';
import { DuplicateAlgorithm, DuplicateGroup, ImageItem } from '../types';
import { 
  computeMultiHash, 
  evaluateItemSimilarity, 
  generateDiffHeatmap, 
  SimilarityDetail 
} from '../utils/hash';
import { formatBytes } from '../utils/storage';
import { taskManager } from '../utils/taskManager';

interface DuplicateDetectorModalProps {
  images: ImageItem[];
  onDeleteImages: (ids: string[]) => void;
  onClose: () => void;
}

export const DuplicateDetectorModal: React.FC<DuplicateDetectorModalProps> = ({
  images,
  onDeleteImages,
  onClose,
}) => {
  const [isScanning, setIsScanning] = useState(true);
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicateGroup[]>([]);
  const [algorithm, setAlgorithm] = useState<DuplicateAlgorithm>('composite');
  const [similarityThreshold, setSimilarityThreshold] = useState<number>(85); // 70 to 100%
  const [scopeFilter, setScopeFilter] = useState<'all' | 'same-vault' | 'cross-vault'>('all');
  const [selectedToDelete, setSelectedToDelete] = useState<Set<string>>(new Set());

  // Comparison Diff Modal state
  const [inspectingPair, setInspectingPair] = useState<{
    itemA: ImageItem;
    itemB: ImageItem;
    detail: SimilarityDetail;
    heatmapUrl?: string;
  } | null>(null);
  const [isLoadingHeatmap, setIsLoadingHeatmap] = useState(false);

  // Scan and cluster duplicates using advanced algorithms
  useEffect(() => {
    let isCancelled = false;
    const taskId = 'duplicates-detector';

    async function scan() {
      setIsScanning(true);
      taskManager.register({
        id: taskId,
        title: 'Duplicate Detection Analysis',
        type: 'duplicates',
        total: images.length,
        statusText: `Computing multi-hashes for ${images.length} images...`,
      });

      // Ensure every image has all hashes computed (pHash, dHash, aHash, exactHash)
      const processedImages: ImageItem[] = [];
      let imgCount = 0;
      for (const img of images) {
        if (isCancelled || taskManager.isStopped(taskId)) {
          setIsScanning(false);
          return;
        }
        await taskManager.pauseCheck(taskId);
        imgCount++;
        taskManager.update(taskId, {
          current: imgCount,
          total: images.length,
          statusText: `Hashing image ${imgCount} of ${images.length}...`,
        });

        if (!img.pHash || !img.aHash || !img.exactHash) {
          try {
            const hashes = await computeMultiHash(img.src, img.size);
            processedImages.push({
              ...img,
              hash: img.hash || hashes.dHash,
              pHash: hashes.pHash,
              aHash: hashes.aHash,
              exactHash: hashes.exactHash,
            });
          } catch {
            processedImages.push(img);
          }
        } else {
          processedImages.push(img);
        }
      }

      if (isCancelled || taskManager.isStopped(taskId)) {
        setIsScanning(false);
        return;
      }

      taskManager.update(taskId, {
        statusText: `Analyzing similarity and clustering duplicates across ${processedImages.length} images...`,
      });

      // Group images into duplicate clusters
      const groups: DuplicateGroup[] = [];
      const visited = new Set<string>();

      for (let i = 0; i < processedImages.length; i++) {
        if (isCancelled || taskManager.isStopped(taskId)) {
          setIsScanning(false);
          return;
        }
        if (visited.has(processedImages[i].id)) continue;
        const itemA = processedImages[i];
        const cluster: ImageItem[] = [itemA];
        let bestSimilarity = 100;
        let bestDetail: SimilarityDetail = {
          similarity: 100,
          pHashDist: 0,
          dHashDist: 0,
          aHashDist: 0,
          isExactMatch: false,
        };

        for (let j = i + 1; j < processedImages.length; j++) {
          if (visited.has(processedImages[j].id)) continue;
          const itemB = processedImages[j];

          // Apply scope filter
          if (scopeFilter === 'same-vault') {
            if (itemA.vaultId !== itemB.vaultId) continue;
          } else if (scopeFilter === 'cross-vault') {
            if (itemA.vaultId && itemB.vaultId && itemA.vaultId === itemB.vaultId) continue;
          }

          const detail = evaluateItemSimilarity(itemA, itemB, algorithm);

          if (detail.similarity >= similarityThreshold) {
            cluster.push(itemB);
            visited.add(itemB.id);
            if (cluster.length === 2) {
              bestSimilarity = detail.similarity;
              bestDetail = detail;
            }
          }
        }

        if (cluster.length > 1) {
          visited.add(itemA.id);
          groups.push({
            hash: itemA.pHash || itemA.hash || '',
            similarity: bestSimilarity,
            items: cluster,
            algorithmUsed: algorithm,
            metrics: {
              hammingDist: bestDetail.pHashDist,
              pHashDist: bestDetail.pHashDist,
              dHashDist: bestDetail.dHashDist,
              aHashDist: bestDetail.aHashDist,
              isExactMatch: bestDetail.isExactMatch,
            },
          });
        }
      }

      setDuplicateGroups(groups);
      setIsScanning(false);
      taskManager.complete(taskId, `Found ${groups.length} duplicate groups across ${processedImages.length} images.`);
    }

    scan();

    return () => {
      isCancelled = true;
      if (taskManager.getTask(taskId)?.status === 'running') {
        taskManager.stop(taskId);
      }
    };
  }, [images, similarityThreshold, algorithm, scopeFilter]);

  const toggleSelect = (id: string) => {
    const next = new Set(selectedToDelete);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedToDelete(next);
  };

  // Auto-select rules
  const autoSelectLowerRes = () => {
    const next = new Set<string>();
    duplicateGroups.forEach((group) => {
      const sorted = [...group.items].sort((a, b) => {
        const resA = a.width * a.height;
        const resB = b.width * b.height;
        if (resB !== resA) return resB - resA;
        return b.size - a.size;
      });
      // Keep first (highest resolution), mark rest
      for (let i = 1; i < sorted.length; i++) {
        next.add(sorted[i].id);
      }
    });
    setSelectedToDelete(next);
  };

  const autoSelectSmallerSize = () => {
    const next = new Set<string>();
    duplicateGroups.forEach((group) => {
      const sorted = [...group.items].sort((a, b) => b.size - a.size);
      // Keep largest file size, mark rest
      for (let i = 1; i < sorted.length; i++) {
        next.add(sorted[i].id);
      }
    });
    setSelectedToDelete(next);
  };

  const autoSelectOlder = () => {
    const next = new Set<string>();
    duplicateGroups.forEach((group) => {
      const sorted = [...group.items].sort((a, b) => b.dateAdded - a.dateAdded);
      // Keep newest (first), mark older
      for (let i = 1; i < sorted.length; i++) {
        next.add(sorted[i].id);
      }
    });
    setSelectedToDelete(next);
  };

  const autoSelectNewer = () => {
    const next = new Set<string>();
    duplicateGroups.forEach((group) => {
      const sorted = [...group.items].sort((a, b) => a.dateAdded - b.dateAdded);
      // Keep oldest (first), mark newer
      for (let i = 1; i < sorted.length; i++) {
        next.add(sorted[i].id);
      }
    });
    setSelectedToDelete(next);
  };

  // Inspect pair comparison and generate optical diff heatmap
  const openInspector = async (itemA: ImageItem, itemB: ImageItem) => {
    const detail = evaluateItemSimilarity(itemA, itemB, algorithm);
    setInspectingPair({ itemA, itemB, detail });
    setIsLoadingHeatmap(true);

    try {
      const heatmap = await generateDiffHeatmap(itemA.src, itemB.src);
      setInspectingPair((prev) => (prev ? { ...prev, heatmapUrl: heatmap } : null));
    } catch {
      // Ignore heatmap failure
    } finally {
      setIsLoadingHeatmap(false);
    }
  };

  const handleDeleteSelected = () => {
    if (selectedToDelete.size === 0) return;
    onDeleteImages(Array.from(selectedToDelete));
    setSelectedToDelete(new Set());
    if (inspectingPair) setInspectingPair(null);
  };

  // Calculate space reclaimed
  const reclaimedBytes = useMemo(() => {
    return images
      .filter((i) => selectedToDelete.has(i.id))
      .reduce((sum, i) => sum + (i.size || 0), 0);
  }, [images, selectedToDelete]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md animate-in fade-in duration-150">
      <div className="flex h-[92vh] w-full max-w-6xl flex-col rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-violet-500/10 p-2 text-violet-400 border border-violet-500/20">
              <Copy className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white">
                  Advanced Image Duplicate Detection & Hashing Engine
                </h2>
                <span className="rounded bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold text-violet-300 border border-violet-500/30">
                  Multi-Algorithm
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Detect exact bit duplicates, re-compressed assets, rescaled pictures, and composition variants using perceptual and cryptographic hashing.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Algorithm & Tuning Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 bg-zinc-900/60 px-6 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            {/* Algorithm Selector */}
            <div className="flex items-center gap-2">
              <span className="font-medium text-zinc-400 flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-violet-400" />
                Algorithm:
              </span>
              <select
                value={algorithm}
                onChange={(e) => setAlgorithm(e.target.value as DuplicateAlgorithm)}
                className="rounded-lg border border-zinc-700 bg-zinc-850 px-2.5 py-1 text-white font-medium focus:outline-none focus:border-violet-500"
              >
                <option value="composite">🌟 Composite Multi-Hash (pHash + dHash + aHash)</option>
                <option value="phash">🎯 pHash (DCT Frequency - Resizing & Compression)</option>
                <option value="dhash">📐 dHash (Gradient - Lighting & Color Shifts)</option>
                <option value="ahash">💡 aHash (Average Luminance - High Speed)</option>
                <option value="exact">🔒 Exact Hash (100% Bit-Identical Files Only)</option>
              </select>
            </div>

            {/* Threshold Selector */}
            {algorithm !== 'exact' && (
              <div className="flex items-center gap-2">
                <span className="text-zinc-400">Threshold:</span>
                <select
                  value={similarityThreshold}
                  onChange={(e) => setSimilarityThreshold(Number(e.target.value))}
                  className="rounded-lg border border-zinc-700 bg-zinc-850 px-2.5 py-1 text-white focus:outline-none focus:border-violet-500"
                >
                  <option value={100}>100% (Identical Fingerprint)</option>
                  <option value={95}>95% (Near-Identical / Recompressed)</option>
                  <option value={90}>90% (High Similarity / Resized)</option>
                  <option value={85}>85% (Moderate Similarity / Minor Cropping)</option>
                  <option value={75}>75% (Broad Compositional Match)</option>
                </select>
              </div>
            )}

            {/* Scope Filter */}
            <div className="flex items-center gap-2">
              <span className="text-zinc-400">Scope:</span>
              <select
                value={scopeFilter}
                onChange={(e) => setScopeFilter(e.target.value as any)}
                className="rounded-lg border border-zinc-700 bg-zinc-850 px-2.5 py-1 text-white focus:outline-none"
              >
                <option value="all">Across All Vaults & Media</option>
                <option value="same-vault">Within Same Vault Only</option>
                <option value="cross-vault">Across Different Vaults</option>
              </select>
            </div>
          </div>

          {/* Quick Auto-Select Tools */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-zinc-500 text-[11px] mr-1">Auto-select:</span>
            <button
              type="button"
              onClick={autoSelectLowerRes}
              disabled={duplicateGroups.length === 0}
              className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:bg-zinc-750 hover:text-white disabled:opacity-40 transition-colors"
              title="Keep highest resolution image in each duplicate set"
            >
              Lower Res
            </button>
            <button
              type="button"
              onClick={autoSelectSmallerSize}
              disabled={duplicateGroups.length === 0}
              className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:bg-zinc-750 hover:text-white disabled:opacity-40 transition-colors"
              title="Keep largest file size (highest bitrate/quality)"
            >
              Smaller Size
            </button>
            <button
              type="button"
              onClick={autoSelectOlder}
              disabled={duplicateGroups.length === 0}
              className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:bg-zinc-750 hover:text-white disabled:opacity-40 transition-colors"
              title="Keep newest copy and mark older duplicates"
            >
              Older Copies
            </button>
          </div>
        </div>

        {/* Status Sub-bar */}
        <div className="flex items-center justify-between border-b border-zinc-800/60 bg-zinc-950/80 px-6 py-2 text-[11px] text-zinc-400">
          <div>
            Found <span className="font-semibold text-white">{duplicateGroups.length}</span> duplicate sets ({duplicateGroups.reduce((acc, g) => acc + g.items.length, 0)} items)
          </div>
          {selectedToDelete.size > 0 && (
            <div className="text-amber-400 font-medium">
              Reclaiming {formatBytes(reclaimedBytes)} of storage across {selectedToDelete.size} selected image{selectedToDelete.size > 1 ? 's' : ''}
            </div>
          )}
        </div>

        {/* Content list */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {isScanning ? (
            <div className="flex h-64 flex-col items-center justify-center gap-3 text-zinc-400">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
              <p className="text-xs font-medium text-zinc-300">
                Computing multi-algorithm perceptual & cryptographic hashes...
              </p>
              <p className="text-[11px] text-zinc-500">
                Running DCT 2D frequency transform and gradient analysis
              </p>
            </div>
          ) : duplicateGroups.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center gap-3 text-center">
              <ShieldCheck className="h-12 w-12 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">No Duplicate Images Found!</h3>
              <p className="max-w-md text-xs text-zinc-400">
                Your library is completely clean. No images matched the {similarityThreshold}% similarity criteria with {algorithm.toUpperCase()} algorithm.
              </p>
            </div>
          ) : (
            duplicateGroups.map((group, gIdx) => (
              <div
                key={gIdx}
                className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4 transition-all"
              >
                {/* Group Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">Duplicate Set #{gIdx + 1}</span>
                    <span className="rounded bg-violet-500/10 px-2 py-0.5 font-bold text-violet-400 border border-violet-500/20">
                      {group.similarity}% Match
                    </span>
                    {group.metrics?.isExactMatch && (
                      <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-bold text-emerald-300 border border-emerald-500/30 text-[10px]">
                        Exact Bit Duplicate
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {group.items.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => openInspector(group.items[0], group.items[1])}
                        className="flex items-center gap-1.5 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:bg-zinc-700 hover:text-white transition-colors"
                      >
                        <Scale className="h-3 w-3 text-sky-400" />
                        <span>Compare Side-by-Side</span>
                      </button>
                    )}

                    <span className="font-mono text-zinc-500 text-[10px]">
                      Fingerprint: {group.hash.slice(0, 12)}...
                    </span>
                  </div>
                </div>

                {/* Items in this cluster */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {group.items.map((item, idx) => {
                    const isMarked = selectedToDelete.has(item.id);
                    const isHighestRes = idx === 0 && group.items.every(other => other.width * other.height <= item.width * item.height);

                    return (
                      <div
                        key={item.id}
                        onClick={() => toggleSelect(item.id)}
                        className={`group relative cursor-pointer rounded-xl border p-2.5 transition-all ${
                          isMarked
                            ? 'border-rose-500/80 bg-rose-950/20 ring-1 ring-rose-500/30'
                            : 'border-zinc-800 bg-zinc-900/80 hover:border-zinc-700'
                        }`}
                      >
                        <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
                          <img
                            src={item.thumbnailSrc || item.src}
                            alt={item.name}
                            className="h-full w-full object-contain"
                          />

                          {/* Checkbox indicator */}
                          <div
                            className={`absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full border transition-all ${
                              isMarked
                                ? 'bg-rose-600 border-rose-400 text-white'
                                : 'bg-black/60 border-zinc-500 text-transparent group-hover:border-zinc-300'
                            }`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </div>

                          {/* Quality Badge */}
                          {isHighestRes && (
                            <div className="absolute top-2 left-2 rounded bg-emerald-950/80 backdrop-blur-xs border border-emerald-500/40 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                              Best Quality
                            </div>
                          )}
                        </div>

                        <div className="mt-2 text-xs">
                          <p className="truncate font-semibold text-zinc-200" title={item.name}>
                            {item.name}
                          </p>
                          <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-400">
                            <span className="font-mono">{item.width} × {item.height}</span>
                            <span className="font-mono">{formatBytes(item.size)}</span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between text-[10px] text-zinc-500 truncate">
                            <span className="truncate">📂 {item.folder}</span>
                            <span className="font-semibold uppercase">{item.format}</span>
                          </div>
                        </div>

                        <div className="mt-2">
                          <button
                            type="button"
                            className={`w-full py-1 rounded text-[11px] font-semibold transition-colors ${
                              isMarked
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-zinc-800 text-zinc-400 group-hover:bg-zinc-700 group-hover:text-zinc-200'
                            }`}
                          >
                            {isMarked ? 'Marked to Delete' : 'Keep Item'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Side-by-Side Visual Diff Inspector Overlay */}
        {inspectingPair && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/90 p-6 backdrop-blur-md animate-in fade-in duration-150">
            <div className="flex h-[85vh] w-full max-w-5xl flex-col rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
                <div className="flex items-center gap-2">
                  <Scale className="h-5 w-5 text-sky-400" />
                  <h3 className="font-bold text-sm text-white">
                    Optical Side-by-Side Difference Inspector
                  </h3>
                  <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300 border border-sky-500/30">
                    {inspectingPair.detail.similarity}% Perceptual Similarity
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectingPair(null)}
                  className="rounded-lg p-2 text-zinc-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-4 p-6 overflow-y-auto">
                {/* Image A */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-sky-400 uppercase tracking-wider block mb-1">
                      Candidate Copy A
                    </span>
                    <h4 className="text-xs font-bold text-white truncate" title={inspectingPair.itemA.name}>
                      {inspectingPair.itemA.name}
                    </h4>
                    <div className="aspect-square w-full mt-3 rounded-lg overflow-hidden bg-black flex items-center justify-center">
                      <img
                        src={inspectingPair.itemA.src}
                        alt="Copy A"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs text-zinc-400 border-t border-zinc-800/80 pt-3">
                    <div className="flex justify-between">
                      <span>Dimensions:</span>
                      <span className="font-mono text-zinc-200">
                        {inspectingPair.itemA.width} × {inspectingPair.itemA.height}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>File Size:</span>
                      <span className="font-mono text-zinc-200">
                        {formatBytes(inspectingPair.itemA.size)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Subfolder:</span>
                      <span className="font-mono text-zinc-200 truncate max-w-[120px]">
                        {inspectingPair.itemA.folder}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Center: Pixel Difference Heatmap */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider block mb-1 flex items-center gap-1">
                      <Flame className="h-3 w-3" />
                      Pixel Difference Heatmap
                    </span>
                    <p className="text-[11px] text-zinc-400">
                      Red highlights indicate pixel variations between candidate copies.
                    </p>

                    <div className="aspect-square w-full mt-3 rounded-lg overflow-hidden bg-zinc-950 border border-zinc-800 flex items-center justify-center relative">
                      {isLoadingHeatmap ? (
                        <div className="flex flex-col items-center gap-2 text-xs text-zinc-500">
                          <div className="h-6 w-6 animate-spin rounded-full border-2 border-rose-500 border-t-transparent" />
                          <span>Generating Heatmap...</span>
                        </div>
                      ) : inspectingPair.heatmapUrl ? (
                        <img
                          src={inspectingPair.heatmapUrl}
                          alt="Heatmap"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="text-xs text-zinc-500">No perceptible pixel difference</span>
                      )}
                    </div>
                  </div>

                  {/* Hash Metrics Breakdown */}
                  <div className="mt-4 space-y-1 text-[11px] text-zinc-400 border-t border-zinc-800/80 pt-3">
                    <div className="flex justify-between">
                      <span>pHash Distance:</span>
                      <span className="font-mono text-zinc-200">{inspectingPair.detail.pHashDist} / 64 bits</span>
                    </div>
                    <div className="flex justify-between">
                      <span>dHash Distance:</span>
                      <span className="font-mono text-zinc-200">{inspectingPair.detail.dHashDist} / 64 bits</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Exact Bit Match:</span>
                      <span className={`font-bold ${inspectingPair.detail.isExactMatch ? 'text-emerald-400' : 'text-zinc-500'}`}>
                        {inspectingPair.detail.isExactMatch ? 'YES (100% Identical)' : 'No'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Image B */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block mb-1">
                      Candidate Copy B
                    </span>
                    <h4 className="text-xs font-bold text-white truncate" title={inspectingPair.itemB.name}>
                      {inspectingPair.itemB.name}
                    </h4>
                    <div className="aspect-square w-full mt-3 rounded-lg overflow-hidden bg-black flex items-center justify-center">
                      <img
                        src={inspectingPair.itemB.src}
                        alt="Copy B"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs text-zinc-400 border-t border-zinc-800/80 pt-3">
                    <div className="flex justify-between">
                      <span>Dimensions:</span>
                      <span className="font-mono text-zinc-200">
                        {inspectingPair.itemB.width} × {inspectingPair.itemB.height}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>File Size:</span>
                      <span className="font-mono text-zinc-200">
                        {formatBytes(inspectingPair.itemB.size)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Subfolder:</span>
                      <span className="font-mono text-zinc-200 truncate max-w-[120px]">
                        {inspectingPair.itemB.folder}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-950 px-6 py-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleSelect(inspectingPair.itemA.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                      selectedToDelete.has(inspectingPair.itemA.id)
                        ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                        : 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white'
                    }`}
                  >
                    {selectedToDelete.has(inspectingPair.itemA.id) ? 'Deselect Copy A' : 'Delete Copy A'}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSelect(inspectingPair.itemB.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                      selectedToDelete.has(inspectingPair.itemB.id)
                        ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                        : 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white'
                    }`}
                  >
                    {selectedToDelete.has(inspectingPair.itemB.id) ? 'Deselect Copy B' : 'Delete Copy B'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setInspectingPair(null)}
                  className="rounded-lg bg-zinc-800 px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
                >
                  Close Inspector
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-950 px-6 py-4">
          <div className="text-xs text-zinc-400">
            {selectedToDelete.size > 0 ? (
              <span className="text-rose-400 font-semibold">
                {selectedToDelete.size} duplicate image{selectedToDelete.size > 1 ? 's' : ''} queued for deletion ({formatBytes(reclaimedBytes)})
              </span>
            ) : (
              <span>Click items or use auto-select buttons to queue duplicates for removal</span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-medium text-zinc-400 hover:bg-zinc-900 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDeleteSelected}
              disabled={selectedToDelete.size === 0}
              className="flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-40 disabled:pointer-events-none shadow-lg shadow-rose-600/20 transition-all"
            >
              <Trash2 className="h-4 w-4" />
              Delete {selectedToDelete.size} Selected Duplicate{selectedToDelete.size > 1 ? 's' : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
