/**
 * Local-First File System Operations Client
 * Communicates with /api/fs/* endpoints on the active VisionFlow server.
 */

export interface RenameResult {
  status: 'ok';
  oldPath: string;
  newPath: string;
}

export interface MoveResult {
  status: 'ok';
  moved: { from: string; to: string }[];
  destinationFolder: string;
}

export interface MkdirResult {
  status: 'ok';
  folderPath: string;
  name: string;
}

export async function renamePathOnDisk(oldPath: string, newPath: string): Promise<RenameResult> {
  const res = await fetch('/api/fs/rename', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldPath, newPath }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Rename request failed' }));
    throw new Error(err.error || `Rename failed with HTTP ${res.status}`);
  }
  return res.json();
}

export async function movePathsOnDisk(paths: string[], destinationFolder: string): Promise<MoveResult> {
  const res = await fetch('/api/fs/move', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paths, destinationFolder }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Move request failed' }));
    throw new Error(err.error || `Move failed with HTTP ${res.status}`);
  }
  return res.json();
}

export async function createFolderOnDisk(parentPath: string, folderName: string): Promise<MkdirResult> {
  const res = await fetch('/api/fs/mkdir', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ parentPath, folderName }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Create directory request failed' }));
    throw new Error(err.error || `Create folder failed with HTTP ${res.status}`);
  }
  return res.json();
}

export async function deletePathsOnDisk(paths: string[]): Promise<void> {
  const res = await fetch('/api/fs/delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paths }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Delete request failed' }));
    throw new Error(err.error || `Delete failed with HTTP ${res.status}`);
  }
}

export async function revealPathInFileManager(path: string): Promise<void> {
  try {
    await fetch('/api/fs/reveal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    });
  } catch (err) {
    console.warn('Could not reveal path in OS file manager:', err);
  }
}
