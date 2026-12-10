// SPDX-License-Identifier: Apache-2.0
// Deterministic local esbuild; dependencies are fetched and SHA512-checked first.
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('.',import.meta.url));
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const sourceLock=JSON.parse(await readFile(path.join(root,'installed-source-lock.json'),'utf8'));
for(const entry of sourceLock.files){
  const file=path.join(root,entry.path),stat=await lstat(file),bytes=await readFile(file);
  if(!file.startsWith(path.join(root,'node_modules/'))||!stat.isFile()||stat.isSymbolicLink()||bytes.length!==entry.bytes||sha256(bytes)!==entry.sha256)throw new Error('INSTALLED_SOURCE_CHANGED: '+entry.path);
}
const host=process.platform==='darwin'&&process.arch==='arm64'?'darwin-arm64':process.platform==='linux'&&process.arch==='x64'?'linux-x64':null;
if(!host)throw new Error('UNREVIEWED_ESBUILD_HOST');
await mkdir(path.join(root,'output'),{recursive:true});
const binary=path.join(root,'node_modules/@esbuild',host,'bin/esbuild');
const environment={PATH:'/usr/bin:/bin',LANG:'C',TZ:'UTC'};
const version=spawnSync(binary,['--version'],{cwd:root,env:environment,encoding:'utf8'});
if(version.status!==0||version.stdout.trim()!=='0.25.12')throw new Error('UNEXPECTED_ESBUILD_VERSION');
const result=spawnSync(binary,['codec-entry.mjs','--bundle','--platform=browser','--format=esm','--target=es2022','--minify','--alias:@ton/crypto=./node_modules/@ton/crypto/dist/primitives/sha256.js','--legal-comments=external','--banner:js=/* YLDX TON observation codec. Third-party notices: ./ton-codec-0.63.1.LICENSES.txt. No independent audit is claimed. */','--inject:buffer-shim.mjs','--metafile=output/esbuild-metafile.json','--outfile=output/ton-codec-0.63.1.mjs'],{cwd:root,env:environment,encoding:'utf8'});
if(result.status!==0)throw new Error(result.stderr||'ESBUILD_FAILED');
const bytes=await readFile(path.join(root,'output/ton-codec-0.63.1.mjs'));
if(bytes.length>1024*1024)throw new Error('CODEC_EXCEEDS_ONE_MIB');
const metadata=JSON.parse(await readFile(path.join(root,'output/esbuild-metafile.json'),'utf8'));
// esbuild records absolute injection edges even with a relative CLI argument.
// Publish a source-relative graph; retain no host username or workspace path.
function portableMetadata(value){
  if(typeof value==='string'&&path.isAbsolute(value)){
    const relative=path.relative(root,value);if(relative==='..'||relative.startsWith('../')||path.isAbsolute(relative))throw new Error('METADATA_OUTSIDE_ISOLATED_SOURCE');return relative;
  }
  if(Array.isArray(value))return value.map(portableMetadata);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[portableMetadata(key),portableMetadata(item)]));
  return value;
}
await writeFile(path.join(root,'output/esbuild-metafile.json'),JSON.stringify(portableMetadata(metadata),null,2)+'\n');
const externals=Object.values(metadata.outputs).flatMap(output=>output.imports??[]).filter(entry=>entry.external);
if(externals.length)throw new Error('EXTERNAL_RUNTIME_IMPORTS');
const text=bytes.toString('utf8');if(/\beval\s*\(|\bnew\s+Function\s*\(/.test(text))throw new Error('DYNAMIC_CODE_REJECTED');
const provenance=JSON.parse(await readFile(path.join(root,'registry-provenance.json'),'utf8'));
const packageNames=[...new Set(Object.keys(metadata.inputs).filter(input=>input.startsWith('node_modules/')).map(input=>{const parts=input.split('/');return parts[1].startsWith('@')?parts.slice(1,3).join('/'):parts[1];}))].sort();
const runtime=[];let notices='YLDX TON observation codec — third-party notices\n\nUpstream packages retain their original licences. The YLDX entry/shim are Apache-2.0.\nThe bundle is NOT an independent security audit or a payment/receipt authority.\n\n';
for(const name of packageNames){
  const record=provenance.packages.find(item=>item.name===name);if(!record)throw new Error('UNPINNED_RUNTIME_PACKAGE');
  const licence=await readFile(path.join(root,'node_modules',name,'LICENSE'));
  runtime.push({name,version:record.version,license:record.license,licenseSha256:sha256(licence),tarballUrl:record.tarballUrl,integrity:record.integrity,bundledFiles:Object.keys(metadata.inputs).filter(input=>input.startsWith('node_modules/'+name+'/')).length});
  notices+='='.repeat(72)+'\n'+name+'@'+record.version+' — '+record.license+'\n'+record.tarballUrl+'\n\n'+licence.toString('utf8')+'\n\n';
}
await writeFile(path.join(root,'output/ton-codec-0.63.1.LICENSES.txt'),notices);
// This is a browser-runtime inventory, not a host installation manifest. Keep
// native build tools in their actual per-host provenance and common exact pins;
// do not invent a Darwin installation on Linux merely to match reviewed bytes.
const buildTool=provenance.packages.find(item=>item.name==='esbuild');
if(buildTool?.version!=='0.25.12'||buildTool.license!=='MIT')throw new Error('UNPINNED_BUILD_TOOLCHAIN');
const isBuildTool=name=>name==='esbuild'||name.startsWith('@esbuild/');
const excludedRuntime=provenance.packages.filter(item=>!packageNames.includes(item.name)&&!isBuildTool(item.name)).map(item=>({name:item.name,version:item.version,license:item.license})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
await writeFile(path.join(root,'output/runtime-packages.json'),JSON.stringify({inventoryScope:'BROWSER_BUNDLE_AND_INSTALLED_RUNTIME_DEPENDENCIES',packages:runtime,allRuntimeLicensesIncluded:true,installedRuntimeDependenciesNotBundled:excludedRuntime,buildToolchain:{scope:'BUILD_TOOL_NOT_BROWSER_RUNTIME',name:buildTool.name,version:buildTool.version,license:buildTool.license,nativePackagePinsFile:'package-pins.json',actualHostInstallationProvenanceFile:'registry-provenance.json'},licenceReview:'MIT/BSD-3-Clause texts retained; copyright/disclaimer and no-endorsement conditions preserved; no legal or security-audit guarantee'},null,2)+'\n');
await writeFile(path.join(root,'output/bundle-identity.json'),JSON.stringify({name:'YLDX TON observation codec',upstream:'@ton/core',version:'0.63.1',format:'browser-esm',bytes:bytes.length,sha256:sha256(bytes),externalRuntimeImports:externals,evalOrNewFunction:false,scope:'public serialization and observation only; no signing/network/storage',independentSecurityAudit:false,alias:{'@ton/crypto':'official @ton/crypto/dist/primitives/sha256.js; removes unused signing, mnemonic and HD paths'},buffer:'buffer@6.0.3 module-local injection; no global mutation',runtimePackages:runtime.map(item=>item.name+'@'+item.version)},null,2)+'\n');
console.log(JSON.stringify({bytes:bytes.length,sha256:sha256(bytes),inputs:Object.keys(metadata.inputs).length,runtimePackages:runtime.length}));
