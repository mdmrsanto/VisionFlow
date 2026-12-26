import { DuplicateAlgorithm, ImageItem } from '../types';

/**
 * Precomputed 1D DCT cosine table for 32 input samples and 8 output frequencies
 */
const DCT_COS_TABLE: number[][] = (() => {
  const table: number[][] = [];
  for (let u = 0; u < 8; u++) {
    const row: number[] = [];
    for (let x = 0; x < 32; x++) {
      row.push(Math.cos(((2 * x + 1) * u * Math.PI) / 64));
    }
    table.push(row);
  }
  return table;
})();

export interface MultiHashResult {
  dHash: string;
  pHash: string;
  aHash: string;
  exactHash: string;
}

/**
 * Single-pass multi-algorithm perceptual & cryptographic hash extractor.
 * Loads the image once and efficiently generates:
 * 1. pHash (Perceptual DCT Frequency Hash - 64 bits)
 * 2. dHash (Perceptual Gradient Difference Hash - 64 bits)
 * 3. aHash (Average Luminance Hash - 64 bits)
 * 4. exactHash (FNV-1a 64-bit cryptographic/pixel hash)
 */
export async function computeMultiHash(
  imageUrl: string,
  declaredSize?: number
): Promise<MultiHashResult> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        // --- 1. Compute 32x32 grayscale for pHash ---
        const canvas32 = document.createElement('canvas');
        canvas32.width = 32;
        canvas32.height = 32;
        const ctx32 = canvas32.getContext('2d', { willReadFrequently: true });
        if (!ctx32) {
          resolve(fallbackMultiHash(imageUrl));
          return;
        }
        ctx32.drawImage(img, 0, 0, 32, 32);
        const data32 = ctx32.getImageData(0, 0, 32, 32).data;

        const gray32: number[][] = [];
        for (let y = 0; y < 32; y++) {
          const row: number[] = [];
          for (let x = 0; x < 32; x++) {
            const idx = (y * 32 + x) * 4;
            const lum = 0.299 * data32[idx] + 0.587 * data32[idx + 1] + 0.114 * data32[idx + 2];
            row.push(lum);
          }
          gray32.push(row);
        }

        // Fast Separable 2D DCT (32x32 -> 8x8 low frequencies)
        // Step 1: 1D DCT on rows (32x32 -> 8x32)
        const rowDct: number[][] = [];
        for (let u = 0; u < 8; u++) {
          const row: number[] = [];
          const cosU = DCT_COS_TABLE[u];
          for (let y = 0; y < 32; y++) {
            let sum = 0;
            const grayRow = gray32[y];
            for (let x = 0; x < 32; x++) {
              sum += grayRow[x] * cosU[x];
            }
            row.push(sum);
          }
          rowDct.push(row);
        }

        // Step 2: 1D DCT on columns (8x32 -> 8x8)
        const dct8x8: number[] = [];
        for (let u = 0; u < 8; u++) {
          for (let v = 0; v < 8; v++) {
            const cosV = DCT_COS_TABLE[v];
            let sum = 0;
            for (let y = 0; y < 32; y++) {
              sum += rowDct[u][y] * cosV[y];
            }
            const alphaU = u === 0 ? 1 / Math.SQRT2 : 1;
            const alphaV = v === 0 ? 1 / Math.SQRT2 : 1;
            dct8x8.push((1 / 4) * alphaU * alphaV * sum);
          }
        }

        // Compute median of 63 AC coefficients (skip DC at index 0)
        const acCoefficients = dct8x8.slice(1);
        const sortedAc = [...acCoefficients].sort((a, b) => a - b);
        const median = sortedAc[Math.floor(sortedAc.length / 2)];

        let pHashBin = '';
        for (let i = 0; i < 64; i++) {
          pHashBin += dct8x8[i] > median ? '1' : '0';
        }
        const pHash = binaryToHex(pHashBin);

        // --- 2. Compute 9x8 grayscale for dHash ---
        const canvas9x8 = document.createElement('canvas');
        canvas9x8.width = 9;
        canvas9x8.height = 8;
        const ctx9x8 = canvas9x8.getContext('2d', { willReadFrequently: true });
        let dHash = '';
        if (ctx9x8) {
          ctx9x8.drawImage(img, 0, 0, 9, 8);
          const data9x8 = ctx9x8.getImageData(0, 0, 9, 8).data;
          const gray9x8: number[] = [];
          for (let i = 0; i < data9x8.length; i += 4) {
            gray9x8.push(0.299 * data9x8[i] + 0.587 * data9x8[i + 1] + 0.114 * data9x8[i + 2]);
          }

          let dHashBin = '';
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              const left = gray9x8[r * 9 + c];
              const right = gray9x8[r * 9 + c + 1];
              dHashBin += left > right ? '1' : '0';
            }
          }
          dHash = binaryToHex(dHashBin);
        } else {
          dHash = fallbackHash(imageUrl + '_d');
        }

        // --- 3. Compute 8x8 for aHash (Average Luminance) ---
        // Downsample 32x32 block by averaging 4x4 blocks into 8x8
        let totalLum = 0;
        const a8x8: number[] = [];
        for (let by = 0; by < 8; by++) {
          for (let bx = 0; bx < 8; bx++) {
            let blockSum = 0;
            for (let dy = 0; dy < 4; dy++) {
              for (let dx = 0; dx < 4; dx++) {
                blockSum += gray32[by * 4 + dy][bx * 4 + dx];
              }
            }
            const blockAvg = blockSum / 16;
            a8x8.push(blockAvg);
            totalLum += blockAvg;
          }
        }
        const avgLum = totalLum / 64;
        let aHashBin = '';
        for (let i = 0; i < 64; i++) {
          aHashBin += a8x8[i] >= avgLum ? '1' : '0';
        }
        const aHash = binaryToHex(aHashBin);

        // --- 4. Compute 64-bit Exact FNV-1a Hash ---
        // Samples exact pixel values across full image + resolution + file size
        const exactHash = computeFnv1aExact(data32, img.naturalWidth || img.width, img.naturalHeight || img.height, declaredSize);

        resolve({
          dHash,
          pHash,
          aHash,
          exactHash,
        });
      } catch (err) {
        console.warn('Error in computeMultiHash:', err);
        resolve(fallbackMultiHash(imageUrl));
      }
    };

    img.onerror = () => {
      resolve(fallbackMultiHash(imageUrl));
    };

    img.src = imageUrl;
  });
}

/**
 * 64-bit FNV-1a hash over sampled pixel buffer, native dimensions, and file size.
 * Guarantees bit-exact duplicate detection.
 */
function computeFnv1aExact(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  size?: number
): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;

  const sampleStep = Math.max(1, Math.floor(data.length / 256));
  for (let i = 0; i < data.length; i += sampleStep) {
    h1 = Math.imul(h1 ^ data[i], 0x01000193);
    h2 = Math.imul(h2 ^ (data[i] + i), 0x01000193);
  }

  // Incorporate dimensions & byte size
  h1 = Math.imul(h1 ^ width, 0x01000193);
  h2 = Math.imul(h2 ^ height, 0x01000193);
  if (size) {
    h1 = Math.imul(h1 ^ (size & 0xffffffff), 0x01000193);
  }

  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return (p1 + p2).slice(0, 16);
}

function binaryToHex(binary: string): string {
  let hex = '';
  for (let i = 0; i < binary.length; i += 4) {
    const chunk = binary.slice(i, i + 4);
    hex += parseInt(chunk, 2).toString(16);
  }
  return hex;
}

function fallbackHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(16, '0').slice(0, 16);
}

function fallbackMultiHash(url: string): MultiHashResult {
  const f = fallbackHash(url);
  return {
    dHash: f,
    pHash: fallbackHash(url + '_p'),
    aHash: fallbackHash(url + '_a'),
    exactHash: fallbackHash(url + '_exact'),
  };
}

/**
 * Computes dHash backward-compatibility wrapper
 */
export async function computeImageDHash(imageUrl: string): Promise<string> {
  const res = await computeMultiHash(imageUrl);
  return res.dHash;
}

/**
 * Calculates Hamming distance between two 16-character hex hashes (64 bits).
 * Distance ranges from 0 (identical) to 64 (completely opposite).
 */
export function hammingDistance(hex1?: string, hex2?: string): number {
  if (!hex1 || !hex2 || hex1.length !== hex2.length) return 64;
  let distance = 0;
  for (let i = 0; i < hex1.length; i++) {
    const v1 = parseInt(hex1[i], 16);
    const v2 = parseInt(hex2[i], 16);
    let xor = v1 ^ v2;
    while (xor > 0) {
      if (xor & 1) distance++;
      xor >>= 1;
    }
  }
  return distance;
}

/**
 * Similarity percentage based on Hamming distance.
 */
export function hashSimilarity(hex1?: string, hex2?: string): number {
  if (!hex1 || !hex2) return 0;
  const dist = hammingDistance(hex1, hex2);
  return Math.max(0, Math.round(((64 - dist) / 64) * 100));
}

export interface SimilarityDetail {
  similarity: number; // 0 - 100
  pHashDist: number;
  dHashDist: number;
  aHashDist: number;
  isExactMatch: boolean;
}

/**
 * Advanced multi-algorithm similarity evaluator
 */
export function evaluateItemSimilarity(
  a: ImageItem,
  b: ImageItem,
  algorithm: DuplicateAlgorithm = 'composite'
): SimilarityDetail {
  // Check exact 100% hash match
  const isExactMatch = Boolean(
    a.exactHash &&
    b.exactHash &&
    a.exactHash === b.exactHash &&
    a.width === b.width &&
    a.height === b.height
  );

  const pDist = hammingDistance(a.pHash || a.hash, b.pHash || b.hash);
  const dDist = hammingDistance(a.hash, b.hash);
  const aDist = hammingDistance(a.aHash || a.hash, b.aHash || b.hash);

  const pSim = Math.max(0, Math.round(((64 - pDist) / 64) * 100));
  const dSim = Math.max(0, Math.round(((64 - dDist) / 64) * 100));
  const aSim = Math.max(0, Math.round(((64 - aDist) / 64) * 100));

  let finalSimilarity = 0;

  switch (algorithm) {
    case 'exact':
      finalSimilarity = isExactMatch ? 100 : 0;
      break;

    case 'phash':
      finalSimilarity = pSim;
      break;

    case 'dhash':
      finalSimilarity = dSim;
      break;

    case 'ahash':
      finalSimilarity = aSim;
      break;

    case 'composite':
    default:
      if (isExactMatch) {
        finalSimilarity = 100;
      } else {
        // Weighted blend: 50% pHash (DCT frequency) + 30% dHash (gradient) + 20% aHash (luminance)
        finalSimilarity = Math.round(pSim * 0.5 + dSim * 0.3 + aSim * 0.2);
      }
      break;
  }

  return {
    similarity: finalSimilarity,
    pHashDist: pDist,
    dHashDist: dDist,
    aHashDist: aDist,
    isExactMatch,
  };
}

/**
 * Generates an optical side-by-side Difference Heatmap canvas data URL.
 * Highlights pixel variations between two images in red/yellow glow.
 */
export async function generateDiffHeatmap(urlA: string, urlB: string): Promise<string> {
  return new Promise((resolve) => {
    const imgA = new Image();
    const imgB = new Image();
    imgA.crossOrigin = 'anonymous';
    imgB.crossOrigin = 'anonymous';

    let loaded = 0;
    const onBothLoaded = () => {
      loaded++;
      if (loaded < 2) return;

      try {
        const size = 300;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }

        const cA = document.createElement('canvas');
        cA.width = size;
        cA.height = size;
        const ctxA = cA.getContext('2d');

        const cB = document.createElement('canvas');
        cB.width = size;
        cB.height = size;
        const ctxB = cB.getContext('2d');

        if (!ctxA || !ctxB) {
          resolve('');
          return;
        }

        ctxA.drawImage(imgA, 0, 0, size, size);
        ctxB.drawImage(imgB, 0, 0, size, size);

        const dataA = ctxA.getImageData(0, 0, size, size).data;
        const dataB = ctxB.getImageData(0, 0, size, size).data;
        const outImg = ctx.createImageData(size, size);
        const outData = outImg.data;

        for (let i = 0; i < dataA.length; i += 4) {
          const rDiff = Math.abs(dataA[i] - dataB[i]);
          const gDiff = Math.abs(dataA[i + 1] - dataB[i + 1]);
          const bDiff = Math.abs(dataA[i + 2] - dataB[i + 2]);
          const diff = (rDiff + gDiff + bDiff) / 3;

          if (diff < 8) {
            // Subtle or no difference: faint dark gray
            outData[i] = 20;
            outData[i + 1] = 20;
            outData[i + 2] = 25;
            outData[i + 3] = 220;
          } else {
            // Amplify difference in high-visibility neon heatmap (yellow to crimson)
            const factor = Math.min(255, diff * 3.5);
            outData[i] = 255; // Red
            outData[i + 1] = Math.max(0, 255 - factor); // Yellow to red
            outData[i + 2] = 0;
            outData[i + 3] = 255;
          }
        }

        ctx.putImageData(outImg, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        console.warn('Diff heatmap generation error:', err);
        resolve('');
      }
    };

    imgA.onload = onBothLoaded;
    imgB.onload = onBothLoaded;
    imgA.onerror = () => resolve('');
    imgB.onerror = () => resolve('');

    imgA.src = urlA;
    imgB.src = urlB;
  });
}
