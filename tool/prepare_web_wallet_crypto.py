#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Rebuild reviewed wallet primitives from exact official archives, outside Git.

No npm, dependency-range resolution, lifecycle scripts, auth or existing npm
configuration. Only the pinned official esbuild executable is run. Outputs are
written into a NEW isolated work directory, never into application sources.
"""
import argparse
import base64
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import platform
import re
import subprocess
import tarfile
import urllib.request
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
VENDOR = ROOT / 'web/vendor-wallet'
MAX_ARCHIVE, MAX_FILE, MAX_TOTAL = 20 * 1024**2, 16 * 1024**2, 40 * 1024**2


def sha(data):
    return hashlib.sha256(data).hexdigest()


def require_registry(url):
    p = urlparse(url)
    if p.scheme != 'https' or p.hostname != 'registry.npmjs.org' or p.port not in (None, 443) or p.username or p.password or p.fragment:
        raise ValueError('Only the fixed official registry is allowed.')
    return url


class RegistryRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        require_registry(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download(url, limit):
    opener = urllib.request.build_opener(RegistryRedirect())
    with opener.open(require_registry(url), timeout=45) as response:
        require_registry(response.url)
        data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError('Registry response exceeds its bound.')
        return data


def extract_archive(data, target):
    members, total, files = set(), 0, []
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        for item in archive:
            parts = item.name.split('/')
            if parts[-1:] == [''] and item.isdir():
                parts = parts[:-1]
            if (not parts or parts[0] != 'package' or any(p in ('', '.', '..') for p in parts)
                    or PurePosixPath(item.name).is_absolute() or '\\' in item.name or item.name in members):
                raise ValueError('Unsafe or duplicate package member.')
            members.add(item.name)
            if len(members) > 512 or not (item.isdir() or item.isfile()) or item.islnk() or item.issym():
                raise ValueError('Unsupported package member.')
            if item.isdir():
                continue
            if not 0 <= item.size <= MAX_FILE:
                raise ValueError('Oversized package member.')
            total += item.size
            if total > MAX_TOTAL or len(parts) < 2:
                raise ValueError('Oversized package.')
            content = archive.extractfile(item).read(MAX_FILE + 1)
            if len(content) != item.size:
                raise ValueError('Truncated package member.')
            path = target.joinpath(*parts[1:])
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open('xb') as f:
                f.write(content)
            path.chmod(0o600)
            files.append({'path': '/'.join(parts[1:]), 'bytes': len(content), 'sha256': sha(content)})
    return files


def build(work):
    if not work.is_absolute() or '..' in work.parts or work.exists() or any(p.is_symlink() for p in work.parents):
        raise ValueError('A new absolute non-symlink work directory is required.')
    if ROOT == work or ROOT in work.parents:
        raise ValueError('Build outside the source repository.')
    pins_bytes = (VENDOR / 'package-pins.json').read_bytes()
    pins = json.loads(pins_bytes)
    if pins.get('schema') != 'yldx.web-wallet-crypto-pins.v1' or pins.get('registry') != 'https://registry.npmjs.org':
        raise ValueError('Unsupported pins.')
    rows = {r['name']: r for r in pins['packages']}
    expected_names = {'@scure/bip39', '@scure/bip32', '@scure/base', '@noble/curves', '@noble/hashes', 'esbuild', '@esbuild/darwin-arm64', '@esbuild/linux-x64', 'qr', 'fake-indexeddb'}
    if set(rows) != expected_names or len(rows) != len(pins['packages']):
        raise ValueError('Unexpected package graph.')
    host = {('Darwin', 'arm64'): '@esbuild/darwin-arm64', ('Linux', 'x86_64'): '@esbuild/linux-x64'}.get((platform.system(), platform.machine()))
    if not host:
        raise ValueError('No reviewed build tool for this host.')
    selected = [rows[n] for n in sorted(rows) if not n.startswith('@esbuild/') or n == host]
    work.mkdir(mode=0o700)
    output = work / 'output'
    output.mkdir()
    provenance = []
    for row in selected:
        name, version = row['name'], row['version']
        expected_license = {'qr': '(MIT OR Apache-2.0)', 'fake-indexeddb': 'Apache-2.0'}.get(name, 'MIT')
        if not re.fullmatch(r'\d+\.\d+\.\d+', version) or row['license'] != expected_license:
            raise ValueError('Unreviewed package identity.')
        metadata = json.loads(download('https://registry.npmjs.org/' + name.replace('/', '%2f') + '/' + version, 4 * 1024**2))
        if (metadata['name'] != name or metadata['version'] != version or metadata.get('license') != row['license']
                or metadata.get('dependencies', {}) != row['dependencies']
                or metadata['dist']['integrity'] != row['integrity'] or metadata['dist']['tarball'] != row['tarball']):
            raise ValueError('Published metadata differs from committed pins.')
        for dep, exact in row['dependencies'].items():
            if dep not in rows or rows[dep]['version'] != exact:
                raise ValueError('Dependency range or unpinned dependency.')
        raw = download(row['tarball'], MAX_ARCHIVE)
        if not row['integrity'].startswith('sha512-'):
            raise ValueError('SHA512 pin required.')
        expected = base64.b64decode(row['integrity'][7:], validate=True)
        if len(expected) != 64 or hashlib.sha512(raw).digest() != expected:
            raise ValueError('Archive integrity mismatch.')
        target = work / 'node_modules' / name
        files = extract_archive(raw, target)
        package = json.loads((target / 'package.json').read_text())
        if package['name'] != name or package['version'] != version or package.get('license') != row['license']:
            raise ValueError('Archive package identity mismatch.')
        provenance.append({'name': name, 'version': version, 'role': row['role'], 'archiveSha256': sha(raw), 'integrity': row['integrity'],
                           'registrySignaturesPresent': bool(metadata['dist'].get('signatures')), 'registryAttestationsPresent': bool(metadata['dist'].get('attestations')),
                           'signatureOrAttestationVerified': False, 'files': files})
    entry = (VENDOR / 'bundle-entry.mjs').read_bytes()
    (work / 'wallet-entry.mjs').write_bytes(entry)
    executable = work / 'node_modules' / host / 'bin/esbuild'
    executable.chmod(0o700)
    expected_version = rows['esbuild']['version']
    if subprocess.check_output([str(executable), '--version'], text=True, timeout=30).strip() != expected_version:
        raise ValueError('Build executable version mismatch.')
    subprocess.run([str(executable), 'wallet-entry.mjs', '--bundle', '--format=esm', '--platform=browser', '--target=es2022', '--minify',
                    '--legal-comments=none', '--metafile=output/esbuild-metafile.json', '--outfile=output/crypto-bundle.mjs'], cwd=work, check=True, timeout=120)
    graph = json.loads((output / 'esbuild-metafile.json').read_text())
    if any(v.get('imports') for v in graph['outputs'].values()) or len(graph['outputs']) != 1:
        raise ValueError('Unexpected external import or build output.')
    source_lock = []
    for path in sorted(graph['inputs']):
        if path != 'wallet-entry.mjs' and not path.startswith('node_modules/') or '..' in path.split('/'):
            raise ValueError('Unexpected build input.')
        data = (work / path).read_bytes()
        source_lock.append({'path': path, 'bytes': len(data), 'sha256': sha(data)})
    bundle = (output / 'crypto-bundle.mjs').read_bytes()
    if re.search(rb'\b(?:fetch|eval|require)\s*\(|\bimport\s*\(|sourceMappingURL|\bprocess\.|\bconsole\.', bundle):
        raise ValueError('Unexpected runtime capability in bundle.')
    licenses = []
    runtime = []
    for name in sorted(n for n, r in rows.items() if r['role'] == 'runtime'):
        row = rows[name]
        license_bytes = (work / 'node_modules' / name / 'LICENSE').read_bytes()
        licenses.append(name + '@' + row['version'] + ' — MIT\n\n' + license_bytes.decode().rstrip())
        runtime.append({'name': name, 'version': row['version'], 'license': 'MIT', 'integrity': row['integrity'], 'licenseSha256': sha(license_bytes)})
    (output / 'crypto-bundle.LICENSES.txt').write_text('\n\n' + ('\n\n' + '=' * 72 + '\n\n').join(licenses) + '\n')
    (output / 'runtime-source-lock.json').write_text(json.dumps({'schema': 'yldx.web-wallet-crypto-sources.v1', 'inputs': source_lock}, indent=2) + '\n')
    (output / 'runtime-packages.json').write_text(json.dumps({'schema': 'yldx.web-wallet-crypto-runtime.v1', 'packages': runtime}, indent=2) + '\n')
    # QR encoding is a separate, public-address-only runtime module. Decoder and
    # IndexedDB simulation are separate TEST ONLY modules, never wallet inputs.
    for label, entry in [('receive-qr', "export {encodeQR} from 'qr';\n"),
                         ('qr-decoder-test', "export {default as decodeQR} from 'qr/decode.js';\n"),
                         ('fake-indexeddb-test', "export {indexedDB,IDBKeyRange,IDBFactory} from 'fake-indexeddb';\n")]:
        source = label + '-entry.mjs'
        (work / source).write_text(entry)
        subprocess.run([str(executable), source, '--bundle', '--format=esm', '--platform=browser', '--target=es2022', '--minify', '--legal-comments=none',
                        '--metafile=output/' + label + '-metafile.json', '--outfile=output/' + label + '.mjs'], cwd=work, check=True, timeout=120)
        extra_graph = json.loads((output / (label + '-metafile.json')).read_text())
        if any(v.get('imports') for v in extra_graph['outputs'].values()) or len(extra_graph['outputs']) != 1:
            raise ValueError('External extra-module import.')
        extra_inputs = []
        for path in sorted(extra_graph['inputs']):
            if path != source and not path.startswith('node_modules/') or '..' in path.split('/'):
                raise ValueError('Unexpected extra-module input.')
            content = (work / path).read_bytes()
            extra_inputs.append({'path': path, 'bytes': len(content), 'sha256': sha(content)})
        (output / (label + '-source-lock.json')).write_text(json.dumps({'schema': 'yldx.web-wallet-extra-sources.v1', 'inputs': extra_inputs}, indent=2) + '\n')
    qr_licenses = [(work / 'node_modules/qr' / name).read_text() for name in ['LICENSE-MIT', 'LICENSE']]
    qr_readme = (work / 'node_modules/qr/README.md').read_text()
    if '## License' not in qr_readme:
        raise ValueError('Missing upstream QR copyright and ZXing notice.')
    qr_licenses.append('Original upstream README licence/attribution section\n\n' + qr_readme.split('## License', 1)[1])
    (output / 'receive-qr.LICENSES.txt').write_text('qr@' + rows['qr']['version'] + ' — original full MIT / Apache2 and upstream ZXing notices\n\n' + '\n\n'.join(qr_licenses))
    (output / 'fake-indexeddb-test.LICENSES.txt').write_text('fake-indexeddb@' + rows['fake-indexeddb']['version'] + ' — Apache-2.0; TEST ONLY\n\n' + (work / 'node_modules/fake-indexeddb/LICENSE').read_text())
    (output / 'extra-package-inventory.json').write_text(json.dumps({'schema': 'yldx.web-wallet-extra-packages.v1', 'packages': [rows[n] for n in ['qr', 'fake-indexeddb']],
      'scope': 'Only receive-qr encoding is a browser runtime candidate. QR decoding and fake-indexeddb are TEST ONLY; no production DB fallback.'}, indent=2) + '\n')
    (work / 'registry-provenance.json').write_text(json.dumps({'schema': 'yldx.web-wallet-crypto-registry.v1', 'pinsSha256': sha(pins_bytes), 'host': host,
              'packages': provenance, 'signatureVerification': 'Not performed; SHA512 content pins are not verified publisher signatures.', 'npmOrLifecycleScriptsExecuted': False}, indent=2) + '\n')
    print(json.dumps({'status': 'BUILT_NOT_INSTALLED', 'host': host, 'bundleBytes': len(bundle), 'bundleSha256': sha(bundle), 'output': str(output)}))


def verify_reproduction(work):
    pairs = {name: 'web/vendor-wallet/' + name for name in (
        'crypto-bundle.mjs', 'crypto-bundle.LICENSES.txt', 'esbuild-metafile.json',
        'runtime-source-lock.json', 'runtime-packages.json', 'receive-qr.mjs',
        'receive-qr-metafile.json', 'receive-qr-source-lock.json',
        'receive-qr.LICENSES.txt', 'extra-package-inventory.json')}
    for suffix in ('.mjs', '-metafile.json', '-source-lock.json'):
        pairs['qr-decoder-test' + suffix] = 'test/support/qr-decoder-test' + suffix
        pairs['fake-indexeddb-test' + suffix] = 'test/support/fake-indexeddb' + suffix
    pairs['fake-indexeddb-test.LICENSES.txt'] = 'test/support/fake-indexeddb.LICENSES.txt'
    pairs['receive-qr.LICENSES.txt'] = 'web/vendor-wallet/receive-qr.LICENSES.txt'
    rows = []
    for built, source in pairs.items():
        actual, expected = (work / 'output' / built).read_bytes(), (ROOT / source).read_bytes()
        if actual != expected:
            raise ValueError('Reproduction differs from committed source: ' + source)
        rows.append({'path': source, 'bytes': len(expected), 'sha256': sha(expected)})
    # The test decoder uses the identical complete upstream QR notices.
    if (work / 'output/receive-qr.LICENSES.txt').read_bytes() != (ROOT / 'test/support/qr-decoder-test.LICENSES.txt').read_bytes():
        raise ValueError('Test decoder notices differ.')
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--work-dir', required=True, type=Path)
    parser.add_argument('--verify', action='store_true', help='Compare generated modules/notices/input locks with committed source.')
    args = parser.parse_args()
    build(args.work_dir)
    if args.verify:
        rows = verify_reproduction(args.work_dir)
        print(json.dumps({'status': 'REPRODUCTION_VERIFIED', 'matchedOutputFiles': len(rows) + 1}))


if __name__ == '__main__':
    main()
