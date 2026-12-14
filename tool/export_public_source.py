#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Export only reviewed files from one immutable Git commit, without its history."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import secrets
import subprocess
import zipfile
import zlib

POLICY = 'publication/web-source-files.json'
MANIFEST = 'PUBLICATION-MANIFEST.json'
MAX_FILES, MAX_FILE, MAX_TOTAL = 384, 1024 * 1024, 16 * 1024 * 1024
SERVICE_ICONS = 'web/service-icons-3d.png'
MAX_SERVICE_ICONS_FILE = 2 * 1024 * 1024
PUBLIC_CONTAINER_RECIPES = {'deploy/Dockerfile.wallet', 'deploy/Dockerfile.wallet.dockerignore'}
ROOT_FILES = {'LICENSE', 'NOTICE', 'SECURITY.md', 'THIRD_PARTY.md',
              'package.json', '.gitignore', 'README.md'}
ROOTS = {'web', 'test', 'tool', 'docs', 'publication', '.github'}
EXTENSIONS = {'.md', '.mjs', '.py', '.json', '.html', '.css', '.svg', '.yml'}
FORBIDDEN_NAMES = {'DECISIONS.md', 'HANDOFF.md', 'MIGRATION-MAP.md'}
STRATEGIST = 'web/defiguru-strategist.webp'
STRATEGIST_BYTES = 99828
STRATEGIST_SHA256 = 'c2cead7191652a6150cb419490857abde3d2002d2a70a8b261b8941b17e21afc'
BRAND = {
    STRATEGIST: STRATEGIST_SHA256,
    SERVICE_ICONS: '4a409f6823370ea2f052bf0c0f7c66ab33f1b9e6e36f50e3881a409ab8dbe875',
    'web/defiguru-brain.webp': 'c55a3403b0553b8f54b2ea6552c7d9a91c1fb5dc5485cfa01aaa6d32be6b37bc',
    'web/ton-icon-180.png': 'a6f520d978f619a1feeb6d1f93e1a76bb2e3344efc3f7fe5a20b3525d3ac55c0',
    'web/mark.svg': 'd271e511c9a769f81548c3c3656bc6aa508acfdeb54460e05c9576e39bf84e31',
    'web/wordmark.svg': '01953cd8006317df1f8ad24c2be6b78461de2bcd2d0b4ba2cf114accf0e4ac34',
}
THIRD_PARTY = {
    'web/ton-codec-0.63.1.mjs': 'Apache-2.0 AND MIT AND BSD-3-Clause',
    'web/ton-codec-0.63.1.LICENSES.txt': 'Apache-2.0 AND MIT AND BSD-3-Clause',
    'tool/ton-codec/esbuild-LICENSE.md': 'MIT',
    'web/vendor-wallet/crypto-bundle.mjs': 'MIT',
    'web/vendor-wallet/crypto-bundle.LICENSES.txt': 'MIT',
    'web/vendor-wallet/esbuild-LICENSE.md': 'MIT',
    'web/vendor-wallet/receive-qr.mjs': 'MIT OR Apache-2.0',
    'web/vendor-wallet/receive-qr.LICENSES.txt': 'MIT OR Apache-2.0',
    'test/support/qr-decoder-test.mjs': 'MIT OR Apache-2.0',
    'test/support/qr-decoder-test.LICENSES.txt': 'MIT OR Apache-2.0',
    'test/support/fake-indexeddb.LICENSES.txt': 'Apache-2.0',
}
SECRET_PATTERNS = (
    rb'-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----',
    rb'dop_v1_[0-9a-fA-F]{64}',
    rb'gh[pousr]_[A-Za-z0-9]{30,}',
    rb'github_pat_[A-Za-z0-9_]{30,}',
    rb'postgres(?:ql)?://[^\s/@:]+:[^\s/@]+@',
)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def file_limit(path):
    return MAX_SERVICE_ICONS_FILE if path == SERVICE_ICONS else MAX_FILE


def safe_path(value):
    if not isinstance(value, str) or not re.fullmatch(r'[A-Za-z0-9._/-]{1,180}', value):
        raise ValueError('Invalid publication path.')
    parts = value.split('/')
    if any(p in ('', '.', '..') for p in parts) or PurePosixPath(value).is_absolute():
        raise ValueError('Invalid publication path.')
    if any(p.startswith('.env') or p in FORBIDDEN_NAMES for p in parts):
        raise ValueError('Private configuration cannot be published.')
    if value not in ROOT_FILES and value not in PUBLIC_CONTAINER_RECIPES and (parts[0] not in ROOTS or Path(value).suffix not in EXTENSIONS and value not in BRAND and value not in THIRD_PARTY):
        raise ValueError('Path outside the web publication boundary.')
    return value


def scan(path, data):
    if path == STRATEGIST:
        if (len(data) != STRATEGIST_BYTES or sha(data) != BRAND[path] or
                data[:4] != b'RIFF' or data[8:16] != b'WEBPVP8 ' or
                int.from_bytes(data[4:8], 'little') != len(data) - 8 or
                int.from_bytes(data[16:20], 'little') != len(data) - 20 or
                data[23:26] != b'\x9d\x01\x2a' or
                int.from_bytes(data[26:28], 'little') & 0x3fff != 900 or
                int.from_bytes(data[28:30], 'little') & 0x3fff != 900):
            raise ValueError('Unreviewed DeFiGuru strategist WebP.')
        return
    if path == SERVICE_ICONS:
        if (len(data) != 1931995 or len(data) > MAX_SERVICE_ICONS_FILE or
                sha(data) != BRAND[path] or
                data[:16] != b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR' or
                int.from_bytes(data[16:20], 'big') != 1619 or
                int.from_bytes(data[20:24], 'big') != 971 or
                data[24:29] != b'\x08\x06\x00\x00\x00' or
                data[29:33] != zlib.crc32(data[12:29]).to_bytes(4, 'big')):
            raise ValueError('Unreviewed YLDX service atlas PNG.')
        return
    if path == 'web/ton-icon-180.png':
        if len(data) != 2335 or sha(data) != BRAND[path] or data[:8] != b'\x89PNG\r\n\x1a\n' or data[16:24] != b'\x00\x00\x00\xb4\x00\x00\x00\xb4':
            raise ValueError('Unreviewed brand PNG.')
        return
    if path == 'web/defiguru-brain.webp':
        if (len(data) != 187316 or sha(data) != BRAND[path] or
                data[:4] != b'RIFF' or data[8:12] != b'WEBP' or
                int.from_bytes(data[4:8], 'little') != len(data) - 8 or
                data[12:16] != b'VP8 ' or int.from_bytes(data[16:20], 'little') != len(data) - 20 or
                data[23:26] != b'\x9d\x01\x2a' or
                int.from_bytes(data[26:28], 'little') & 0x3fff != 1000 or
                int.from_bytes(data[28:30], 'little') & 0x3fff != 1000):
            raise ValueError('Unreviewed DeFiGuru brand WebP.')
        return
    if len(data) > MAX_FILE or b'\0' in data:
        raise ValueError('Oversized or binary publication input: ' + path)
    try:
        data.decode('utf-8', errors='strict')
    except UnicodeError:
        raise ValueError('Non-text publication input: ' + path) from None
    if any(re.search(pattern, data) for pattern in SECRET_PATTERNS):
        raise ValueError('Credential pattern found; content suppressed: ' + path)
    if path in BRAND and sha(data) != BRAND[path]:
        raise ValueError('Brand artwork differs from the reviewed owner-supplied asset.')


def policy_rows(data):
    if len(data) > 65536:
        raise ValueError('Publication policy is oversized.')
    value = json.loads(data)
    if not isinstance(value, dict) or set(value) != {'schema', 'files'} or value['schema'] != 'yldx.web-publication-policy.v1':
        raise ValueError('Unknown publication policy.')
    rows = value['files']
    if not isinstance(rows, list) or not 1 <= len(rows) <= MAX_FILES:
        raise ValueError('Unsupported publication membership.')
    paths = set()
    for row in rows:
        if not isinstance(row, dict) or set(row) != {'source', 'path', 'license'}:
            raise ValueError('Invalid publication entry.')
        safe_path(row['source']); safe_path(row['path'])
        if (row['source'] in PUBLIC_CONTAINER_RECIPES or row['path'] in PUBLIC_CONTAINER_RECIPES) and row['source'] != row['path']:
            raise ValueError('Public container recipe paths cannot be renamed.')
        if SERVICE_ICONS in (row['source'], row['path']) and row['path'] != row['source']:
            raise ValueError('The reviewed service atlas PNG path cannot be renamed.')
        if any(name in (row['source'], row['path']) and row['path'] != row['source'] for name in ('web/defiguru-brain.webp', STRATEGIST)):
            raise ValueError('The reviewed brand WebP path cannot be renamed.')
        if row['path'] in paths or row['path'] == MANIFEST:
            raise ValueError('Duplicate or reserved publication path.')
        paths.add(row['path'])
        expected = 'LicenseRef-YLDX-Brand' if row['source'] in BRAND else THIRD_PARTY.get(row['source'], 'Apache-2.0')
        if row['license'] != expected:
            raise ValueError('Unexpected path license classification.')
    required = {'README.md', 'LICENSE', 'NOTICE', 'SECURITY.md', 'package.json',
                'web/mark.svg', 'web/wordmark.svg', 'tool/verify_public_source.py'}
    if not required <= paths:
        raise ValueError('Required publication material is missing.')
    return sorted(rows, key=lambda row: row['path'])


def git(repo, *args):
    result = subprocess.run(['git', '--no-replace-objects', *args], cwd=repo, capture_output=True, timeout=30)
    if result.returncode:
        raise ValueError('Cannot read the selected Git source; details suppressed.')
    return result.stdout


def snapshot(repo, revision='HEAD'):
    commit = git(repo, 'rev-parse', '--verify', '--end-of-options', revision + '^{commit}').decode().strip()
    if not re.fullmatch(r'[0-9a-f]{40}', commit):
        raise ValueError('Unsupported Git commit identity.')
    tree = git(repo, 'rev-parse', commit + '^{tree}').decode().strip()
    members = {}
    for record in git(repo, 'ls-tree', '-r', '-z', commit).split(b'\0'):
        if not record:
            continue
        meta, raw_path = record.split(b'\t', 1)
        mode, kind, blob = meta.decode('ascii').split()
        members[raw_path.decode('utf-8')] = (mode, kind, blob)

    def read(source):
        mode, kind, blob = members.get(source, ('', '', ''))
        if mode not in ('100644', '100755') or kind != 'blob':
            raise ValueError('Missing, linked or non-file source: ' + source)
        size = int(git(repo, 'cat-file', '-s', blob).decode('ascii').strip())
        if size > file_limit(source):
            raise ValueError('Oversized publication input: ' + source)
        data = git(repo, 'cat-file', 'blob', blob)
        scan(source, data)
        return data, mode, blob

    policy, _, _ = read(POLICY)
    rows = policy_rows(policy)
    payload, inventory, total = {}, [], 0
    for row in rows:
        data, mode, blob = read(row['source'])
        total += len(data)
        if total > MAX_TOTAL:
            raise ValueError('Publication exceeds the total size bound.')
        payload[row['path']] = (data, int(mode, 8))
        inventory.append({**row, 'bytes': len(data), 'sha256': sha(data),
                          'gitBlob': blob, 'mode': mode})
    manifest = {
        'schema': 'yldx.web-publication.v1', 'sourceCommit': commit, 'sourceTree': tree,
        'policySha256': sha(policy), 'scope': 'web source only; native mobile excluded',
        'files': inventory,
        'exclusions': ['mobile source and SDKs pending their separate publication review',
                       'Git history, environment files, infrastructure handoffs, keys, vaults, devices and caches'],
        'credentialScan': 'No known credential patterns matched; not proof of absence of every secret.',
        'integrityOnly': True,
    }
    payload[MANIFEST] = ((json.dumps(manifest, indent=2, sort_keys=True) + '\n').encode(), 0o100644)
    return payload, manifest


def archive_bytes(payload):
    output = io.BytesIO()
    with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name, (data, mode) in sorted(payload.items()):
            info = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = mode << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, data)
    return output.getvalue()


def publish_archive(destination, data, repo):
    destination = Path(destination)
    if not destination.is_absolute() or destination.suffix != '.zip' or '..' in destination.parts:
        raise ValueError('Output must be a new absolute .zip path outside the repository.')
    if destination.exists() or destination.is_symlink() or any(p.is_symlink() for p in destination.parents):
        raise ValueError('Output already exists or uses a symlink.')
    parent = destination.parent.resolve(strict=True)
    if parent == repo.resolve() or repo.resolve() in parent.parents:
        raise ValueError('Output must be outside the repository.')
    expected = parent.stat()
    directory = os.open(parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    temporary = '.yldx-public-' + secrets.token_hex(16)
    try:
        opened = os.fstat(directory)
        if (opened.st_dev, opened.st_ino) != (expected.st_dev, expected.st_ino):
            raise ValueError('Output directory changed.')
        fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=directory)
        with os.fdopen(fd, 'wb') as output:
            output.write(data); output.flush(); os.fsync(output.fileno())
        os.link(temporary, destination.name, src_dir_fd=directory, dst_dir_fd=directory, follow_symlinks=False)
    finally:
        try:
            os.unlink(temporary, dir_fd=directory)
        except FileNotFoundError:
            pass
        os.close(directory)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--revision', default='HEAD')
    parser.add_argument('--output', help='New absolute .zip path; omission performs a read-only check.')
    args = parser.parse_args()
    repo = Path(__file__).resolve().parent.parent
    try:
        payload, manifest = snapshot(repo, args.revision)
        data = archive_bytes(payload)
        if args.output:
            publish_archive(args.output, data, repo)
        print(json.dumps({'status': 'EXPORT_WRITTEN' if args.output else 'SOURCE_CHECKED',
                          'sourceCommit': manifest['sourceCommit'], 'files': len(manifest['files']),
                          'zipBytes': len(data), 'zipSha256': sha(data),
                          'mobileIncluded': False, 'publicVisibilityChanged': False}))
    except (ValueError, OSError, subprocess.SubprocessError, json.JSONDecodeError) as error:
        print(json.dumps({'status': 'REJECTED', 'reason': str(error) if isinstance(error, ValueError) else 'Source/output unavailable; details suppressed.'}))
        return 2
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
