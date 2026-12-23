const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const assert = require('node:assert/strict');
const dir = path.resolve(__dirname, '..');
const mods = path.resolve(process.argv[3] || path.join(dir, 'node_modules'));
const dep = (name) => require(path.join(mods, name));
const ts = dep('typescript');
const { JSDOM } = dep('jsdom');
const dom = new JSDOM('<main></main>', { url: 'https://fixture.invalid/' });
global.window = dom.window;
global.document = window.document;
let session = {};
global.chrome = {
  storage: {
    session: {
      get: (_, cb) => cb(session),
      set: async (x) => {
        session = structuredClone(x);
      },
      remove: () => {
        session = {};
      },
    },
  },
};
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = dep('react'),
  { createRoot } = dep('react-dom/client');
for (const ext of ['.ts', '.tsx'])
  require.extensions[ext] = (module, file) => {
    const options = {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    };
    module._compile(
      ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: options,
        fileName: file,
      }).outputText,
      file,
    );
  };
const { default: App } = require(path.join(dir, 'src/App.tsx'));
const { act } = React;
const host = document.querySelector('main');
let result;
global.Worker = class {
  constructor(url) {
    assert.equal(url, '/worker.js');
    this.self = {
      postMessage: (msg) => {
        if (msg.type === 'SUCCESS') result = msg.payload;
        this.onmessage({ data: msg });
      },
    };
    vm.runInNewContext(fs.readFileSync(path.join(dir, 'public/worker.js'), 'utf8'), {
      self: this.self,
    });
  }
  postMessage(data) {
    setImmediate(() => this.self.onmessage({ data }));
  }
  terminate() {}
};
const buttons = () => Array.from(host.querySelectorAll('button'));
async function click(label) {
  const b = buttons().find((el) => el.textContent.trim() === label);
  assert(
    b && !b.disabled,
    label +
      ' unavailable: ' +
      buttons()
        .map((x) => x.textContent)
        .join(','),
  );
  await act(async () => {
    b.click();
    await new Promise((resolve) => setImmediate(resolve));
  });
}
const files = {
  'src/order.ts': 'export const hasOpenCase = true;',
  'src/close.ts': 'export const mayClose = false;',
  'README.md': 'Check both files before explaining order closure.',
};
const rev = '57fcf66c9b5077eab46a3e71783bfa6e23c867fa';
const miss = 'src/close.ts';
const rows = [];
async function probe(
  name,
  {
    fail = [],
    ignore = '',
    retry = false,
    persist = false,
    big = false,
    blocked = false,
    reset = false,
    truncated = false,
  } = {},
) {
  let root = createRoot(host);
  session = {};
  result = null;
  const calls = [];
  const fixture = { ...files };
  if (fail.includes('.gitignore')) fixture['.gitignore'] = 'close.ts';
  if (big) fixture['README.md'] = 'long file '.repeat(7000);
  global.fetch = async (url) => {
    calls.push(url);
    if (url.endsWith('/commits/HEAD')) return { ok: true, json: async () => ({ sha: rev }) };
    if (url.endsWith('/git/trees/' + rev + '?recursive=1'))
      return {
        ok: true,
        json: async () => ({
          truncated,
          tree: Object.keys(fixture).map((path) => ({ type: 'blob', path })),
        }),
      };
    const path = url.split('/' + rev + '/')[1];
    if (!Object.hasOwn(fixture, path)) throw Error('unexpected path ' + url);
    if (fail.includes(path) && (!retry || calls.length <= 5)) return { ok: false, status: 503 };
    return { ok: true, text: async () => fixture[path] };
  };
  const fill = async (el, s) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, s);
      el.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
  await act(async () => root.render(React.createElement(App)));
  await click('GitHub Repo');
  await fill(host.querySelector('input[type=text]'), 'https://github.com/sample/orders');
  await click('Process Repository');
  const initial = host.textContent;
  if (fail.includes('.gitignore')) {
    assert(initial.includes('exclusion rules are unavailable'));
    assert(!buttons().some((b) => b.textContent.includes('Continue with partial')));
  } else if (blocked) {
    assert(initial.includes('Import stopped') && !result);
    assert(!buttons().some((x) => x.textContent.includes('Copy')));
  } else {
    if (fail.length) {
      assert(initial.includes(miss) && initial.includes('failed to load'), initial.slice(0, 240));
      assert(!buttons().some((x) => x.textContent.includes('Copy')));
      if (reset) {
        await click('Start Over');
        assert(!host.textContent.includes(miss) && !session.sessionData);
      } else if (retry || persist) {
        await click('Retry missing files');
        assert.equal(calls.length, 6);
        assert(calls[5].endsWith('/' + rev + '/' + miss));
        if (persist) assert(host.textContent.includes('still missing'));
      }
      if (!retry && !reset) await click('Continue with partial context');
    }
    if (!reset) {
      await click('Next');
      if (ignore) await fill(host.querySelector('textarea'), ignore);
      await click('Apply filters');
      if (ignore === '*') {
        assert(host.textContent.includes('All loaded files were excluded'));
        assert(!result);
      } else {
        assert(result, host.textContent.slice(0, 300));
        const r = result.coverage;
        assert.deepEqual([...r.missing], retry ? [] : fail);
        assert.deepEqual([...r.excluded], ignore ? ['README.md'] : []);
        assert.equal(r.included + r.excluded.length + r.missing.length, 3);
        assert.equal(
          new Set(
            result.chunks.flatMap((c) =>
              c.parts.filter((p) => p.path && p.path !== 'Project Structure').map((p) => p.path),
            ),
          ).size,
          r.included,
        );
        assert.equal(result.isChunked, big);
        assert.equal(host.textContent.includes('Partial context'), !!r.missing.length);
        if (big) assert(host.textContent.includes('Copy Next Part'));
        for (const chunk of result.chunks) {
          assert.equal(chunk.parts[0].content.includes('Partial context.'), !!r.missing.length);
          if (r.missing.length) assert(chunk.parts[0].content.includes(miss));
          assert(!chunk.parts.some((p) => p.content.includes('ALL CONTEXT PROVIDED')));
        }
        if (persist) {
          await act(async () => root.unmount());
          result = null;
          root = createRoot(host);
          await act(async () => root.render(React.createElement(App)));
          assert(host.textContent.includes('Partial context') && host.textContent.includes(miss));
        }
      }
    }
  }
  rows.push({
    scenario: name,
    passed: true,
    requests: calls.length,
    report: session.sessionData?.processedData.coverage ?? null,
  });
  await act(async () => root.unmount());
}
(async () => {
  console.log = () => {};
  await probe('Clean import');
  await probe('Excluded by user', { ignore: 'README.md' });
  await probe('Partial accepted', { fail: [miss] });
  await probe('Retry at original revision', { fail: [miss], retry: true });
  await probe('Repeated failure and session restore', { fail: [miss], persist: true });
  await probe('Missing and excluded together', { fail: [miss], ignore: 'README.md' });
  await probe('Partial multipart', { fail: [miss], big: true });
  await probe('Reset before approval', { fail: [miss], reset: true });
  await probe('All loaded files filtered out', { ignore: '*' });
  await probe('No downloads', { fail: Object.keys(files), blocked: true });
  await probe('Missing root ignore rules block continuation', { fail: ['.gitignore'] });
  await probe('Truncated tree', { truncated: true, blocked: true });
  process.stdout.write(JSON.stringify(rows, null, 2) + '\n');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
