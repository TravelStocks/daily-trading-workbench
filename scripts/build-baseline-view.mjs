import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {gzipSync} from 'node:zlib';

// Ship every dated row, but not the collector's quote caches and intermediate inputs.
const {version,updatedAt,days,sessions}=JSON.parse(readFileSync('public/data/daily-baseline.json','utf8'));
if(version!==1||!updatedAt||!Object.keys(days).length||!Array.isArray(sessions))throw Error('Incomplete baseline');
const view=gzipSync(JSON.stringify({version,updatedAt,days,sessions}),{level:6});
mkdirSync('docs/data',{recursive:true});
writeFileSync('docs/data/daily-view.json.gz',view);
console.log('Public market view:',Object.keys(days).length,'sessions,',view.length,'bytes');
