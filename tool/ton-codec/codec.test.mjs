// SPDX-License-Identifier: Apache-2.0
// Unsigned synthetic cells only. No signing, accounts, remote calls or funds.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import * as codec from './output/ton-codec-0.63.1.mjs';
const require=createRequire(import.meta.url),upstream=require('@ton/core');
const fixtures=JSON.parse(await readFile(new URL('./output/synthetic-fixtures.json',import.meta.url),'utf8'));
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

test('browser artifact is bounded, self-contained, narrowly exported and carries all seven runtime licences',async()=>{
  const bytes=await readFile(new URL('./output/ton-codec-0.63.1.mjs',import.meta.url)),identity=JSON.parse(await readFile(new URL('./output/bundle-identity.json',import.meta.url),'utf8'));
  assert.ok(bytes.length<1024*1024);assert.equal(identity.sha256,sha256(bytes));assert.equal(identity.bytes,bytes.length);assert.equal(identity.independentSecurityAudit,false);
  assert.deepEqual(Object.keys(codec).sort(),['Address','Cell','Dictionary','beginCell','inspectTransaction','loadMessage','loadTransaction','normalizeExternalBoc','storeMessage'].sort());
  assert.equal(/\beval\s*\(|\bnew\s+Function\s*\(/.test(bytes.toString('utf8')),false);
  const meta=JSON.parse(await readFile(new URL('./output/esbuild-metafile.json',import.meta.url),'utf8'));
  assert.ok(Object.values(meta.outputs).every(output=>output.imports.every(imported=>!imported.external)));
  assert.equal(Object.keys(meta.inputs).some(file=>/tweetnacl|mnemonic|safeSign|ed25519|hd\//.test(file)),false);
  const runtime=JSON.parse(await readFile(new URL('./output/runtime-packages.json',import.meta.url),'utf8')),notices=await readFile(new URL('./output/ton-codec-0.63.1.LICENSES.txt',import.meta.url),'utf8');
  assert.equal(runtime.packages.length,7);
  for(const entry of runtime.packages){assert.ok(['MIT','BSD-3-Clause'].includes(entry.license));assert.ok(notices.includes(entry.name+'@'+entry.version));assert.match(entry.integrity,/^sha512-/);}
  assert.ok(notices.includes('Neither the name'));assert.ok(notices.includes('The above copyright notice'));
});

test('bundle actually executes in an isolated browser-like realm with no Buffer, process, require or imports',async()=>{
  assert.equal(typeof vm.SourceTextModule,'function','run tests with --experimental-vm-modules');
  const source=await readFile(new URL('./output/ton-codec-0.63.1.mjs',import.meta.url),'utf8'),context=vm.createContext({});
  const module=new vm.SourceTextModule(source,{context});
  await module.link(()=>{throw new Error('No external runtime imports allowed.');});await module.evaluate({timeout:3000});
  for(const key of ['Buffer','process','require','fetch','window'])assert.equal(vm.runInContext('typeof '+key,context),'undefined');
  assert.equal(module.namespace.Cell.EMPTY.hash().toString('hex'),'96a296d224f285c67bee93c30f8a309157f0daa35dc5b87e410b78630a09cfc7');
  const identity=module.namespace.normalizeExternalBoc(fixtures.external.inline);assert.equal(identity.messageHash,fixtures.expected.normalizedHash);
  assert.equal(module.namespace.inspectTransaction(fixtures.wallet.raw).hash,fixtures.wallet.parsed.hash);
});

test('TEP-467 normalization matches independently assembled TL-B and preserves destination and body identity',()=>{
  const input=codec.Cell.fromBase64(fixtures.external.inline),parsed=codec.loadMessage(input.beginParse());
  const expected=codec.beginCell().storeUint(2,2).storeUint(0,2).storeAddress(parsed.info.dest).storeCoins(0n).storeBit(0).storeBit(1).storeRef(parsed.body).endCell().hash().toString('hex');
  for(const encoding of Object.values(fixtures.external)){const result=codec.normalizeExternalBoc(encoding);assert.equal(result.messageHash,expected);assert.equal(result.destination,fixtures.expected.sender);}
  assert.notEqual(expected,input.hash().toString('hex'));
  const modified=codec.beginCell().store(codec.storeMessage({...parsed,body:codec.beginCell().storeUint(124,32).endCell()})).endCell();
  assert.notEqual(codec.normalizeExternalBoc(modified.toBoc().toString('base64')).messageHash,expected);
  const otherDestination=codec.beginCell().store(codec.storeMessage({...parsed,info:{...parsed.info,dest:codec.Address.parseRaw(fixtures.expected.recipient)}})).endCell();
  assert.notEqual(codec.normalizeExternalBoc(otherDestination.toBoc().toString('base64')).messageHash,expected);
  const internalCell=codec.Cell.fromBase64(Buffer.from(fixtures.recipient.raw,'hex').toString('base64')).refs[0].beginParse().loadMaybeRef();
  assert.throws(()=>codec.normalizeExternalBoc(internalCell.toBoc().toString('base64')),{message:'EXTERNAL_IN_MESSAGE_REQUIRED'});
});

test('raw transaction decoding retains original message refs, exact units and execution fields',()=>{
  for(const [senderName,recipientName,expectedMessageHash] of [['wallet','recipient',fixtures.expected.originalInlineInternalHash],['byReferenceWallet','byReferenceRecipient',fixtures.expected.originalRefInternalHash]]){
    const sender=codec.inspectTransaction(fixtures[senderName].raw),recipient=codec.inspectTransaction(fixtures[recipientName].raw);
    assert.equal(sender.hash,fixtures[senderName].parsed.hash);assert.equal(sender.accountHash,'11'.repeat(32));assert.equal(sender.lt,'1000');assert.equal(sender.now,1700000000);assert.equal(sender.outMessagesCount,1);
    assert.equal(sender.inMessage.type,'external-in');assert.equal(sender.inMessage.normalizedHash,fixtures.expected.normalizedHash);
    assert.equal(sender.outMessages[0].hash,expectedMessageHash);assert.equal(recipient.inMessage.hash,expectedMessageHash);assert.equal(sender.outMessages[0].value,'10000000');
    assert.equal(sender.outMessages[0].source,fixtures.expected.sender);assert.equal(sender.outMessages[0].destination,fixtures.expected.recipient);assert.equal(sender.outMessages[0].bodyEmpty,true);assert.equal(sender.outMessages[0].hasInit,false);assert.equal(sender.outMessages[0].extraCurrency,false);
    assert.equal(sender.description.computePhase.success,true);assert.equal(sender.description.computePhase.exitCode,0);assert.equal(sender.description.actionPhase.totalActions,1);assert.equal(sender.description.actionPhase.skippedActions,0);
    assert.equal(recipient.outMessages.length,0);assert.equal(recipient.description.actionPhase.totalActions,0);assert.equal(recipient.description.aborted,false);
    assert.doesNotThrow(()=>JSON.stringify(sender));assert.ok(Object.isFrozen(sender));assert.ok(Object.isFrozen(sender.outMessages));
  }
  assert.notEqual(codec.inspectTransaction(fixtures.byReferenceWallet.raw).outMessages[0].hash,codec.inspectTransaction(fixtures.recipient.raw).inMessage.hash,'same semantic message reserialized differently is not the same receipt link');
});

test('encoding, BOC membership, indices, depth, leftovers and message envelopes fail closed',()=>{
  for(const value of ['',fixtures.external.inline+'\n','@@@@','____','A'.repeat(90000),null])assert.throws(()=>codec.normalizeExternalBoc(value));
  for(const value of ['',fixtures.wallet.raw+'0','0x'+fixtures.wallet.raw,fixtures.wallet.raw+'00',null])assert.throws(()=>codec.inspectTransaction(value));
  const malformed=codec.Cell.EMPTY.toBoc({idx:false,crc32:false});
  assert.equal(malformed[9],2);const junk=Buffer.concat([malformed,Buffer.from([0])]);junk[9]++;assert.throws(()=>codec.normalizeExternalBoc(junk.toString('base64')),{message:'UNUSED_TON_CELL_DATA'});
  let deep=codec.Cell.EMPTY;for(let i=0;i<129;i++)deep=codec.beginCell().storeRef(deep).endCell();assert.throws(()=>codec.normalizeExternalBoc(deep.toBoc().toString('base64')),{message:'UNSUPPORTED_TON_BOC_ROOT'});
  const indexed=Buffer.from(fixtures.external.inline,'base64');
  const parsed=codec.loadMessage(codec.Cell.fromBase64(indexed.toString('base64')).beginParse());
  const extra=codec.beginCell().store(codec.storeMessage(parsed,{forceRef:true})).storeBit(1).endCell();assert.throws(()=>codec.normalizeExternalBoc(extra.toBoc().toString('base64')));
  const validIndexed=codec.Cell.fromBase64(indexed.toString('base64')).toBoc({idx:true,crc32:false});assert.equal(codec.normalizeExternalBoc(validIndexed.toString('base64')).messageHash,fixtures.expected.normalizedHash);
  validIndexed[11]^=1;assert.throws(()=>codec.normalizeExternalBoc(validIndexed.toString('base64')));
});

test('inconsistent transaction out-message counters are rejected rather than inferred',()=>{
  const root=upstream.Cell.fromBoc(Buffer.from(fixtures.wallet.raw,'hex'))[0],parsed=upstream.loadTransaction(root.beginParse());
  const malformed=upstream.beginCell().store(upstream.storeTransaction({...parsed,outMessagesCount:2})).endCell();
  assert.throws(()=>codec.inspectTransaction(malformed.toBoc().toString('hex')),{message:'TON_TRANSACTION_MESSAGE_COUNT_MISMATCH'});
});

test('rebuilding and regenerating unsigned fixtures is byte reproducible on this host',async()=>{
  const files=['ton-codec-0.63.1.mjs','ton-codec-0.63.1.LICENSES.txt','runtime-packages.json','synthetic-fixtures.json'];
  const before=await Promise.all(files.map(file=>readFile(new URL('./output/'+file,import.meta.url))));
  for(const script of ['build-codec.mjs','generate-fixtures.mjs']){
    const result=spawnSync(process.execPath,[script],{cwd:new URL('.',import.meta.url),env:{PATH:'/usr/bin:/bin',LANG:'C',TZ:'UTC'},encoding:'utf8'});assert.equal(result.status,0,result.stderr);
  }
  const after=await Promise.all(files.map(file=>readFile(new URL('./output/'+file,import.meta.url))));
  for(let i=0;i<files.length;i++)assert.equal(sha256(after[i]),sha256(before[i]),files[i]);
  const inventory=JSON.parse(after[2]);
  assert.equal(inventory.inventoryScope,'BROWSER_BUNDLE_AND_INSTALLED_RUNTIME_DEPENDENCIES');
  assert.deepEqual(inventory.installedRuntimeDependenciesNotBundled,[{name:'tweetnacl',version:'1.0.3',license:'Unlicense'}]);
  assert.equal(inventory.buildToolchain.scope,'BUILD_TOOL_NOT_BROWSER_RUNTIME');
  assert.equal(inventory.buildToolchain.nativePackagePinsFile,'package-pins.json');
  assert.equal(inventory.buildToolchain.actualHostInstallationProvenanceFile,'registry-provenance.json');
  const provenanceUrl=new URL('./registry-provenance.json',import.meta.url),original=await readFile(provenanceUrl);
  const pins=JSON.parse(await readFile(new URL('./package-pins.json',import.meta.url),'utf8')).pins;
  const nativeName=process.platform==='darwin'?'@esbuild/linux-x64':'@esbuild/darwin-arm64',nativePin=pins.find(pin=>pin.name===nativeName);
  assert.ok(nativePin,'the alternate native package has an actual committed pin');
  // Synthetic provenance variation tests inventory scope only. It never claims
  // the alternate native binary was installed or executed; restore before exit.
  const variation=JSON.parse(original);variation.packages=variation.packages.filter(item=>!item.name.startsWith('@esbuild/'));variation.packages.push({...nativePin,license:'MIT'});
  try{
    await writeFile(provenanceUrl,JSON.stringify(variation,null,2)+'\n');
    const result=spawnSync(process.execPath,['build-codec.mjs'],{cwd:new URL('.',import.meta.url),env:{PATH:'/usr/bin:/bin',LANG:'C',TZ:'UTC'},encoding:'utf8'});assert.equal(result.status,0,result.stderr);
    for(let i=0;i<files.length;i++)assert.equal(sha256(await readFile(new URL('./output/'+files[i],import.meta.url))),sha256(before[i]),'native-tool provenance does not change '+files[i]);
  }finally{
    await writeFile(provenanceUrl,original);
    const restored=spawnSync(process.execPath,['build-codec.mjs'],{cwd:new URL('.',import.meta.url),env:{PATH:'/usr/bin:/bin',LANG:'C',TZ:'UTC'},encoding:'utf8'});assert.equal(restored.status,0,restored.stderr);
  }
  assert.deepEqual(await readFile(provenanceUrl),original,'retain actual host installation facts');
});


test('published input metadata is source-relative without host workspace paths',async()=>{
  const text=await readFile(new URL('./output/esbuild-metafile.json',import.meta.url),'utf8');
  assert.doesNotMatch(text,/\/Users\/|\/home\/|\/private\/|\/var\//);
  const meta=JSON.parse(text);assert.ok(meta.inputs['buffer-shim.mjs']);
});
