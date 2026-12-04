import {build} from 'esbuild';
await build({entryPoints:['src/admin.js','src/menu.js'],bundle:true,outdir:'assets/app',format:'esm',minify:true,target:'es2022'});
console.log('Admin and menu bundles ready for GitHub Pages.');
