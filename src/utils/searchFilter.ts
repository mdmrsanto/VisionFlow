import { CustomTagCategory, ImageItem } from '../types';

/**
 * Token definition for the Boolean Query Parser
 */
export type OperatorType = 'AND' | 'OR' | 'NOT' | 'XOR' | 'NAND' | 'XNOR' | '(' | ')';

export interface QueryTerm {
  raw: string;
  isNegated: boolean; // e.g. -term or -tag:cat
  isExact: boolean;   // enclosed in quotes "..." or '...'
  prefix?: string;    // e.g. 'tag', 'cat', 'folder', 'path', 'file', 'format', 'rating', 'fav', 'viewed', 'aspect', 'animated'
  value: string;      // value after prefix, unquoted
}

export type OpToken = { type: 'op'; value: OperatorType };

export type ASTToken =
  | OpToken
  | { type: 'term'; term: QueryTerm };

/**
 * Safe RegExp constructor that falls back to substring matching if syntax is invalid
 */
function safeRegexTest(pattern: string, text: string): boolean {
  try {
    const rx = new RegExp(pattern, 'i');
    return rx.test(text);
  } catch {
    return text.toLowerCase().includes(pattern.toLowerCase());
  }
}

/**
 * Tokenizes raw query string into stream of query tokens and boolean operators.
 * Handles:
 * - Quoted phrases ("...", '...')
 * - Parentheses ( ... )
 * - Operators: AND, OR, NOT, XOR, NAND, XNOR, !
 * - Prefixes: + (inclusion), - (negation)
 * - Namespaces: path:, filepath:, folder:, dir:, file:, name:, tag:, cat:, category:,
 *               artist:, char:, character:, series:, copyright:, meta:, fav:, viewed:,
 *               format:, ext:, rating:, aspect:, animated
 */
export function tokenizeQuery(query: string): ASTToken[] {
  const raw = query.trim();
  if (!raw) return [];

  const rawTokens: string[] = [];
  // Regex to match quoted strings, parentheses, or non-whitespace chunks
  const regex = /(-?)"([^"]*)"|(-?)'([^']*)'|([()!])|(\S+)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match[2] !== undefined) {
      // Quoted with double quotes
      const neg = match[1] === '-' ? '-' : '';
      rawTokens.push(`${neg}"${match[2]}"`);
    } else if (match[4] !== undefined) {
      // Quoted with single quotes
      const neg = match[3] === '-' ? '-' : '';
      rawTokens.push(`${neg}'${match[4]}'`);
    } else if (match[5] !== undefined) {
      // Parenthesis or !
      rawTokens.push(match[5]);
    } else if (match[6] !== undefined) {
      rawTokens.push(match[6]);
    }
  }

  const tokens: ASTToken[] = [];

  for (let i = 0; i < rawTokens.length; i++) {
    const t = rawTokens[i];
    const upper = t.toUpperCase();

    // Check for explicit boolean operators
    if (upper === 'AND') {
      tokens.push({ type: 'op', value: 'AND' });
    } else if (upper === 'OR') {
      tokens.push({ type: 'op', value: 'OR' });
    } else if (upper === 'XOR') {
      tokens.push({ type: 'op', value: 'XOR' });
    } else if (upper === 'NAND') {
      tokens.push({ type: 'op', value: 'NAND' });
    } else if (upper === 'XNOR') {
      tokens.push({ type: 'op', value: 'XNOR' });
    } else if (upper === 'NOT' || t === '!') {
      tokens.push({ type: 'op', value: 'NOT' });
    } else if (t === '(') {
      tokens.push({ type: 'op', value: '(' });
    } else if (t === ')') {
      tokens.push({ type: 'op', value: ')' });
    } else {
      // Query term (operand)
      let termStr = t;
      let isNegated = false;

      // Handle leading negation '-' or inclusion '+'
      if (termStr.startsWith('-') && termStr.length > 1) {
        isNegated = true;
        termStr = termStr.slice(1);
      } else if (termStr.startsWith('+') && termStr.length > 1) {
        termStr = termStr.slice(1);
      }

      // Check if quoted
      let isExact = false;
      if (
        (termStr.startsWith('"') && termStr.endsWith('"')) ||
        (termStr.startsWith("'") && termStr.endsWith("'"))
      ) {
        isExact = true;
        termStr = termStr.slice(1, -1);
      }

      // Check for prefix: value
      let prefix: string | undefined;
      let value = termStr;

      const colonIdx = termStr.indexOf(':');
      if (colonIdx > 0) {
        const potentialPrefix = termStr.slice(0, colonIdx).toLowerCase();
        const KNOWN_PREFIXES = new Set([
          'path',
          'filepath',
          'folder',
          'dir',
          'file',
          'filename',
          'name',
          'tag',
          't',
          'tags',
          'cat',
          'category',
          'artist',
          'char',
          'character',
          'series',
          'copyright',
          'meta',
          'fav',
          'favorite',
          'viewed',
          'recent',
          'seen',
          'history',
          'format',
          'ext',
          'type',
          'rating',
          'r',
          'aspect',
          'animated',
          'mediatype',
        ]);

        if (KNOWN_PREFIXES.has(potentialPrefix)) {
          prefix = potentialPrefix;
          value = termStr.slice(colonIdx + 1);

          // Value inside prefix might itself be quoted e.g. path:"sub folder"
          if (
            (value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))
          ) {
            isExact = true;
            value = value.slice(1, -1);
          }
        }
      }

      tokens.push({
        type: 'term',
        term: {
          raw: t,
          isNegated,
          isExact,
          prefix,
          value,
        },
      });
    }
  }

  // Insert implicit AND operators between adjacent operands or parenthesized groups
  const normalized: ASTToken[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const cur = tokens[i];
    const prev = i > 0 ? tokens[i - 1] : null;

    if (prev) {
      const prevIsOperandOrClose =
        prev.type === 'term' || (prev.type === 'op' && prev.value === ')');
      const curIsOperandOrOpenOrNot =
        cur.type === 'term' ||
        (cur.type === 'op' && (cur.value === '(' || cur.value === 'NOT'));

      if (prevIsOperandOrClose && curIsOperandOrOpenOrNot) {
        normalized.push({ type: 'op', value: 'AND' });
      }
    }
    normalized.push(cur);
  }

  return normalized;
}

/**
 * Operator Precedence & Associativity
 */
const OP_PRECEDENCE: Record<OperatorType, number> = {
  NOT: 5,
  AND: 4,
  NAND: 4,
  OR: 3,
  XOR: 3,
  XNOR: 3,
  '(': 0,
  ')': 0,
};

/**
 * Shunting-Yard Algorithm to convert infix ASTTokens to Reverse Polish Notation (RPN)
 */
export function parseToRPN(tokens: ASTToken[]): ASTToken[] {
  const outputQueue: ASTToken[] = [];
  const operatorStack: OpToken[] = [];

  for (const token of tokens) {
    if (token.type === 'term') {
      outputQueue.push(token);
    } else if (token.type === 'op') {
      const op = token.value;

      if (op === '(') {
        operatorStack.push(token);
      } else if (op === ')') {
        while (
          operatorStack.length > 0 &&
          operatorStack[operatorStack.length - 1].value !== '('
        ) {
          outputQueue.push(operatorStack.pop()!);
        }
        if (
          operatorStack.length > 0 &&
          operatorStack[operatorStack.length - 1].value === '('
        ) {
          operatorStack.pop(); // remove '('
        }
      } else {
        // Operator
        const prec = OP_PRECEDENCE[op] || 0;
        const isRightAssoc = op === 'NOT';

        while (operatorStack.length > 0) {
          const topOp = operatorStack[operatorStack.length - 1].value;
          if (topOp === '(') break;

          const topPrec = OP_PRECEDENCE[topOp] || 0;
          if ((!isRightAssoc && topPrec >= prec) || (isRightAssoc && topPrec > prec)) {
            outputQueue.push(operatorStack.pop()!);
          } else {
            break;
          }
        }
        operatorStack.push(token);
      }
    }
  }

  while (operatorStack.length > 0) {
    const popped = operatorStack.pop()!;
    if (popped.value !== '(' && popped.value !== ')') {
      outputQueue.push(popped);
    }
  }

  return outputQueue;
}

/**
 * Evaluates whether an image matches a single QueryTerm
 */
export function evaluateQueryTerm(img: ImageItem, term: QueryTerm): boolean {
  const { prefix, value, isExact } = term;
  const rawVal = value.trim();
  const lowerVal = rawVal.toLowerCase();

  let matches = false;

  // 1. File Path Search: path:, filepath:
  if (prefix === 'path' || prefix === 'filepath') {
    const fullPath = `${img.vaultRootPath || ''}/${img.relativePath || img.name}`.replace(/\/+/g, '/');
    const relPath = img.relativePath || img.name || '';
    const folder = img.folder || '';
    const src = img.src || '';

    if (isExact) {
      matches =
        fullPath.toLowerCase().includes(lowerVal) ||
        relPath.toLowerCase().includes(lowerVal) ||
        folder.toLowerCase().includes(lowerVal) ||
        src.toLowerCase().includes(lowerVal);
    } else {
      matches =
        safeRegexTest(rawVal, fullPath) ||
        safeRegexTest(rawVal, relPath) ||
        safeRegexTest(rawVal, folder) ||
        safeRegexTest(rawVal, src);
    }
  }

  // 2. Folder Search: folder:, dir:
  else if (prefix === 'folder' || prefix === 'dir') {
    const folder = img.folder || '';
    const relPath = img.relativePath || '';
    if (isExact) {
      matches =
        folder.toLowerCase().includes(lowerVal) || relPath.toLowerCase().includes(lowerVal);
    } else {
      matches = safeRegexTest(rawVal, folder) || safeRegexTest(rawVal, relPath);
    }
  }

  // 3. File Name Search: file:, filename:, name:
  else if (prefix === 'file' || prefix === 'filename' || prefix === 'name') {
    const name = img.name || '';
    if (isExact) {
      matches = name.toLowerCase().includes(lowerVal);
    } else {
      matches = safeRegexTest(rawVal, name);
    }
  }

  // 4. Tag Search: tag:, t:, tags:
  else if (prefix === 'tag' || prefix === 't' || prefix === 'tags') {
    const tags = img.tags || [];
    if (isExact) {
      matches = tags.some((t) => t.name.toLowerCase() === lowerVal);
    } else {
      matches = tags.some((t) => safeRegexTest(rawVal, t.name));
    }
  }

  // 5. Category Search: cat:, category:
  else if (prefix === 'cat' || prefix === 'category') {
    // Check if category is a Booru category or image collection category
    const imgCat = img.category || '';
    const tags = img.tags || [];

    // Check if it's a sub-namespace e.g. cat:artist:wlop
    const subColon = rawVal.indexOf(':');
    if (subColon > 0) {
      const subCat = rawVal.slice(0, subColon).toLowerCase();
      const subVal = rawVal.slice(subColon + 1);
      matches = tags.some(
        (t) =>
          (t.category || 'general').toLowerCase() === subCat &&
          (isExact ? t.name.toLowerCase() === subVal.toLowerCase() : safeRegexTest(subVal, t.name))
      );
    } else {
      // Matches tag category OR image category
      const matchesImgCat = isExact
        ? imgCat.toLowerCase() === lowerVal
        : safeRegexTest(rawVal, imgCat);
      const matchesTagCat = tags.some((t) => (t.category || 'general').toLowerCase() === lowerVal);
      matches = matchesImgCat || matchesTagCat;
    }
  }

  // 6. Direct Booru Category Namespaces: artist:, char:, character:, series:, copyright:, meta:
  else if (prefix === 'artist') {
    matches = (img.tags || []).some(
      (t) =>
        t.category === 'artist' &&
        (isExact ? t.name.toLowerCase() === lowerVal : safeRegexTest(rawVal, t.name))
    );
  } else if (prefix === 'char' || prefix === 'character') {
    matches = (img.tags || []).some(
      (t) =>
        t.category === 'character' &&
        (isExact ? t.name.toLowerCase() === lowerVal : safeRegexTest(rawVal, t.name))
    );
  } else if (prefix === 'series' || prefix === 'copyright') {
    matches = (img.tags || []).some(
      (t) =>
        t.category === 'copyright' &&
        (isExact ? t.name.toLowerCase() === lowerVal : safeRegexTest(rawVal, t.name))
    );
  } else if (prefix === 'meta') {
    matches = (img.tags || []).some(
      (t) =>
        t.category === 'meta' &&
        (isExact ? t.name.toLowerCase() === lowerVal : safeRegexTest(rawVal, t.name))
    );
  }

  // 7. Favorite Filter: fav, favorite, fav:true, fav:false
  else if (
    prefix === 'fav' ||
    prefix === 'favorite' ||
    lowerVal === 'fav' ||
    lowerVal === 'favorite' ||
    lowerVal === 'is:fav'
  ) {
    if (prefix && (lowerVal === 'false' || lowerVal === '0' || lowerVal === 'no')) {
      matches = !img.isFavorite;
    } else {
      matches = Boolean(img.isFavorite);
    }
  }

  // 8. Recently Viewed Filter: viewed, recent, seen, history, is:viewed
  else if (
    prefix === 'viewed' ||
    prefix === 'recent' ||
    prefix === 'seen' ||
    prefix === 'history' ||
    lowerVal === 'viewed' ||
    lowerVal === 'recent' ||
    lowerVal === 'seen' ||
    lowerVal === 'history' ||
    lowerVal === 'is:viewed' ||
    lowerVal === 'is:recent'
  ) {
    const isViewed = Boolean(
      (img.viewCount && img.viewCount > 0) || (img.lastViewedAt && img.lastViewedAt > 0)
    );
    if (prefix && (lowerVal === 'false' || lowerVal === '0' || lowerVal === 'no')) {
      matches = !isViewed;
    } else {
      matches = isViewed;
    }
  }

  // 9. Format Search: format:, ext:, type:
  else if (prefix === 'format' || prefix === 'ext' || prefix === 'type') {
    const fmt = (img.format || '').toLowerCase();
    matches = isExact ? fmt === lowerVal : safeRegexTest(rawVal, fmt);
  }

  // 10. Star Rating Filter: rating:>=4, rating:>3, rating:5, rating:<=2, rating:0
  else if (prefix === 'rating' || prefix === 'r') {
    const m = rawVal.match(/^([><]=?|=)?(\d+)$/);
    if (m) {
      const op = m[1] || '=';
      const targetVal = parseInt(m[2], 10);
      const curRating = img.rating || 0;
      switch (op) {
        case '>':
          matches = curRating > targetVal;
          break;
        case '>=':
          matches = curRating >= targetVal;
          break;
        case '<':
          matches = curRating < targetVal;
          break;
        case '<=':
          matches = curRating <= targetVal;
          break;
        case '=':
        default:
          matches = curRating === targetVal;
          break;
      }
    }
  }

  // 11. Aspect Ratio: aspect:landscape, aspect:portrait, aspect:square
  else if (prefix === 'aspect') {
    const w = img.width || 0;
    const h = img.height || 0;
    if (w > 0 && h > 0) {
      if (lowerVal === 'landscape') matches = w > h;
      else if (lowerVal === 'portrait') matches = h > w;
      else if (lowerVal === 'square') matches = Math.abs(w - h) <= 2;
    }
  }

  // 12. Animated: animated, is:anim, animated:true, or mediatype:animated
  else if (
    prefix === 'animated' ||
    prefix === 'mediatype' ||
    lowerVal === 'animated' ||
    lowerVal === 'is:anim' ||
    lowerVal === 'is:animated'
  ) {
    const isAnim = Boolean(
      img.isAnimated ||
        img.format === 'gif' ||
        img.format === 'apng' ||
        img.format === 'mp4' ||
        img.format === 'webm'
    );
    if (prefix === 'mediatype') {
      if (lowerVal === 'animated' || lowerVal === 'anim' || lowerVal === 'video') {
        matches = isAnim;
      } else if (lowerVal === 'photo' || lowerVal === 'image' || lowerVal === 'static') {
        matches = !isAnim;
      } else {
        matches = false;
      }
    } else if (prefix && (lowerVal === 'false' || lowerVal === '0' || lowerVal === 'no')) {
      matches = !isAnim;
    } else {
      matches = isAnim;
    }
  }

  // 13. General Search (Plain Text or Quoted Phrase)
  else {
    const name = img.name || '';
    const folder = img.folder || '';
    const tags = img.tags || [];
    const notes = img.notes || '';

    if (isExact) {
      // Literal exact case-insensitive match
      matches =
        name.toLowerCase().includes(lowerVal) ||
        folder.toLowerCase().includes(lowerVal) ||
        tags.some((t) => t.name.toLowerCase().includes(lowerVal)) ||
        notes.toLowerCase().includes(lowerVal);
    } else {
      // Regex search across text fields
      matches =
        safeRegexTest(rawVal, name) ||
        safeRegexTest(rawVal, folder) ||
        tags.some((t) => safeRegexTest(rawVal, t.name)) ||
        safeRegexTest(rawVal, notes);
    }
  }

  return term.isNegated ? !matches : matches;
}

/**
 * Evaluates an RPN token list against an individual ImageItem using a boolean stack.
 */
export function evaluateRPN(img: ImageItem, rpn: ASTToken[]): boolean {
  if (rpn.length === 0) return true;

  const stack: boolean[] = [];

  for (const token of rpn) {
    if (token.type === 'term') {
      stack.push(evaluateQueryTerm(img, token.term));
    } else if (token.type === 'op') {
      const op = token.value;

      if (op === 'NOT') {
        const a = stack.pop() ?? true;
        stack.push(!a);
      } else {
        const b = stack.pop() ?? true;
        const a = stack.pop() ?? true;

        switch (op) {
          case 'AND':
            stack.push(a && b);
            break;
          case 'OR':
            stack.push(a || b);
            break;
          case 'XOR':
            stack.push(Boolean(a) !== Boolean(b));
            break;
          case 'NAND':
            stack.push(!(a && b));
            break;
          case 'XNOR':
            stack.push(Boolean(a) === Boolean(b));
            break;
          default:
            stack.push(a && b);
            break;
        }
      }
    }
  }

  return stack.pop() ?? true;
}

/**
 * Filters a list of images using the full-featured Boolean Query Engine.
 */
export function filterImagesByQuery(images: ImageItem[], query: string): ImageItem[] {
  const trimmed = query.trim();
  if (!trimmed) return images;

  const tokens = tokenizeQuery(trimmed);
  if (tokens.length === 0) return images;

  const rpn = parseToRPN(tokens);
  return images.filter((img) => evaluateRPN(img, rpn));
}

/**
 * Autocomplete Suggestion Model
 */
export interface SearchSuggestion {
  id: string;
  type: 'tag' | 'category' | 'folder' | 'format' | 'path' | 'operator' | 'shortcut';
  label: string;
  value: string;
  description?: string;
  count?: number;
  color?: string;
  category?: string;
}

/**
 * Live Autocomplete Suggester:
 * Generates context-aware suggestions strictly scoped to activeVaultImages.
 */
export function getSearchSuggestions(
  query: string,
  cursorPos: number,
  activeVaultImages: ImageItem[],
  customCategories: CustomTagCategory[] = []
): SearchSuggestion[] {
  // Extract token under cursor
  const textBefore = query.slice(0, cursorPos);
  const wordsBefore = textBefore.split(/\s+/);
  const currentToken = wordsBefore[wordsBefore.length - 1] || '';

  const cleanToken = currentToken.trim();
  const lower = cleanToken.toLowerCase();

  // If token is empty, return empty (let history/shortcuts dropdown show if focused)
  if (!cleanToken) return [];

  const suggestions: SearchSuggestion[] = [];

  // Determine prefix: e.g. path:, tag:, cat:, folder:, format:
  let prefix = '';
  let valuePart = lower;

  if (lower.startsWith('+') || lower.startsWith('-')) {
    prefix = lower[0];
    valuePart = lower.slice(1);
  }

  const colonIdx = valuePart.indexOf(':');
  let namespace = '';
  if (colonIdx >= 0) {
    namespace = valuePart.slice(0, colonIdx);
    valuePart = valuePart.slice(colonIdx + 1);
  }

  // 1. Suggesting Path or Filepath
  if (namespace === 'path' || namespace === 'filepath') {
    const foldersSet = new Map<string, number>();
    activeVaultImages.forEach((img) => {
      const p = img.relativePath || img.folder || '';
      if (p && p.toLowerCase().includes(valuePart)) {
        foldersSet.set(p, (foldersSet.get(p) || 0) + 1);
      }
    });

    Array.from(foldersSet.entries())
      .slice(0, 10)
      .forEach(([path, count]) => {
        suggestions.push({
          id: `path-${path}`,
          type: 'path',
          label: `${prefix}${namespace}:${path}`,
          value: `${prefix}${namespace}:${path.includes(' ') ? `"${path}"` : path}`,
          count,
          description: 'File path match',
        });
      });

    return suggestions;
  }

  // 2. Suggesting Folder
  if (namespace === 'folder' || namespace === 'dir') {
    const folderCounts = new Map<string, number>();
    activeVaultImages.forEach((img) => {
      const f = img.folder;
      if (f && f.toLowerCase().includes(valuePart) && f.toLowerCase() !== 'root') {
        folderCounts.set(f, (folderCounts.get(f) || 0) + 1);
      }
    });

    Array.from(folderCounts.entries())
      .slice(0, 10)
      .forEach(([folder, count]) => {
        suggestions.push({
          id: `folder-${folder}`,
          type: 'folder',
          label: `${prefix}${namespace}:${folder}`,
          value: `${prefix}${namespace}:${folder.includes(' ') ? `"${folder}"` : folder}`,
          count,
          description: 'Subfolder in active vault',
        });
      });

    return suggestions;
  }

  // 3. Suggesting Category
  if (namespace === 'cat' || namespace === 'category') {
    const knownCats = [
      { id: 'general', name: 'General', color: '#38bdf8' },
      { id: 'artist', name: 'Artist', color: '#f43f5e' },
      { id: 'copyright', name: 'Series', color: '#c084fc' },
      { id: 'character', name: 'Character', color: '#4ade80' },
      { id: 'meta', name: 'Meta', color: '#fbbf24' },
      ...customCategories,
    ];

    knownCats
      .filter((c) => c.id.includes(valuePart) || c.name.toLowerCase().includes(valuePart))
      .forEach((c) => {
        suggestions.push({
          id: `cat-${c.id}`,
          type: 'category',
          label: `${prefix}${namespace}:${c.id}`,
          value: `${prefix}${namespace}:${c.id}`,
          color: c.color,
          description: `Booru category (${c.name})`,
        });
      });

    return suggestions;
  }

  // 4. Suggesting Formats
  if (namespace === 'format' || namespace === 'ext') {
    const formats = ['png', 'jpg', 'gif', 'webp', 'svg', 'mp4', 'webm', 'avif'];
    formats
      .filter((f) => f.includes(valuePart))
      .forEach((fmt) => {
        const count = activeVaultImages.filter((img) => (img.format || '').toLowerCase() === fmt).length;
        suggestions.push({
          id: `format-${fmt}`,
          type: 'format',
          label: `${prefix}${namespace}:${fmt}`,
          value: `${prefix}${namespace}:${fmt}`,
          count,
          description: 'File format',
        });
      });

    return suggestions;
  }

  // Suggesting Media Types: mediatype:
  if (namespace === 'mediatype') {
    const mediaTypes = ['animated', 'photo', 'video', 'static'];
    mediaTypes
      .filter((m) => m.includes(valuePart))
      .forEach((mt) => {
        suggestions.push({
          id: `mediatype-${mt}`,
          type: 'format',
          label: `${prefix}${namespace}:${mt}`,
          value: `${prefix}${namespace}:${mt}`,
          description: `Filter by media type (${mt})`,
        });
      });
    return suggestions;
  }

  // 5. Suggesting Specific Booru Category Namespaces: artist:, char:, series:, meta:
  if (['artist', 'char', 'character', 'series', 'copyright', 'meta'].includes(namespace)) {
    const targetCat =
      namespace === 'char'
        ? 'character'
        : namespace === 'series'
        ? 'copyright'
        : namespace;

    const tagCounts = new Map<string, number>();
    activeVaultImages.forEach((img) => {
      (img.tags || []).forEach((t) => {
        if (
          (t.category || 'general').toLowerCase() === targetCat &&
          t.name.toLowerCase().includes(valuePart)
        ) {
          tagCounts.set(t.name, (tagCounts.get(t.name) || 0) + 1);
        }
      });
    });

    Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .forEach(([tagName, count]) => {
        suggestions.push({
          id: `tag-${namespace}-${tagName}`,
          type: 'tag',
          label: `${prefix}${namespace}:${tagName}`,
          value: `${prefix}${namespace}:${tagName.includes(' ') ? `"${tagName}"` : tagName}`,
          count,
          category: targetCat,
          description: `${targetCat} tag`,
        });
      });

    return suggestions;
  }

  // 6. Generic Token: Suggest matching Tags, Folders, Categories & Operators
  // Check for operator suggestions first if user types uppercase or partial op
  const OPS: { op: string; desc: string }[] = [
    { op: 'AND', desc: 'Both conditions must match' },
    { op: 'OR', desc: 'Either condition matches' },
    { op: 'NOT', desc: 'Inverts condition / excludes' },
    { op: 'XOR', desc: 'Matches either, but NOT both' },
    { op: 'NAND', desc: 'Matches except when BOTH are true' },
    { op: 'XNOR', desc: 'Matches when both or neither are true' },
  ];

  if (/^[A-Za-z]+$/.test(cleanToken)) {
    OPS.filter((o) => o.op.startsWith(cleanToken.toUpperCase())).forEach((o) => {
      suggestions.push({
        id: `op-${o.op}`,
        type: 'operator',
        label: o.op,
        value: o.op,
        description: o.desc,
      });
    });
  }

  // Quick exclusion/inclusion chips if token starts with - or +
  if (cleanToken === '-' || cleanToken === '+') {
    const p = cleanToken;
    suggestions.push(
      {
        id: `${p}viewed`,
        type: 'shortcut',
        label: `${p}viewed`,
        value: `${p}viewed`,
        description: p === '-' ? 'Exclude recently viewed' : 'Recently viewed only',
      },
      {
        id: `${p}fav`,
        type: 'shortcut',
        label: `${p}fav`,
        value: `${p}fav`,
        description: p === '-' ? 'Exclude favorites' : 'Favorites only',
      },
      {
        id: `${p}animated`,
        type: 'shortcut',
        label: `${p}animated`,
        value: `${p}animated`,
        description: p === '-' ? 'Static images only' : 'Animations only',
      },
      {
        id: `${p}folder`,
        type: 'shortcut',
        label: `${p}folder:`,
        value: `${p}folder:`,
        description: 'Folder filter',
      },
      {
        id: `${p}path`,
        type: 'shortcut',
        label: `${p}path:`,
        value: `${p}path:`,
        description: 'File path filter',
      }
    );
    return suggestions;
  }

  // Matching Tags in Active Vault
  const tagStats = new Map<string, { count: number; category: string }>();
  activeVaultImages.forEach((img) => {
    (img.tags || []).forEach((t) => {
      if (t.name.toLowerCase().includes(valuePart)) {
        if (!tagStats.has(t.name)) {
          tagStats.set(t.name, { count: 0, category: t.category || 'general' });
        }
        tagStats.get(t.name)!.count += 1;
      }
    });
  });

  Array.from(tagStats.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 8)
    .forEach(([tagName, info]) => {
      const catObj = customCategories.find((c) => c.id === info.category);
      suggestions.push({
        id: `tag-${tagName}`,
        type: 'tag',
        label: `${prefix}${tagName}`,
        value: `${prefix}${tagName.includes(' ') ? `"${tagName}"` : tagName}`,
        count: info.count,
        category: info.category,
        color: catObj?.color,
        description: `${info.category} tag`,
      });
    });

  // Matching Folders
  const folderMatches = new Map<string, number>();
  activeVaultImages.forEach((img) => {
    if (img.folder && img.folder.toLowerCase().includes(valuePart) && img.folder.toLowerCase() !== 'root') {
      folderMatches.set(img.folder, (folderMatches.get(img.folder) || 0) + 1);
    }
  });

  Array.from(folderMatches.entries())
    .slice(0, 4)
    .forEach(([folder, count]) => {
      suggestions.push({
        id: `folder-${folder}`,
        type: 'folder',
        label: `folder:${folder}`,
        value: `folder:${folder.includes(' ') ? `"${folder}"` : folder}`,
        count,
        description: 'Folder in active vault',
      });
    });

  return suggestions;
}

/**
 * Filter Chip descriptor for active filters displayed below the search bar
 */
export interface ActiveFilterChip {
  id: string;
  type: 'queryToken' | 'folder' | 'category' | 'format' | 'favorite' | 'history' | 'tag' | 'stackedQuery';
  label: string;
  tooltip?: string;
  color?: string;
  rawQuery?: string;
}

/**
 * Parses the search query and active UI state into individual removable chips
 */
export function extractActiveFilterChips(
  query: string,
  stackedQueries: string[],
  activeFolder: string | null,
  activeCategory: string | null,
  activeFormat: string | null,
  showFavoritesOnly: boolean,
  showHistoryOnly: boolean,
  selectedTagNames: string[]
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];

  // 1. Stacked Queries
  stackedQueries.forEach((q, idx) => {
    let label = `Query: ${q}`;
    if (q.toLowerCase().startsWith('folder:')) {
      label = `Folder: ${q.slice(7).replace(/^"|"$/g, '')}`;
    } else if (q.toLowerCase().startsWith('mediatype:')) {
      label = `Media: ${q.slice(10)}`;
    } else if (q.toLowerCase().startsWith('category:') || q.toLowerCase().startsWith('cat:')) {
      const colonIdx = q.indexOf(':');
      label = `Category: ${q.slice(colonIdx + 1).replace(/^"|"$/g, '')}`;
    } else if (q.toLowerCase() === 'fav:true' || q.toLowerCase() === 'is:fav') {
      label = 'Favorites Only';
    } else if (q.toLowerCase() === 'viewed:true' || q.toLowerCase() === 'is:viewed') {
      label = 'Recently Viewed';
    } else if (q.toLowerCase().startsWith('format:') || q.toLowerCase().startsWith('ext:')) {
      const colonIdx = q.indexOf(':');
      label = `Format: ${q.slice(colonIdx + 1).toUpperCase()}`;
    }
    chips.push({
      id: `stacked-${idx}-${q}`,
      type: 'stackedQuery',
      label,
      rawQuery: q,
      tooltip: `Stacked query term: ${q}`,
    });
  });

  // 2. Active Folder
  if (activeFolder) {
    chips.push({
      id: `state-folder-${activeFolder}`,
      type: 'folder',
      label: `Folder: ${activeFolder}`,
    });
  }

  // 3. Active Category
  if (activeCategory && activeCategory !== 'All') {
    chips.push({
      id: `state-category-${activeCategory}`,
      type: 'category',
      label: `Category: ${activeCategory}`,
    });
  }

  // 4. Active Format
  if (activeFormat) {
    chips.push({
      id: `state-format-${activeFormat}`,
      type: 'format',
      label: `Format: ${activeFormat.toUpperCase()}`,
    });
  }

  // 5. Favorites
  if (showFavoritesOnly) {
    chips.push({
      id: 'state-favorites',
      type: 'favorite',
      label: 'Favorites Only',
    });
  }

  // 6. Recently Viewed
  if (showHistoryOnly) {
    chips.push({
      id: 'state-history',
      type: 'history',
      label: 'Recently Viewed',
    });
  }

  // 7. Selected Tags
  selectedTagNames.forEach((tag) => {
    chips.push({
      id: `state-tag-${tag}`,
      type: 'tag',
      label: `Tag: ${tag}`,
    });
  });

  // 8. Parsed Search Query Tokens (excluding plain boolean keywords)
  const tokens = tokenizeQuery(query);
  const EXCLUDED_OPS = new Set(['AND', 'OR', 'NOT', 'XOR', 'NAND', 'XNOR', '(', ')']);

  tokens.forEach((t, idx) => {
    if (t.type === 'term') {
      const { raw, isNegated, prefix, value } = t.term;
      let display = raw;

      if (isNegated) {
        display = `Exclude: ${prefix ? `${prefix}:${value}` : value}`;
      } else if (prefix) {
        display = `${prefix.toUpperCase()}: ${value}`;
      } else {
        display = `Query: ${raw}`;
      }

      chips.push({
        id: `query-token-${idx}-${raw}`,
        type: 'queryToken',
        label: display,
        tooltip: `Query term: ${raw}`,
      });
    } else if (t.type === 'op' && !EXCLUDED_OPS.has(t.value)) {
      chips.push({
        id: `query-op-${idx}-${t.value}`,
        type: 'queryToken',
        label: t.value,
      });
    }
  });

  return chips;
}

/**
 * Removes a specific token from the search query string
 */
export function removeTokenFromQuery(query: string, rawTokenToRemove: string): string {
  const tokens = query.trim().split(/\s+/);
  const remaining = tokens.filter((t) => t.toLowerCase() !== rawTokenToRemove.toLowerCase());
  return remaining.join(' ');
}
