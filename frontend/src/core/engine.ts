import type { Chunk } from './types';

// Leave code fences inside README files intact when copying Markdown.
export function formatChunk(chunk: Chunk): string {
  return chunk.parts
    .map((part) => {
      if (part.type !== 'code') return part.content;
      const tick = String.fromCharCode(96);
      let length = 3;
      for (const match of part.content.matchAll(/\x60+/g))
        length = Math.max(length, match[0].length + 1);
      const fence = tick.repeat(length);
      return [
        '---',
        '### ' + tick + part.path + tick,
        '',
        fence + (part.language || ''),
        part.content,
        fence,
      ].join('\n');
    })
    .join('\n');
}
