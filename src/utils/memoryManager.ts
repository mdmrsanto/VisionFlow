import { ImageItem } from '../types';

/**
 * ImageMemoryManager manages client-side memory footprint,
 * ensuring image decodes, textures, and buffers remain strictly within
 * the user-specified RAM budget (100 MB to 500 MB).
 */
class ImageMemoryManager {
  private loadedEntries = new Map<string, { bytes: number; lastUsed: number }>();
  private currentBytes = 0;

  /**
   * Estimates decoded pixel texture memory in bytes for an image:
   * (width * height * 4 bytes per pixel) + raw file size buffer estimate.
   */
  public estimateImageMemory(item: ImageItem, isThumbnail = false): number {
    if (isThumbnail) {
      // 360x360 thumbnail takes ~518 KB uncompressed in memory
      return 360 * 360 * 4;
    }
    const w = item.width || 1920;
    const h = item.height || 1080;
    // Decoded bitmap buffer in memory + file buffer
    const decodedBytes = w * h * 4;
    return decodedBytes + (item.size || 500 * 1024);
  }

  /**
   * Registers that an image's high-res asset has been loaded into memory.
   */
  public register(id: string, bytes: number): void {
    if (this.loadedEntries.has(id)) {
      const prev = this.loadedEntries.get(id)!;
      this.currentBytes -= prev.bytes;
    }
    this.loadedEntries.set(id, { bytes, lastUsed: Date.now() });
    this.currentBytes += bytes;
  }

  /**
   * Updates last-used timestamp for an active image (LRU tracking).
   */
  public touch(id: string): void {
    const entry = this.loadedEntries.get(id);
    if (entry) {
      entry.lastUsed = Date.now();
    }
  }

  /**
   * Unregisters an image when it is unloaded from the DOM or evicted.
   */
  public unregister(id: string): void {
    const entry = this.loadedEntries.get(id);
    if (entry) {
      this.currentBytes = Math.max(0, this.currentBytes - entry.bytes);
      this.loadedEntries.delete(id);
    }
  }

  /**
   * Checks if adding the specified bytes would exceed the user-defined RAM budget.
   */
  public isWithinBudget(additionalBytes: number, maxBudgetMb = 250): boolean {
    const maxBytes = maxBudgetMb * 1024 * 1024;
    return this.currentBytes + additionalBytes <= maxBytes;
  }

  /**
   * Prunes least recently used images to bring memory consumption below the budget.
   * Returns the list of image IDs that should be unloaded.
   */
  public pruneToBudget(maxBudgetMb = 250): string[] {
    const maxBytes = maxBudgetMb * 1024 * 1024;
    if (this.currentBytes <= maxBytes) return [];

    // Sort entries by oldest lastUsed (LRU)
    const sorted = Array.from(this.loadedEntries.entries()).sort(
      (a, b) => a[1].lastUsed - b[1].lastUsed
    );

    const evictedIds: string[] = [];
    for (const [id, entry] of sorted) {
      if (this.currentBytes <= maxBytes) break;
      this.currentBytes -= entry.bytes;
      this.loadedEntries.delete(id);
      evictedIds.push(id);
    }

    return evictedIds;
  }

  /**
   * Current estimated RAM usage in Megabytes.
   */
  public getCurrentUsageMb(): number {
    return Math.round((this.currentBytes / (1024 * 1024)) * 10) / 10;
  }

  /**
   * Clears all tracking state.
   */
  public clear(): void {
    this.loadedEntries.clear();
    this.currentBytes = 0;
  }
}

export const memoryManager = new ImageMemoryManager();
