import type { FilePayload } from './types';

export interface Snapshot {
  repo: string;
  revision: string;
  files: FilePayload[];
  missing: string[];
}

export function repository(url: string) {
  const match = url
    .trim()
    .match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/?(?:[?#].*)?$/i);
  const name = match?.[2].replace(/\.git$/, '');
  if (!match || !name || [match[1], name].some((x) => /^\.+$/.test(x))) {
    throw new Error('Use a public repository URL such as https://github.com/owner/project.');
  }
  return match[1] + '/' + name;
}

export async function importRepo(
  url: string,
  signal: AbortSignal,
  previous?: Snapshot,
): Promise<Snapshot> {
  const repo = repository(url);
  if (previous && repo !== previous.repo)
    throw new Error('Repository changed. Start a fresh import.');
  const api = 'https://api.github.com/repos/' + repo;
  async function metadata(route: string) {
    const res = await fetch(api + route, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    });
    if (
      res.status === 429 ||
      (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0')
    ) {
      const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
      const when = reset > Date.now() ? ' after ' + new Date(reset).toLocaleTimeString() : ' later';
      throw new Error(
        'GitHub’s public API limit was reached. Try again' + when + ' or import a local folder.',
      );
    }
    if (!res.ok)
      throw new Error(
        'GitHub could not load this repository (HTTP ' +
          res.status +
          '). Check the URL and try again.',
      );
    return res.json();
  }
  // Bind every file to the same commit even when the default branch moves.
  const revision = previous?.revision ?? (await metadata('/commits/HEAD')).sha;
  if (!/^[a-f0-9]{40}$/i.test(revision))
    throw new Error('Could not verify the repository revision.');
  let paths: string[];
  if (previous) paths = previous.missing;
  else {
    const data = await metadata('/git/trees/' + revision + '?recursive=1');
    if (data.truncated)
      throw new Error('GitHub returned an incomplete file list. Import the local folder instead.');
    if (data.tree.some((entry: { type: string }) => entry.type === 'commit'))
      throw new Error('This project uses submodules. Import a checked-out folder instead.');
    const blobs = data.tree.filter((item: { type: string }) => item.type === 'blob');
    if (
      blobs.some((item: { size: number }) => item.size > 2 * 1024 * 1024) ||
      blobs.reduce((bytes: number, item: { size: number }) => bytes + (item.size || 0), 0) >
        16 * 1024 * 1024
    ) {
      throw new Error(
        'This repository exceeds the 2 MiB file or 16 MiB total download limit. Use a smaller folder.',
      );
    }
    paths = blobs.map((item: { path: string }) => item.path);
    if (!paths.length) throw new Error('This repository contains no files.');
    if (paths.length > 1000)
      throw new Error('More than 1,000 files. Import a local folder instead.');
  }
  const files = previous ? [...previous.files] : [];
  const missing: string[] = [];
  let cursor = 0;
  async function read() {
    while (cursor < paths.length) {
      signal.throwIfAborted();
      const path = paths[cursor++];
      try {
        const encoded = path.split('/').map(encodeURIComponent).join('/');
        const response = await fetch(
          'https://raw.githubusercontent.com/' + repo + '/' + revision + '/' + encoded,
          {
            signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
          },
        );
        if (
          response.ok &&
          Number(response.headers?.get('content-length') || 0) <= 2 * 1024 * 1024
        ) {
          files.push({ path, content: await response.text() });
          continue;
        }
      } catch {
        signal.throwIfAborted();
      }
      missing.push(path);
    }
  }
  await Promise.all(Array.from({ length: Math.min(8, paths.length) }, read));
  signal.throwIfAborted();
  if (!files.length) throw new Error('No files loaded. Check your connection and try again.');
  return { repo, revision, files, missing: missing.sort() };
}
