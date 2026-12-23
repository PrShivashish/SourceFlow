// Build the standalone demo after generating dist with Vite.
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
process.chdir(path.join(__dirname, '..'));
const css = fs.readdirSync('dist/assets').find((x) => x.endsWith('.css'));
const style = fs.readFileSync('dist/assets/' + css, 'utf8');
const worker = fs.readFileSync('public/worker.js', 'utf8');
const bundle = esbuild.buildSync({
  stdin: {
    contents: `
import {createRoot} from 'react-dom/client'
import App from './src/App'
const sample = 'https://github.com/sample/orders'
const mode = window.fixture
const files = {'README.md':'When can the buyer close this order?', 'src/order.ts':'export const pendingDispute = true;', 'src/close.ts':'export const canClose = (fulfilled, disputed) => fulfilled && !disputed;'}
if(mode==='excluded')files['.gitignore']='close.ts'
let attempt=0
const sha='57fcf66c9b5077eab46a3e71783bfa6e23c867fa'
window.fetch=async(url,opts)=>{
 await new Promise(r=>setTimeout(r,180))
 opts.signal.throwIfAborted()
 if(!url.includes('/sample/orders/'))return new Response('',{status:404})
 if(url.endsWith('/commits/HEAD')){attempt=0;return Response.json({sha})}
 if(url.includes('/git/trees/'))return Response.json({tree:Object.keys(files).map(path=>({path,type:'blob'}))})
 const key=url.split('/'+sha+'/')[1]
 if(mode==='total'||(key==='src/close.ts'&&(mode==='persistent'||(mode==='retry'&&attempt++===0))))return new Response('',{status:503})
 return new Response(files[key])
}
const RealWorker=window.Worker
window.Worker=class extends RealWorker{constructor(){const uri=URL.createObjectURL(new Blob([${JSON.stringify(worker)}],{type:'text/javascript'}));super(uri);URL.revokeObjectURL(uri)}}
createRoot(document.getElementById('root')).render(<App exampleUrl={sample}/>)
`,
    loader: 'tsx',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  minify: true,
  jsx: 'automatic',
  platform: 'browser',
  define: { 'process.env.NODE_ENV': '"production"' },
}).outputFiles[0].text;
const shell = fs.readFileSync('test/studio.html', 'utf8');
const frame =
  '<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
  style +
  '</style><body><div id="root"></div><script>window.fixture="SCENARIO";' +
  bundle.replace(/<\\?\/script/gi, '<\\/script') +
  '</script></body></html>';
fs.mkdirSync('demo-output', { recursive: true });
fs.writeFileSync(
  'demo-output/SourceFlow-Demo.html',
  shell.replace('/* APP_FRAME */', () => JSON.stringify(frame).replace(/</g, '\\u003c')),
);

// Keep the standalone walkthrough out of the unpacked extension.
if (process.env.VERCEL === '1' || process.argv.includes('--web')) {
  fs.mkdirSync('dist/demo', { recursive: true });
  fs.copyFileSync('demo-output/SourceFlow-Demo.html', 'dist/demo/index.html');
}
