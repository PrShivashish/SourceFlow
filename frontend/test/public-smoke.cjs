// Optional read-only check against a small public fixture repository.
// Only fetch from the two GitHub origins used by the importer. Never send credentials.
const ts = require('typescript');
const fs = require('node:fs');
const source = fs.readFileSync(__dirname + '/../src/core/github.ts', 'utf8');
const js = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const { runInNewContext } = require('node:vm');
const library = {};
const fetchPublic = async (url, options) => {
  const u = new URL(url);
  if (!['https://api.github.com', 'https://raw.githubusercontent.com'].includes(u.origin))
    throw Error('Unexpected destination');
  return fetch(url, {
    signal: options.signal,
    redirect: 'error',
    headers: { 'User-Agent': 'SourceFlow-Import-Smoke' },
  });
};
runInNewContext(js, { exports: library, fetch: fetchPublic, AbortSignal });
library
  .importRepo('https://github.com/octocat/Hello-World', AbortSignal.timeout(20000))
  .then(({ revision, files, missing }) => {
    if (missing.length || !files.some((f) => f.path === 'README'))
      throw Error('Expected a full import including README');
    console.log(
      JSON.stringify({
        fixture: 'octocat/Hello-World',
        revision,
        paths: files.map((f) => f.path),
        missing,
      }),
    );
  })
  .catch((err) => {
    console.error(err.message, err.cause?.code || '');
    process.exitCode = 1;
  });
