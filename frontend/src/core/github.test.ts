import { afterEach, it, expect, vi } from 'vitest';
import { importRepo, repository } from './github';

const url = 'https://github.com/sample/orders';
const sha = 'a'.repeat(40);
afterEach(() => vi.unstubAllGlobals());

it('accepts a repository URL and rejects a file link', () => {
  expect(repository(url + '.git')).toBe('sample/orders');
  expect(() => repository(url + '/blob/main/orders.ts')).toThrow('public repository');
});

it('explains GitHub throttling instead of blaming the URL', async () => {
  vi.stubGlobal(
    'fetch',
    async () => new Response('', { status: 403, headers: { 'x-ratelimit-remaining': '0' } }),
  );
  await expect(importRepo(url, new AbortController().signal)).rejects.toThrow('API limit');
});

it('stops before downloading a large blob', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ sha }))
    .mockResolvedValueOnce(
      Response.json({ tree: [{ type: 'blob', path: 'big.txt', size: 2097153 }] }),
    );
  vi.stubGlobal('fetch', fetcher);
  await expect(importRepo(url, new AbortController().signal)).rejects.toThrow('2 MiB');
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('discards a late response after cancellation', async () => {
  const controller = new AbortController();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ sha }))
    .mockResolvedValueOnce(Response.json({ tree: [{ type: 'blob', path: 'rule.ts', size: 10 }] }))
    .mockImplementationOnce(async () => {
      controller.abort();
      return new Response('late');
    });
  vi.stubGlobal('fetch', fetcher);
  await expect(importRepo(url, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(fetcher).toHaveBeenCalledTimes(3);
});
