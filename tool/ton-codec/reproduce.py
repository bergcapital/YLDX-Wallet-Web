#!/usr/bin/env python3
"""Rebuild the reviewed browser codec in a NEW empty isolated directory."""
import argparse,hashlib,json,os,pathlib,shutil,subprocess,sys
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--work-dir',required=True,type=pathlib.Path)
parser.add_argument('--node',default='node')
args=parser.parse_args();source=pathlib.Path(__file__).resolve().parent
work=args.work_dir
if not work.is_absolute() or work.is_symlink():raise SystemExit('--work-dir must be an absolute non-symlink path')
if work.exists() and any(work.iterdir()):raise SystemExit('--work-dir must be new or empty; existing data is not deleted')
work.mkdir(parents=True,exist_ok=True)
node=shutil.which(args.node)
if not node:raise SystemExit('Node.js 24+ executable is required')
environment={'PATH':str(pathlib.Path(node).parent)+os.pathsep+'/usr/bin:/bin','LANG':'C','TZ':'UTC'}
version=subprocess.check_output([node,'--version'],text=True,env=environment).strip()
if int(version.lstrip('v').split('.')[0])<24:raise SystemExit('Node.js 24+ is required')
for name in ['fetch-packages.py','package-pins.json','codec-entry.mjs','buffer-shim.mjs','build-codec.mjs','generate-fixtures.mjs','codec.test.mjs']:
 shutil.copyfile(source/name,work/name)
for command in [[sys.executable,'fetch-packages.py'],[node,'build-codec.mjs'],[node,'generate-fixtures.mjs'],[node,'--experimental-vm-modules','--test','codec.test.mjs']]:
 subprocess.run(command,cwd=work,env=environment,check=True)
expected=json.loads((source/'reviewed-bundle.json').read_text())
verified=[]
for record in expected['files']:
 contents=(work/record['path']).read_bytes();actual=hashlib.sha256(contents).hexdigest()
 if len(contents)!=record['bytes'] or actual!=record['sha256']:raise SystemExit('REPRODUCTION_MISMATCH: '+record['path'])
 verified.append({'path':record['path'],'bytes':len(contents),'sha256':actual})
receipt={'status':'PASS','node':version,'reviewedOutputFilesMatched':verified,'lifecycleScriptsExecuted':False,'credentialsUsed':False,'liveWalletActions':0}
(work/'reproduction-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps({'status':'PASS','matchedFiles':len(verified),'receipt':str(work/'reproduction-receipt.json')}))
