// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {WEB_STATIC_ASSETS,assertWebStaticTree} from '../tool/static-assets.mjs';
test('static membership rejects nested extras and symlinks before the build can overwrite through them',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'wallet-static-tree-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await assertWebStaticTree(root,{requireComplete:false});await assert.rejects(assertWebStaticTree(root),/Incomplete/);
 await mkdir(path.join(root,'vendor-wallet'));await writeFile(path.join(root,'vendor-wallet','unknown.mjs'),'unexpected');await assert.rejects(assertWebStaticTree(root,{requireComplete:false}),/Unexpected file/);
 await rm(path.join(root,'vendor-wallet','unknown.mjs'));await rm(path.join(root,'vendor-wallet'),{recursive:true});await symlink(tmpdir(),path.join(root,'vendor-wallet'),'dir');await assert.rejects(assertWebStaticTree(root,{requireComplete:false}),/symlink/);await rm(path.join(root,'vendor-wallet'));
 for(const name of [...WEB_STATIC_ASSETS,'release.json']){await mkdir(path.dirname(path.join(root,name)),{recursive:true});await writeFile(path.join(root,name),'fixture');}
 await assertWebStaticTree(root);assert.equal(new Set(WEB_STATIC_ASSETS).size,WEB_STATIC_ASSETS.length);assert.ok(!WEB_STATIC_ASSETS.some(name=>name.startsWith('test/')||name.endsWith('source-lock.json')));
});
