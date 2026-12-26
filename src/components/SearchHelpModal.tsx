import React, { useState } from 'react';
import {
  X,
  Search,
  Sparkles,
  HelpCircle,
  Code,
  Folder,
  HardDrive,
  Tag,
  Star,
  EyeOff,
  Copy,
  Check,
  Play,
  Layers,
  SlidersHorizontal,
} from 'lucide-react';

interface SearchHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyQuery: (query: string) => void;
}

export const SearchHelpModal: React.FC<SearchHelpModalProps> = ({
  isOpen,
  onClose,
  onApplyQuery,
}) => {
  const [copiedExample, setCopiedExample] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedExample(text);
    setTimeout(() => setCopiedExample(null), 2000);
  };

  const handleTry = (query: string) => {
    onApplyQuery(query);
    onClose();
  };

  const interactiveExamples = [
    {
      title: 'High-Rated Static Images (Excluding Viewed)',
      query: '(format:png OR format:jpg) -viewed rating:>=4',
      desc: 'Finds top-rated PNG or JPG images that you have not viewed yet.',
    },
    {
      title: 'Artist or Character Match (Excluding Favorites)',
      query: 'artist:wlop OR char:miku -fav',
      desc: 'Matches artist "wlop" or character "miku", excluding favorite images.',
    },
    {
      title: 'Exclusive XOR (Either Animated OR GIF, Not Both)',
      query: 'path:wallpapers animated XOR format:gif',
      desc: 'Finds wallpapers that are either animated webp/mp4 or GIF, but not both.',
    },
    {
      title: 'NAND Condition (Anything Except PNG Favorites)',
      query: 'format:png NAND fav',
      desc: 'Matches everything except images that are both PNG and favorite at the same time.',
    },
    {
      title: 'XNOR Equivalence (Both or Neither)',
      query: 'viewed XNOR fav',
      desc: 'Matches images that are both viewed AND favorite, or neither viewed nor favorite.',
    },
    {
      title: 'Regex Filename Search',
      query: 'name:/^DSC_\\d{4}/ -viewed',
      desc: 'Matches camera filenames starting with DSC_ followed by 4 digits.',
    },
    {
      title: 'Exact Literal Quoted Search',
      query: '"full moon night" -folder:archive',
      desc: 'Searches for the exact phrase "full moon night" outside the archive folder.',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[88vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white tracking-wide flex items-center gap-2">
                <span>Search & Query Syntax Guide</span>
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  Vault-Scoped
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Master boolean queries, regex patterns, namespaces, and exclusion operators.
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

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar text-xs">
          {/* Quick Notice: Non-Technical Friendly */}
          <div className="p-3.5 rounded-xl bg-sky-950/40 border border-sky-500/30 flex items-start gap-3">
            <Sparkles className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-sky-200">No Technical Knowledge Required!</div>
              <div className="text-slate-300 text-[11px] leading-relaxed">
                You can search simply by typing words separated by spaces (e.g.{' '}
                <code className="text-sky-300 bg-sky-900/40 px-1 py-0.5 rounded">anime -viewed</code>
                ). The space automatically acts as <code className="text-sky-300">AND</code>, and the minus sign{' '}
                <code className="text-sky-300">-</code> automatically excludes anything after it.
              </div>
            </div>
          </div>

          {/* Section 1: Namespaces & Prefixes */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 text-slate-300">
              <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
              <span>1. Prefixes & Namespaces</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1">
                <div className="font-mono font-semibold text-cyan-300 text-xs">path: / filepath:</div>
                <div className="text-slate-300 text-[11px]">
                  Matches file paths or subfolders. Supports <code className="text-amber-300">+path:</code> (include) and{' '}
                  <code className="text-rose-300">-path:</code> (exclude).
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  Example: <span className="text-slate-200">path:wallpapers/anime</span> or <span className="text-slate-200">-path:temp</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1">
                <div className="font-mono font-semibold text-cyan-300 text-xs">folder: / dir:</div>
                <div className="text-slate-300 text-[11px]">
                  Matches folder name or relative path. Supports <code className="text-amber-300">+folder:</code> and{' '}
                  <code className="text-rose-300">-folder:</code>.
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  Example: <span className="text-slate-200">folder:renders</span> or <span className="text-slate-200">-folder:memes</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1">
                <div className="font-mono font-semibold text-cyan-300 text-xs">tag: / t:</div>
                <div className="text-slate-300 text-[11px]">
                  Matches image tag names. Supports <code className="text-amber-300">+tag:</code> and{' '}
                  <code className="text-rose-300">-tag:</code>.
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  Example: <span className="text-slate-200">tag:landscape</span> or <span className="text-slate-200">-tag:ai_generated</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1">
                <div className="font-mono font-semibold text-cyan-300 text-xs">artist: / char: / series: / meta:</div>
                <div className="text-slate-300 text-[11px]">
                  Booru category-specific tag matching.
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  Example: <span className="text-slate-200">artist:wlop</span>, <span className="text-slate-200">char:miku</span>, <span className="text-slate-200">series:touhou</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1">
                <div className="font-mono font-semibold text-cyan-300 text-xs">viewed / -viewed</div>
                <div className="text-slate-300 text-[11px]">
                  Filter or exclude recently viewed images in the active vault. Also accepts{' '}
                  <code className="text-slate-300">recent</code>, <code className="text-slate-300">-recent</code>,{' '}
                  <code className="text-slate-300">-seen</code>.
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  Example: <span className="text-slate-200">kl -viewed</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1">
                <div className="font-mono font-semibold text-cyan-300 text-xs">fav / -fav</div>
                <div className="text-slate-300 text-[11px]">
                  Filter by favorites (<code className="text-amber-300">+fav</code>) or exclude favorites (<code className="text-rose-300">-fav</code>).
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  Example: <span className="text-slate-200">format:png +fav</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1">
                <div className="font-mono font-semibold text-cyan-300 text-xs">format: / ext:</div>
                <div className="text-slate-300 text-[11px]">
                  Matches file extension: png, jpg, gif, webp, mp4, etc.
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  Example: <span className="text-slate-200">format:png</span> or <span className="text-slate-200">-format:gif</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1">
                <div className="font-mono font-semibold text-cyan-300 text-xs">rating:</div>
                <div className="text-slate-300 text-[11px]">
                  Filter by star rating: <code className="text-slate-200">&gt;=4</code>, <code className="text-slate-200">&gt;3</code>, <code className="text-slate-200">5</code>, <code className="text-slate-200">&lt;=2</code>, <code className="text-slate-200">0</code>.
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  Example: <span className="text-slate-200">rating:&gt;=4</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Regex vs. Quotes */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 text-slate-300">
              <Code className="w-4 h-4 text-emerald-400" />
              <span>2. Plain Text as Regex vs. Exact Quotes</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold text-[11px]">
                    Plain Text = Regex
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Plain unquoted words support regular expressions! You can use wildcards (<code className="text-emerald-300">.*</code>), digit matchers (<code className="text-emerald-300">\d+</code>), alternation (<code className="text-emerald-300">cat|dog</code>), or line anchors (<code className="text-emerald-300">^DSC</code>).
                </p>
                <div className="font-mono text-[11px] text-slate-400 bg-slate-900 p-2 rounded-lg border border-slate-800">
                  Example: <span className="text-emerald-300">DSC_\d+</span> or <span className="text-emerald-300">^render_0[1-5]</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono font-bold text-[11px]">
                    "Quotes" = Exact Search
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Wrapping words in quotation marks (<code className="text-amber-300">"..."</code>) forces strictly literal exact string search without evaluating any regex special characters.
                </p>
                <div className="font-mono text-[11px] text-slate-400 bg-slate-900 p-2 rounded-lg border border-slate-800">
                  Example: <span className="text-amber-300">"full moon night"</span> or <span className="text-amber-300">"DSC_[01]"</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Complete Boolean Logic */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 text-slate-300">
              <Sparkles className="w-4 h-4 text-purple-400" />
              <span>3. Full Boolean Logic Suite</span>
            </h3>

            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800/60 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Operator</th>
                    <th className="py-2 px-3 font-semibold">Plain-English Meaning</th>
                    <th className="py-2 px-3 font-semibold">Example</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  <tr>
                    <td className="py-2 px-3 text-sky-400 font-bold">AND</td>
                    <td className="py-2 px-3 text-slate-300 font-sans">Matches when BOTH are true</td>
                    <td className="py-2 px-3 text-slate-400">format:png AND fav</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-violet-400 font-bold">OR</td>
                    <td className="py-2 px-3 text-slate-300 font-sans">Matches when EITHER or both are true</td>
                    <td className="py-2 px-3 text-slate-400">artist:wlop OR char:miku</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-rose-400 font-bold">NOT / -</td>
                    <td className="py-2 px-3 text-slate-300 font-sans">Inverts condition / excludes match</td>
                    <td className="py-2 px-3 text-slate-400">-viewed or NOT fav</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-amber-400 font-bold">XOR</td>
                    <td className="py-2 px-3 text-slate-300 font-sans">Matches either A or B, but NOT both</td>
                    <td className="py-2 px-3 text-slate-400">tag:cat XOR tag:dog</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-emerald-400 font-bold">NAND</td>
                    <td className="py-2 px-3 text-slate-300 font-sans">Matches everything EXCEPT when both are true</td>
                    <td className="py-2 px-3 text-slate-400">format:png NAND fav</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-fuchsia-400 font-bold">XNOR</td>
                    <td className="py-2 px-3 text-slate-300 font-sans">Matches when both are true OR neither is true</td>
                    <td className="py-2 px-3 text-slate-400">viewed XNOR fav</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-slate-300 font-bold">( ... )</td>
                    <td className="py-2 px-3 text-slate-300 font-sans">Groups terms for nested precedence</td>
                    <td className="py-2 px-3 text-slate-400">(format:png OR format:jpg) -viewed</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 4: Interactive Examples */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 text-slate-300">
              <Play className="w-4 h-4 text-sky-400" />
              <span>4. Interactive Click-to-Try Queries</span>
            </h3>

            <div className="space-y-2">
              {interactiveExamples.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 hover:bg-slate-800/60 border border-slate-800 transition-colors group"
                >
                  <div className="min-w-0 flex-1 mr-3">
                    <div className="font-semibold text-slate-200 text-xs group-hover:text-white">
                      {item.title}
                    </div>
                    <div className="font-mono text-sky-400 text-[11px] truncate mt-0.5">
                      {item.query}
                    </div>
                    <div className="text-slate-400 text-[10px] mt-0.5">{item.desc}</div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleCopy(item.query)}
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-700/60 rounded-lg transition-colors"
                      title="Copy query to clipboard"
                    >
                      {copiedExample === item.query ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      onClick={() => handleTry(item.query)}
                      className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-sky-600/30 hover:bg-sky-500 text-sky-300 hover:text-white border border-sky-500/40 transition-colors"
                      title="Insert into search bar and view results"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Try</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
          <div>
            Tip: Press <kbd className="px-1.5 py-0.5 rounded bg-slate-800 font-mono text-slate-300">Ctrl + S</kbd> anywhere to focus the search bar.
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-white transition-colors"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
};
