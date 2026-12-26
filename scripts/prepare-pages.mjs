import {cpSync,mkdirSync,writeFileSync} from 'node:fs';
mkdirSync('docs',{recursive:true});
cpSync('dist','docs',{recursive:true});
await import('./build-baseline-view.mjs');
writeFileSync('docs/.nojekyll','');
console.log('GitHub Pages ready: docs/');
