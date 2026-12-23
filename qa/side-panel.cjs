const puppeteer = require('puppeteer-core'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  fs = require('node:fs');
const folder = path.resolve(__dirname, '../frontend/dist');
const executablePath = process.env.SOURCEFLOW_CHROME;
assert(executablePath, 'Set SOURCEFLOW_CHROME to a Chrome for Testing executable');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({
    headless: true,
    executablePath,
    enableExtensions: true,
    args: [
      '--load-extension=' + folder,
      '--disable-extensions-except=' + folder,
      '--window-size=1280,860',
    ],
    defaultViewport: null,
  });
  try {
    console.log(await b.version());
    const sw = await (
      await b.waitForTarget(
        (t) => t.type() === 'service_worker' && t.url().endsWith('/background.js'),
        { timeout: 8000 },
      )
    ).worker();
    const url = sw.url().replace('background.js', 'index.html');
    for (
      let i = 0;
      i < 30 && !(await sw.evaluate(() => Boolean(globalThis.chrome?.sidePanel)));
      i++
    )
      await sleep(100);
    assert(
      await sw.evaluate(
        async () =>
          (await chrome.sidePanel.getPanelBehavior()).openPanelOnActionClick &&
          (await chrome.sidePanel.getOptions({})).path === 'index.html',
      ),
    );
    const [tab] = await b.pages();
    // A user gesture is required. Open from a separate extension page in this disposable profile.
    const open = async () => {
      await tab.goto(url);
      await tab.waitForSelector('button');
      await tab.evaluate(async () => {
        const windowId = (await chrome.windows.getCurrent()).id;
        document.addEventListener(
          'click',
          () => chrome.sidePanel.open({ windowId }).catch((e) => (document.title = e.message)),
          { once: true },
        );
      });
      await tab.click('button');
      await sleep(1000);
      console.log(await tab.title());
    };
    await open();
    console.log(b.targets().map((t) => [t.type(), t.url().slice(-24)]));
    let t = b.targets().find((t) => t.url() === url && t !== tab.target());
    assert(t, 'No native side panel');
    const p = await t.asPage();
    await sleep(700);
    console.log(
      await p.evaluate(() => [
        location.protocol,
        innerWidth,
        innerHeight,
        document.body.innerText.slice(0, 280),
      ]),
    );
    const dir = path.join(__dirname, 'evidence');
    fs.mkdirSync(dir, { recursive: true });
    const snap = async (name) => {
      await sleep(350);
      await p.screenshot({ path: path.join(dir, name + '.png') });
      console.log(
        name,
        await p.evaluate(() => [
          document.body.innerText.slice(0, 135),
          [...document.querySelectorAll('button')]
            .filter((b) => b.getBoundingClientRect().right > innerWidth + 1)
            .map((b) => b.innerText),
        ]),
      );
    };
    const wait = async (s) =>
      p.waitForFunction((s) => document.body.innerText.includes(s), { timeout: 12000 }, s);
    const click = async (s) => {
      await wait(s);
      const button = await p.evaluateHandle(
        (s) => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === s),
        s,
      );
      assert(button.asElement(), s);
      await button.click();
    };
    const processRepo = async (repo) => {
      await click('GitHub Repo');
      await p.type('input[type=text]', 'https://github.com/' + repo);
      await click('Process Repository');
    };
    const wizard = async () => {
      await wait('Next');
      await click('Next');
      await click('Apply filters');
    };
    const reset = async () => {
      await click('Start Over');
      await wait('GitHub Repo');
      await sleep(150);
      assert(
        await p.evaluate(
          async () => !(await chrome.storage.session.get('sessionData')).sessionData,
        ),
      );
    };
    const copy = async (expected) => {
      await click('Copy');
      await wait('Copied');
      await p.evaluate(() => {
        const a = document.createElement('textarea');
        document.body.appendChild(a);
        a.id = 'probe';
        a.focus();
      });
      await p.keyboard.down('Control');
      await p.keyboard.press('v');
      await p.keyboard.up('Control');
      await sleep(240);
      const v = await p.evaluate(() => {
        const a = document.querySelector('#probe');
        a.remove();
        return a.value;
      });
      console.log('paste', v.length, v.includes(expected));
      assert(v.includes(expected));
    };
    try {
      await tab.goto('about:blank');
      await snap('start');
      p.on('response', async (r) => {
        if (r.status() === 403)
          console.log(
            '403',
            r.headers()['x-ratelimit-remaining'],
            r.headers()['x-ratelimit-reset'],
          );
      });
      if (process.env.LIVE) {
        await processRepo('octocat/Hello-World');
        await p.waitForFunction(() => /Next|Import stopped/.test(document.body.innerText));
        if (await p.evaluate(() => document.body.innerText.includes('Import stopped'))) {
          await snap('live-error');
          await reset();
          await p.evaluate(() => {
            const orig = window.fetch.bind(window);
            window.fetch = async (url, opts) =>
              url.endsWith('/commits/HEAD')
                ? Response.json({ sha: '7fd1a60b01f91b314f59955a4e4d4e80d8edf11d' })
                : url.includes('/git/trees/')
                  ? Response.json({ tree: [{ type: 'blob', path: 'README', size: 13 }] })
                  : orig(url, opts);
          });
          await processRepo('octocat/Hello-World');
          await wizard();
          await wait('Import reviewed');
          await snap('raw');
          await copy('Hello World');
          await reset();
          console.log('PINNED RAW PASSED WITH FIXED METADATA');
          await p.reload();
          await wait('GitHub Repo');
        } else {
          await wizard();
          await wait('Import reviewed');
          await snap('live');
          await copy('Hello World');
          await p.reload();
          await wait('Import reviewed');
          await reset();
          console.log('LIVE PASSED');
        }
      }
      // Inject only the sample repository responses into the actual extension panel.
      await p.evaluate(() => {
        const fetchReal = window.fetch.bind(window);
        window.n = 0;
        window.fail = true;
        const data = {
          'README.md': 'Order policy',
          'src/close.ts': 'allowClose()',
          'src/order.ts': 'pendingDispute',
        };
        const sha = '57fcf66c9b5077eab46a3e71783bfa6e23c867fa';
        window.fetch = async (u, opt) => {
          if (!u.includes('/sample/orders/')) return fetchReal(u, opt);
          const path = u.split('/' + sha + '/')[1];
          if (path === 'src/close.ts') window.n++;
          return new Response(
            u.endsWith('/commits/HEAD')
              ? JSON.stringify({ sha })
              : u.includes('/git/trees/')
                ? JSON.stringify({
                    tree: Object.keys(data).map((path) => ({
                      path,
                      type: 'blob',
                      size: data[path].length,
                    })),
                  })
                : data[path] || '',
            { status: window.fail && path === 'src/close.ts' ? 503 : 200 },
          );
        };
      });
      await processRepo('sample/orders');
      await wait('failed to load');
      await snap('review');
      await p.keyboard.press('Tab');
      await p.keyboard.press('Tab');
      await p.keyboard.press('Tab');
      console.log(
        'keyboard:',
        await p.evaluate(() => document.activeElement.innerText?.slice(0, 30)),
      );
      await p.evaluate(() => (window.fail = false));
      assert.equal(await p.evaluate(() => document.activeElement.innerText), 'Retry missing files');
      await p.keyboard.press('Enter');
      await wizard();
      await wait('Import reviewed');
      assert.equal(await p.evaluate(() => window.n), 2);
      await snap('recovered');
      await copy('allowClose()');
      await reset();
      await p.evaluate(() => (window.fail = true));
      await processRepo('sample/orders');
      await click('Retry missing files');
      await wait('still missing');
      await snap('still-missing');
      await click('Continue with partial context');
      await wizard();
      await wait('Partial context');
      await snap('partial');
      await copy('Partial context. Missing from this import: "src/close.ts"');
      await p.reload();
      await wait('Partial context');
      await reset();
      console.log('RECOVERY PASSED');
      await p.evaluate(() => {
        const sha = 'f'.repeat(40);
        const files = {
          'README.md': 'first file',
          '.gitignore': 'close.ts',
          'close.ts': 'excluded file',
        };
        window.fetch = async (u) =>
          new Response(
            u.endsWith('/commits/HEAD')
              ? JSON.stringify({ sha })
              : u.includes('/git/trees/')
                ? JSON.stringify({
                    tree: Object.keys(files).map((path) => ({
                      type: 'blob',
                      path,
                      size: files[path].length,
                    })),
                  })
                : files[u.split('/').pop()],
          );
      });
      await processRepo('sample/filtered');
      await wizard();
      await wait('1 excluded');
      await snap('filtered');
      await reset();
      await p.evaluate(() => {
        window.fetch = async (u) =>
          u.endsWith('/commits/HEAD')
            ? Response.json({ sha: 'a'.repeat(40) })
            : u.includes('/git/trees/')
              ? Response.json({ tree: [{ type: 'blob', path: 'x' }] })
              : new Response('', { status: 503 });
      });
      await processRepo('sample/failure');
      await wait('No files loaded');
      await snap('failure');
      assert(!(await p.evaluate(() => document.body.innerText.includes('Copy'))));
      await reset();
      console.log('EXCLUSION AND FAILURE PASSED');
      const fixture = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'sf-sample-'));
      try {
        for (let i = 0; i < 112; i++)
          fs.writeFileSync(path.join(fixture, 'item' + i + '.txt'), 'Item ' + i);
        fs.writeFileSync(path.join(fixture, '.env.local'), 'synthetic excluded value');
        fs.writeFileSync(path.join(fixture, '.gitignore'), '/item8.txt\r\n');
        await click('Settings');
        await wait('Custom exclusions');
        await p.keyboard.press('Escape');
        await click('Local folder');
        await wait('Drop one');
        const session = await p.createCDPSession();
        const pt = await p.evaluate(() => {
          const box = [...document.querySelectorAll('p')]
            .find((el) => el.innerText.includes('Drop one'))
            .getBoundingClientRect();
          return { x: box.left + 4, y: box.top + 6 };
        });
        for (const type of ['dragEnter', 'dragOver', 'drop'])
          await session.send('Input.dispatchDragEvent', {
            type,
            ...pt,
            data: { items: [], files: [fixture], dragOperationsMask: 1 },
          });
        await wizard();
        await wait('Prompt');
        await sleep(500);
        const tree = await p.evaluate(
          async () =>
            (await chrome.storage.session.get('sessionData')).sessionData.processedData.tree,
        );
        assert.equal(tree.match(/item\d+\.txt/g).length, 111);
        assert(!tree.includes('item8.txt') && !tree.includes('.env.local'));
        console.log('LOCAL PASSED');
        await reset();
      } finally {
        for (const entry of fs.readdirSync(fixture))
          if (/^(item\d+\.txt|\.env\.local|\.gitignore)$/.test(entry))
            fs.unlinkSync(path.join(fixture, entry));
        fs.rmdirSync(fixture);
      }
    } catch (err) {
      await snap('debug');
      console.log(await p.evaluate(() => document.body.innerText.slice(-300)));
      throw err;
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
