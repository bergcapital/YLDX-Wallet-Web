#!/usr/bin/env python3
"""Install pinned official archives without npm, lifecycle scripts, auth or resolution."""
import base64,hashlib,io,json,pathlib,platform,shutil,sys,tarfile,urllib.parse,urllib.request
ROOT=pathlib.Path(__file__).resolve().parent
PINS=json.loads((ROOT/'package-pins.json').read_text())['pins']
platform_key=(sys.platform,platform.machine().lower())
HOST_PACKAGE={('darwin','arm64'):'@esbuild/darwin-arm64',('linux','x86_64'):'@esbuild/linux-x64'}.get(platform_key)
if not HOST_PACKAGE:raise RuntimeError('Reproduction supports macOS arm64 or Linux x64; no toolchain guessed')
selected=[pin for pin in PINS if not pin['name'].startswith('@esbuild/') or pin['name']==HOST_PACKAGE]
class RegistryOnly(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,request,fp,code,msg,headers,newurl):
  if urllib.parse.urlsplit(newurl).scheme!='https' or urllib.parse.urlsplit(newurl).netloc!='registry.npmjs.org': raise RuntimeError('External registry redirect refused')
  return super().redirect_request(request,fp,code,msg,headers,newurl)
opener=urllib.request.build_opener(RegistryOnly())
def get(url):
 if not url.startswith('https://registry.npmjs.org/'):raise RuntimeError('Non-registry URL')
 with opener.open(urllib.request.Request(url,headers={'Accept':'application/json','User-Agent':'YLDX-codec-repro/1'}),timeout=45) as response:
  data=response.read(20*1024*1024+1)
 if len(data)>20*1024*1024:raise RuntimeError('Download too large')
 return data
(ROOT/'tarballs').mkdir(exist_ok=True)
records=[];source_files=[]
for pin in selected:
 name=pin['name'];version=pin['version'];metadata=json.loads(get(pin['metadataUrl']))
 assert metadata['name']==name and metadata['version']==version
 dist=metadata['dist'];url=dist['tarball'];integrity=dist['integrity']
 if url!=pin['tarballUrl'] or integrity!=pin['integrity'] or not integrity.startswith('sha512-') or ' ' in integrity:raise RuntimeError('Published archive identity changed: '+name)
 archive=ROOT/'tarballs'/(name.replace('/','-').replace('@','')+'-'+version+'.tgz')
 data=archive.read_bytes() if archive.exists() else get(url)
 assert base64.b64encode(hashlib.sha512(data).digest()).decode()==integrity[7:],'SHA512 mismatch '+name
 archive.write_bytes(data)
 target=ROOT/'node_modules'/name
 if target.is_symlink():raise RuntimeError('Symlink package refused')
 if target.exists():shutil.rmtree(target)
 target.mkdir(parents=True,exist_ok=True)
 with tarfile.open(fileobj=io.BytesIO(data),mode='r:gz') as package:
  members=package.getmembers()
  for member in members:
   parts=pathlib.PurePosixPath(member.name).parts
   if not parts or parts[0]!='package' or '..' in parts or member.issym() or member.islnk() or not (member.isfile() or member.isdir()):raise RuntimeError('Unsafe archive member')
   dest=target.joinpath(*parts[1:]);dest.parent.mkdir(parents=True,exist_ok=True)
   if member.isdir():dest.mkdir(exist_ok=True)
   else:
    contents=package.extractfile(member).read();dest.write_bytes(contents);dest.chmod(0o755 if member.mode&0o111 else 0o644)
    source_files.append({'path':dest.relative_to(ROOT).as_posix(),'bytes':len(contents),'sha256':hashlib.sha256(contents).hexdigest()})
 record={key:metadata.get(key) for key in ['name','version','license','dependencies','peerDependencies','browser','repository','homepage']}
 record.update({'metadataUrl':pin['metadataUrl'],'tarballUrl':url,'integrity':integrity,'tarballBytes':len(data),'tarballSha256':hashlib.sha256(data).hexdigest(),'registrySignaturesPresent':bool(dist.get('signatures')),'registrySignaturesVerified':False,'installScriptsExecuted':False})
 records.append(record)
 print(name+'@'+version+' SHA512 PASS')
(ROOT/'registry-provenance.json').write_text(json.dumps({'registry':'https://registry.npmjs.org','credentialsUsed':False,'packageManagerScriptsExecuted':False,'packages':records},indent=2)+'\n')
(ROOT/'installed-source-lock.json').write_text(json.dumps({'files':sorted(source_files,key=lambda row:row['path'])},indent=2)+'\n')
(ROOT/'.npmrc').write_text('registry=https://registry.npmjs.org/\nignore-scripts=true\naudit=false\nfund=false\n')
