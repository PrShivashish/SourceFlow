// --- Configuration ---
const DEFAULT_IGNORE_PATTERNS = new Set([
  // Version Control & Environment
  '.git/',
  '.svn/',
  '.hg/',
  '.env',
  '.env.*',
  '*.pem',
  '*.key',
  '.npmrc',
  '.netrc',
  'id_rsa',
  'id_ed25519',

  // IDE & Editor Config
  '.vscode/',
  '.idea/',

  // Dependency & Package Manager
  'node_modules/',
  'vendor/',
  'Pods/',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',

  // Python Specific
  'venv/',
  '.venv/',
  '__pycache__/',
  '*.pyc',
  '*.pyo',
  '*.pyd',

  // Build & Distribution Artifacts
  'build/',
  'dist/',
  'target/',
  'out/',

  // OS Specific
  '.DS_Store',
  'Thumbs.db',

  // Logs & Temp files
  '*.log',

  // Boilerplate Configs
  'tsconfig.json',
  'tsconfig.app.json',
  'tsconfig.node.json',
  'vite-env.d.ts',
  'eslint.config.js',
  'postcss.config.js',
]);

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.ico',
  '.svg',
  '.webp',
  '.pdf',
  '.zip',
  '.gz', // Also covers .tar.gz because the filter reads the last suffix.
  '.tgz',
  '.rar',
  '.7z',
  '.mp3',
  '.mp4',
  '.mov',
  '.avi',
  '.woff',
  '.woff2',
  '.eot',
  '.ttf',
  '.otf',
  '.exe',
  '.dll',
  '.so',
  '.a',
  '.lib',
  '.dmg',
  '.app',
]);

// --- Core Engine Logic ---
function isIgnored(path, allIgnorePatterns) {
  const parts = path.split('/');
  const filename = parts[parts.length - 1];

  for (const pattern of allIgnorePatterns) {
    const normalized = pattern.trim().replace(/^\//, '');
    if (!normalized || normalized.startsWith('#')) continue;
    if (
      normalized.includes('/') &&
      (path === normalized ||
        path.startsWith(normalized.endsWith('/') ? normalized : normalized + '/'))
    )
      return true;
    const isDirOnly = normalized.endsWith('/');
    const cleanPattern = isDirOnly ? normalized.slice(0, -1) : normalized;

    // This handles patterns like "node_modules/" or "build/"
    if (isDirOnly) {
      if (parts.some((part) => part === cleanPattern)) {
        return true;
      }
      continue;
    }

    // This handles wildcard patterns like "*.log" or "package-lock.json"
    if (cleanPattern.includes('*')) {
      const regex = new RegExp(
        '^' + cleanPattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$',
      );
      if (regex.test(filename)) {
        // Test against file/folder name
        return true;
      }
      if (regex.test(path)) {
        // Test against full path for "**" patterns
        return true;
      }
    } else {
      // This handles exact name matches like ".DS_Store" or "pnpm-lock.yaml"
      if (filename === cleanPattern) {
        return true;
      }
      // Also handles cases where an exact folder name is given without a trailing slash
      if (parts.some((part) => part === cleanPattern)) {
        return true;
      }
    }
  }

  // Check for binary file extensions
  const extension = path.includes('.') ? '.' + path.split('.').pop() : '';
  if (BINARY_EXTENSIONS.has(extension.toLowerCase())) {
    return true;
  }

  return false;
}

function getLanguage(filename) {
  const extension = filename.split('.').pop()?.toLowerCase();
  const map = {
    js: 'javascript',
    ts: 'typescript',
    jsx: 'jsx',
    tsx: 'tsx',
    py: 'python',
    html: 'html',
    css: 'css',
    json: 'json',
    md: 'markdown',
    sh: 'bash',
    yml: 'yaml',
  };
  return map[extension || ''] || 'plaintext';
}

function processProject(
  files,
  projectName,
  customIgnorePatterns,
  gitignoreContent = '',
  generation,
) {
  const allIgnorePatterns = [
    ...DEFAULT_IGNORE_PATTERNS,
    ...customIgnorePatterns,
    ...gitignoreContent
      .split('\n')
      .filter((line) => line.trim() !== '' && !line.trim().startsWith('#')),
  ];

  self.postMessage({ type: 'PROGRESS', generation, payload: 'Filtering project files...' });

  const treeLines = [];
  const filteredFiles = [];
  const excluded = [];
  for (const file of files) {
    if (file.content.includes('\0') || isIgnored(file.path, allIgnorePatterns))
      excluded.push(file.path);
    else filteredFiles.push(file);
  }
  filteredFiles.sort((a, b) => a.path.localeCompare(b.path));

  self.postMessage({ type: 'PROGRESS', generation, payload: 'Building project tree...' });

  const tree = new Map();
  filteredFiles.forEach((file) => {
    const parts = file.path.split('/');
    let currentLevel = tree;
    parts.forEach((part, index) => {
      if (index === parts.length - 1) {
        currentLevel.set(part, null);
      } else {
        if (!currentLevel.has(part)) currentLevel.set(part, new Map());
        currentLevel = currentLevel.get(part);
      }
    });
  });

  function buildTree(node, prefix = '') {
    const entries = Array.from(node.keys()).sort();
    entries.forEach((key, index) => {
      const isLast = index === entries.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const newPrefix = prefix + (isLast ? '    ' : '│   ');
      const value = node.get(key);
      if (value === null) {
        treeLines.push(prefix + connector + key);
      } else {
        treeLines.push(prefix + connector + key + '/');
        buildTree(value, newPrefix);
      }
    });
  }

  treeLines.push(projectName);
  buildTree(tree);
  const treeString = treeLines.join('\n');

  self.postMessage({ type: 'PROGRESS', generation, payload: 'Formatting final output...' });

  let totalContentChars = 0;
  const contentParts = [
    {
      type: 'markdown',
      content: `# Project Context: ${projectName}\n\nSelected files and directory structure.`,
    },
    { type: 'code', language: 'plaintext', content: treeString, path: 'Project Structure' },
  ];

  for (const file of filteredFiles) {
    contentParts.push({
      type: 'code',
      content: file.content,
      language: getLanguage(file.path),
      path: file.path,
    });
    totalContentChars += file.content.length;
  }

  const tokenEstimate = Math.ceil((treeString.length + totalContentChars) / 4);
  const TOKEN_LIMIT_PER_CHUNK = 15000 * 4;
  const chunks = [];
  const isChunked = tokenEstimate * 4 > TOKEN_LIMIT_PER_CHUNK;

  if (isChunked) {
    self.postMessage({
      type: 'PROGRESS',
      generation,
      payload: `Project is large, splitting into chunks...`,
    });
    let currentChunk = { parts: [] };
    let currentChunkSize = 0;

    const addIntro = (partNum, totalParts) => {
      const introContent = `I am providing the context for a project named '${projectName}'. I will send it in ${totalParts} parts. Acknowledge each part by saying 'RECEIVED PART ${partNum} of ${totalParts}' and wait for the final part before summarizing.\n\nHere is Part ${partNum}:\n\n`;
      const introPart = { type: 'markdown', content: introContent };
      currentChunk.parts.push(introPart);
      currentChunkSize += introContent.length;
    };

    addIntro(1, 'multiple');

    for (const part of contentParts) {
      const partSize = part.content.length + (part.path?.length || 0) + 50;
      if (currentChunkSize + partSize > TOKEN_LIMIT_PER_CHUNK && currentChunk.parts.length > 1) {
        chunks.push(currentChunk);
        currentChunk = { parts: [] };
        currentChunkSize = 0;
        addIntro(chunks.length + 1, 'multiple');
      }
      currentChunk.parts.push(part);
      currentChunkSize += partSize;
    }
    chunks.push(currentChunk);

    chunks.forEach((chunk, index) => {
      if (chunk.parts[0]?.type === 'markdown') {
        chunk.parts[0].content = chunk.parts[0].content
          .replace('multiple parts', `${chunks.length} parts`)
          .replace(/PART \d+ of multiple/, `PART ${index + 1} of ${chunks.length}`);
      }
    });

    const finalPart = {
      type: 'markdown',
      content: `\n\nEND OF SELECTED FILES. Please confirm you have received all ${chunks.length} parts and are ready for my questions.`,
    };
    chunks[chunks.length - 1].parts.push(finalPart);
  } else {
    chunks.push({ parts: contentParts });
  }

  return {
    tree: treeString,
    chunks,
    isChunked,
    token_estimate: tokenEstimate,
    excluded,
    included: filteredFiles.length,
  };
}

// Listen for messages from the main app
self.onmessage = (event) => {
  const { files, projectName, customIgnorePatterns, gitignoreContent } = event.data;

  try {
    const output = processProject(
      files,
      projectName,
      customIgnorePatterns,
      gitignoreContent,
      event.data.generation,
    );
    // Send the final result back to the main app
    const { excluded, included, ...payload } = output;
    if (!included)
      throw new Error('All loaded files were excluded. Review your filters and try again.');
    if (event.data.origin) {
      payload.coverage = { ...event.data.origin, included, excluded: excluded.sort() };
      const missing = payload.coverage.missing;
      if (missing.length) {
        const shown = missing
          .slice(0, 12)
          .map((path) => JSON.stringify(path))
          .join(', ');
        const more = missing.length > 12 ? ' and ' + (missing.length - 12) + ' more' : '';
        const warning =
          'Partial context. Missing from this import: ' +
          shown +
          more +
          '. Do not assume their contents.\n\n';
        for (const chunk of payload.chunks)
          chunk.parts[0].content = warning + chunk.parts[0].content;
      }
    }
    payload.token_estimate = Math.ceil(
      payload.chunks.reduce(
        (size, chunk) =>
          size +
          chunk.parts.reduce(
            (n, p) =>
              n +
              p.content.length +
              (p.type === 'code' ? p.path.length + p.language.length + 21 : 0),
            0,
          ),
        0,
      ) / 4,
    );
    self.postMessage({ type: 'SUCCESS', payload, generation: event.data.generation });
  } catch (error) {
    // Send an error message back to the main app
    self.postMessage({
      type: 'ERROR',
      generation: event.data.generation,
      payload: { message: error.message },
    });
  }
};
