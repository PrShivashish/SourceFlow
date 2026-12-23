import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { formatChunk } from './engine';
import type { FilePayload, ProcessedOutput } from './types';

// Execute the very same script that Chrome launches in the side panel.
function processProject(
  files: FilePayload[],
  projectName: string,
  customIgnorePatterns: string[],
  gitignoreContent = '',
) {
  const script = readFileSync('public/worker.js', 'utf8');
  const messages: { type: string; payload: ProcessedOutput }[] = [];
  const worker = {
    postMessage: messages.push.bind(messages),
    onmessage: (event: unknown) => {
      void event;
    },
  };
  runInNewContext(script, { self: worker });
  worker.onmessage({ data: { files, projectName, customIgnorePatterns, gitignoreContent } });
  const result = messages.at(-1);
  if (!result || result.type !== 'SUCCESS') throw Error('Processing failed');
  return result.payload;
}

describe('processProject Engine', () => {
  it('excludes compressed archives without hiding notes about them', () => {
    const result = processProject(
      [
        { path: 'src/backups/db.tar.gz', content: 'archive bytes' },
        { path: 'logs.GZ', content: 'compressed log' },
        { path: 'db.tar.gz.md', content: 'Restore instructions' },
      ],
      'sample',
      [],
    );
    const prompt = formatChunk(result.chunks[0]);
    expect(prompt).toContain('Restore instructions');
    expect(prompt).not.toContain('archive bytes');
    expect(prompt).not.toContain('compressed log');
  });

  it('should create a basic project tree and content', () => {
    const files: FilePayload[] = [
      { path: 'README.md', content: '# My Project' },
      { path: 'src/index.js', content: 'console.log("hello");' },
    ];
    const projectName = 'test-project';
    const ignorePatterns: string[] = [];

    const result = processProject(files, projectName, ignorePatterns);

    expect(result.tree).toContain('test-project');
    expect(result.tree).toContain('├── README.md');
    expect(result.tree).toContain('└── src/');
    expect(result.tree).toContain('└── index.js');

    expect(result.isChunked).toBe(false);

    expect(result.chunks.length).toBe(1);

    const readmeContent = result.chunks[0].parts.find((p) => p.path === 'README.md');
    const indexJsContent = result.chunks[0].parts.find((p) => p.path === 'src/index.js');
    expect(readmeContent?.content).toBe('# My Project');
    expect(indexJsContent?.content).toBe('console.log("hello");');
  });

  it('should ignore default patterns like node_modules and .env', () => {
    const files: FilePayload[] = [
      { path: 'package.json', content: '{"name": "test"}' },
      { path: 'src/app.js', content: 'console.log("app");' },
      { path: '.env', content: 'SECRET=123' }, // Should be ignored
      { path: 'node_modules/react/index.js', content: 'import React from "react";' }, // Should be ignored
    ];
    const projectName = 'ignore-test';
    const ignorePatterns: string[] = [];

    const result = processProject(files, projectName, ignorePatterns);

    expect(result.tree).not.toContain('.env');
    expect(result.tree).not.toContain('node_modules');

    expect(result.tree).toContain('package.json');
    expect(result.tree).toContain('src/');
    expect(result.tree).toContain('app.js');

    const envFile = result.chunks[0].parts.find((p) => p.path === '.env');
    const nodeModuleFile = result.chunks[0].parts.find(
      (p) => p.path === 'node_modules/react/index.js',
    );
    expect(envFile).toBeUndefined();
    expect(nodeModuleFile).toBeUndefined();
  });

  it('should use custom and .gitignore rules to ignore files', () => {
    const files: FilePayload[] = [
      { path: 'index.js', content: 'console.log("run");' },
      { path: 'data.tmp', content: 'log data' }, // Should be ignored by custom rule
      { path: 'generated/bundle.js', content: 'minified code' }, // Should be ignored by .gitignore rule
    ];
    const projectName = 'custom-ignore-test';

    const customIgnorePatterns = ['*.tmp'];

    const gitignoreContent = 'generated/';

    const result = processProject(files, projectName, customIgnorePatterns, gitignoreContent);
    expect(result.tree).not.toContain('data.tmp');
    expect(result.tree).not.toContain('generated/');
    const logFile = result.chunks[0].parts.find((p) => p.path === 'data.tmp');
    expect(logFile).toBeUndefined();

    expect(result.tree).toContain('index.js');
    const goodFile = result.chunks[0].parts.find((p) => p.path === 'index.js');
    expect(goodFile).toBeDefined();
  });
});

it('filters common secret files, binary data and rooted Windows line endings', () => {
  const paths = ['.env.local', 'prod.pem', 'PHOTO.PNG', 'data/a.csv', 'main.ts', 'binary'];
  const files = paths.map((path) => ({ path, content: path === 'binary' ? 'abc\0' : 'sample' }));
  const output = processProject(files, 'fixture', [], '/data/a.csv\r\n');
  expect(output.chunks[0].parts.filter((p) => p.type === 'code').map((p) => p.path)).toEqual([
    'Project Structure',
    'main.ts',
  ]);
});

it('preserves triple fences inside documentation', () => {
  const ticks = String.fromCharCode(96).repeat(3);
  expect(formatChunk({ parts: [{ type: 'code', path: 'sample.md', content: ticks }] })).toContain(
    ticks + String.fromCharCode(96),
  );
});
