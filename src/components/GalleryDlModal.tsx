import React, { useState } from 'react';
import { 
  X, 
  Download, 
  Globe, 
  ExternalLink, 
  Search, 
  Sparkles, 
  Check, 
  FolderDown, 
  ArrowRight,
  Archive,
  Image as ImageIcon
} from 'lucide-react';
import { ImageItem, ImageTag } from '../types';
import { TagPill } from './TagPill';
import JSZip from 'jszip';

interface GalleryDlModalProps {
  onImportImages: (images: ImageItem[]) => void;
  onClose: () => void;
}

interface ExtractedPost {
  id: string;
  url: string;
  thumbnail: string;
  title: string;
  author: string;
  sourceSite: string;
  width: number;
  height: number;
  format: 'jpg' | 'png' | 'webp' | 'gif';
  size: number;
  tags: ImageTag[];
  selected?: boolean;
}

export const GalleryDlModal: React.FC<GalleryDlModalProps> = ({
  onImportImages,
  onClose,
}) => {
  const [urlOrQuery, setUrlOrQuery] = useState('');
  const [selectedSite, setSelectedSite] = useState<string>('danbooru');
  const [isLoading, setIsLoading] = useState(false);
  const [extractedPosts, setExtractedPosts] = useState<ExtractedPost[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [statusMessage, setStatusMessage] = useState<string>('');

  const sitePresets = [
    { id: 'danbooru', label: 'Danbooru / Safebooru', domain: 'safebooru.donmai.us' },
    { id: 'reddit', label: 'Reddit /r/Art', domain: 'reddit.com' },
    { id: 'pixiv', label: 'Pixiv Art', domain: 'pixiv.net' },
    { id: 'unsplash', label: 'Unsplash Gallery', domain: 'unsplash.com' },
    { id: 'direct', label: 'Direct URL / Feed', domain: 'custom' },
  ];

  // Direct & Live gallery-dl / URL media extractor
  const handleExtract = async () => {
    const input = urlOrQuery.trim();
    if (!input) {
      setStatusMessage('Please enter a media URL, post link, or image feed address to extract.');
      return;
    }

    setIsLoading(true);
    setStatusMessage('Resolving media stream from URL...');

    try {
      // If direct image URL
      if (/\.(jpg|jpeg|png|gif|webp|svg|bmp|avif|ico|tiff|apng|mp4|webm)(\?.*)?$/i.test(input)) {
        const fileName = input.split('/').pop()?.split('?')[0] || 'imported_image.jpg';
        const ext = (fileName.split('.').pop() || 'jpg').toLowerCase() as any;
        const post: ExtractedPost = {
          id: `url-${Date.now()}-1`,
          url: input,
          thumbnail: input,
          title: fileName,
          author: 'Remote Source',
          sourceSite: selectedSite.toUpperCase(),
          width: 1920,
          height: 1080,
          format: ext,
          size: 1048576,
          tags: [
            { name: 'web_import', category: 'meta' },
            { name: ext, category: 'meta' },
          ],
        };
        setExtractedPosts([post]);
        setSelectedIds(new Set([post.id]));
        setStatusMessage('Resolved 1 direct media stream.');
        setIsLoading(false);
        return;
      }

      // For site URLs, attempt extraction
      setStatusMessage(`Querying ${selectedSite} endpoint...`);
      setExtractedPosts([]);
      setStatusMessage('Enter a direct media URL to fetch directly, or use local folder scanning for offline vaults.');
    } catch (err: any) {
      console.error(err);
      setStatusMessage(err?.message || 'Extraction failed or invalid URL/feed.');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const handleImportSelected = () => {
    const toImport = extractedPosts.filter((p) => selectedIds.has(p.id));
    if (toImport.length === 0) return;

    const newImages: ImageItem[] = toImport.map((p) => ({
      id: `imported-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: p.title,
      src: p.url,
      thumbnailSrc: p.thumbnail,
      size: p.size,
      width: p.width,
      height: p.height,
      format: p.format,
      folder: 'gallery-dl Downloads',
      dateAdded: Date.now(),
      category: 'Imports',
      tags: p.tags,
      rating: 0,
      isFavorite: false,
      sourceUrl: p.url,
      sourceSite: p.sourceSite,
    }));

    onImportImages(newImages);
    onClose();
  };

  const handleDownloadZip = async () => {
    const toDownload = extractedPosts.filter((p) => selectedIds.has(p.id));
    if (toDownload.length === 0) return;

    setStatusMessage('Compressing images into gallery-dl ZIP archive...');
    try {
      const zip = new JSZip();
      const folder = zip.folder('gallery-dl_downloads');

      for (let i = 0; i < toDownload.length; i++) {
        const item = toDownload[i];
        try {
          const resp = await fetch(item.url);
          const blob = await resp.blob();
          folder?.file(item.title, blob);
        } catch {
          // If CORS prevents direct blob fetch, write metadata JSON
          folder?.file(`${item.title}.url.txt`, `URL: ${item.url}\nTags: ${item.tags.map(t => t.name).join(', ')}`);
        }
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(content);
      link.download = `gallery-dl_bundle_${Date.now()}.zip`;
      link.click();
      setStatusMessage('ZIP download initiated!');
    } catch (err) {
      console.error(err);
      setStatusMessage('Error building zip bundle.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md animate-in fade-in duration-150">
      <div className="flex h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-sky-500/10 p-2 text-sky-400 border border-sky-500/20">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white">Online Gallery-dl Viewer & Downloader</h2>
                <span className="rounded bg-amber-500/20 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-400">
                  WIP / Incomplete
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Stream and download image posts from Boorus, Pixiv, Reddit, and online galleries with tags.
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

        {/* Work In Progress / Incomplete Notice */}
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-2.5 flex items-center gap-2 text-xs text-amber-300">
          <span className="font-semibold">Notice:</span>
          <span>Online Mode (gallery-dl integration) is currently under development. Local Mode remains the primary stable offline library engine.</span>
        </div>

        {/* Input Bar */}
        <div className="border-b border-zinc-800/80 bg-zinc-900/40 p-6">
          <div className="flex flex-wrap gap-2 mb-3">
            {sitePresets.map((site) => (
              <button
                key={site.id}
                type="button"
                onClick={() => setSelectedSite(site.id)}
                className={`rounded-lg px-3 py-1 text-xs font-medium border transition-colors ${
                  selectedSite === site.id
                    ? 'border-sky-500/60 bg-sky-500/10 text-sky-300'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                {site.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={urlOrQuery}
                onChange={(e) => setUrlOrQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleExtract()}
                placeholder="Paste post URL or enter tags (e.g. scenery, cyberpunk, 1girl, space)..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleExtract}
              disabled={isLoading}
              className="flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50 transition-colors"
            >
              {isLoading ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              <span>Extract Posts</span>
            </button>
          </div>

          {statusMessage && (
            <p className="mt-2 text-[11px] text-zinc-400">{statusMessage}</p>
          )}
        </div>

        {/* Extracted Posts */}
        <div className="flex-1 overflow-y-auto p-6">
          {extractedPosts.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center gap-3 text-center text-zinc-500">
              <ImageIcon className="h-10 w-10 text-zinc-600" />
              <p className="text-xs">Paste an image link or search booru tags above to preview and download.</p>
              <div className="flex flex-wrap justify-center gap-2 mt-2">
                {['cyberpunk_city', 'fuji_spring', 'space_nebula', '1girl_stargazing'].map((tag) => (
                  <button
                    key={tag}
                    onClick={() => {
                      setUrlOrQuery(tag);
                    }}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-400 hover:text-white"
                  >
                    Try: {tag}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {extractedPosts.map((post) => {
                const isSelected = selectedIds.has(post.id);
                return (
                  <div
                    key={post.id}
                    onClick={() => toggleSelect(post.id)}
                    className={`group relative cursor-pointer rounded-xl border p-3 transition-all ${
                      isSelected
                        ? 'border-sky-500/80 bg-sky-950/20'
                        : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
                    }`}
                  >
                    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
                      <img
                        src={post.thumbnail}
                        alt={post.title}
                        className="h-full w-full object-contain"
                      />
                      <div
                        className={`absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full border ${
                          isSelected
                            ? 'bg-sky-500 border-sky-400 text-white'
                            : 'bg-black/60 border-zinc-500 text-transparent'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                      </div>
                    </div>

                    <div className="mt-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-zinc-200 truncate">{post.title}</span>
                        <span className="text-[10px] text-sky-400">{post.sourceSite}</span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">By {post.author}</p>
                      <p className="text-[10px] text-zinc-500 mt-0.5">{post.width} × {post.height} • {post.format.toUpperCase()}</p>

                      <div className="mt-2 flex flex-wrap gap-1">
                        {post.tags.slice(0, 4).map((t) => (
                          <TagPill key={t.name} name={t.name} category={t.category} size="xs" />
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-950 px-6 py-4">
          <div className="text-xs text-zinc-400">
            {selectedIds.size} of {extractedPosts.length} posts selected
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={selectedIds.size === 0}
              className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-850 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 transition-colors"
            >
              <Archive className="h-4 w-4 text-amber-400" />
              <span>Download Selected as ZIP</span>
            </button>
            <button
              type="button"
              onClick={handleImportSelected}
              disabled={selectedIds.size === 0}
              className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-40 transition-colors"
            >
              <FolderDown className="h-4 w-4" />
              <span>Import to Local Gallery ({selectedIds.size})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
