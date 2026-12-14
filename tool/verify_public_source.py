#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Check an extracted public snapshot against a trusted publication manifest."""
import hashlib
import json
from pathlib import Path
import re
import stat
import sys
import zlib

MANIFEST = 'PUBLICATION-MANIFEST.json'
MAX_FILES = 384
PUBLIC_CONTAINER_RECIPES = {'deploy/Dockerfile.wallet', 'deploy/Dockerfile.wallet.dockerignore'}
SERVICE_ICONS = 'web/service-icons-3d.png'
SERVICE_ICONS_SHA256 = '4a409f6823370ea2f052bf0c0f7c66ab33f1b9e6e36f50e3881a409ab8dbe875'
MAX_SERVICE_ICONS_FILE = 2 * 1024 * 1024
STRATEGIST = 'web/defiguru-strategist.webp'
STRATEGIST_SHA256 = 'c2cead7191652a6150cb419490857abde3d2002d2a70a8b261b8941b17e21afc'


def file_limit(path):
    return MAX_SERVICE_ICONS_FILE if path == SERVICE_ICONS else 1048576


def verify_service_icons(data):
    if (len(data) != 1931995 or len(data) > MAX_SERVICE_ICONS_FILE or
            hashlib.sha256(data).hexdigest() != SERVICE_ICONS_SHA256 or
            data[:16] != b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR' or
            int.from_bytes(data[16:20], 'big') != 1619 or
            int.from_bytes(data[20:24], 'big') != 971 or
            data[24:29] != b'\x08\x06\x00\x00\x00' or
            data[29:33] != zlib.crc32(data[12:29]).to_bytes(4, 'big')):
        raise ValueError('Unreviewed YLDX service atlas PNG.')


def verify_strategist(data):
    if (len(data) != 99828 or hashlib.sha256(data).hexdigest() != STRATEGIST_SHA256 or
            data[:4] != b'RIFF' or data[8:16] != b'WEBPVP8 ' or
            int.from_bytes(data[4:8], 'little') != len(data) - 8 or
            int.from_bytes(data[16:20], 'little') != len(data) - 20 or
            data[23:26] != b'\x9d\x01\x2a' or
            int.from_bytes(data[26:28], 'little') & 0x3fff != 900 or
            int.from_bytes(data[28:30], 'little') & 0x3fff != 900):
        raise ValueError('Unreviewed DeFiGuru strategist WebP.')


def verify(root):
    root = Path(root).resolve(strict=True)
    manifest_path = root / MANIFEST
    if manifest_path.is_symlink() or not manifest_path.is_file() or manifest_path.stat().st_size > 262144:
        raise ValueError('Missing or unsafe manifest.')
    manifest = json.loads(manifest_path.read_text())
    if not isinstance(manifest, dict) or manifest.get('schema') != 'yldx.web-publication.v1' or manifest.get('integrityOnly') is not True:
        raise ValueError('Unknown manifest.')
    if any(not isinstance(manifest.get(field), str) or not re.fullmatch(r'[0-9a-f]{40}', manifest[field]) for field in ('sourceCommit', 'sourceTree')):
        raise ValueError('Invalid source identity.')
    rows = manifest.get('files')
    if not isinstance(rows, list) or not 1 <= len(rows) <= MAX_FILES:
        raise ValueError('Invalid membership.')
    expected, total = {MANIFEST}, 0
    for row in rows:
        if not isinstance(row, dict) or set(row) != {'source', 'path', 'license', 'bytes', 'sha256', 'gitBlob', 'mode'}:
            raise ValueError('Malformed file entry.')
        name = row.get('path')
        if not isinstance(name, str) or not re.fullmatch(r'[A-Za-z0-9._/-]{1,180}', name) or any(x in ('', '.', '..') for x in name.split('/')) or name in expected:
            raise ValueError('Invalid or duplicate path.')
        if name.startswith('deploy/') and name not in PUBLIC_CONTAINER_RECIPES:
            raise ValueError('Private deployment recipe in public snapshot.')
        if name.startswith(('mobile/', '.git/')) or name.startswith('/') or any(part.startswith('.env') for part in name.split('/')):
            raise ValueError('Private source in public snapshot.')
        if type(row['bytes']) is not int or not 0 <= row['bytes'] <= file_limit(name) or not isinstance(row['sha256'], str) or not re.fullmatch(r'[0-9a-f]{64}', row['sha256']):
            raise ValueError('Invalid file identity.')
        if not isinstance(row['gitBlob'], str) or not re.fullmatch(r'[0-9a-f]{40}', row['gitBlob']) or not isinstance(row['source'], str) or not re.fullmatch(r'[A-Za-z0-9._/-]{1,180}', row['source']):
            raise ValueError('Invalid source entry.')
        if row['source'].startswith('deploy/') and row['source'] not in PUBLIC_CONTAINER_RECIPES:
            raise ValueError('Private deployment recipe in public snapshot.')
        if (row['source'] in PUBLIC_CONTAINER_RECIPES or name in PUBLIC_CONTAINER_RECIPES) and row['source'] != name:
            raise ValueError('Public container recipe paths cannot be renamed.')
        if any(p in (row['source'], name) and row['source'] != name for p in (SERVICE_ICONS, STRATEGIST)):
            raise ValueError('The reviewed service atlas PNG path cannot be renamed.')
        expected.add(name)
        file = root / name
        if file.is_symlink() or not file.is_file() or any(p.is_symlink() for p in file.parents):
            raise ValueError('Non-regular source.')
        if file.stat().st_size > file_limit(name):
            raise ValueError('Oversized source.')
        data = file.read_bytes()
        total += len(data)
        if total > 16 * 1024 * 1024:
            raise ValueError('Oversized snapshot.')
        if len(data) > file_limit(name) or len(data) != row.get('bytes') or hashlib.sha256(data).hexdigest() != row.get('sha256'):
            raise ValueError('Source identity differs: ' + name)
        if name == STRATEGIST:
            verify_strategist(data)
        if name == SERVICE_ICONS:
            verify_service_icons(data)
        if row.get('mode') not in ('100644', '100755') or stat.S_IMODE(file.stat().st_mode) != (int(row['mode'], 8) & 0o777):
            raise ValueError('Source mode differs: ' + name)
        third_party = {'web/vendor-wallet/crypto-bundle.mjs': 'MIT', 'web/vendor-wallet/crypto-bundle.LICENSES.txt': 'MIT', 'web/vendor-wallet/esbuild-LICENSE.md': 'MIT', 'web/vendor-wallet/receive-qr.mjs': 'MIT OR Apache-2.0', 'web/vendor-wallet/receive-qr.LICENSES.txt': 'MIT OR Apache-2.0', 'test/support/qr-decoder-test.mjs': 'MIT OR Apache-2.0', 'test/support/qr-decoder-test.LICENSES.txt': 'MIT OR Apache-2.0', 'test/support/fake-indexeddb.LICENSES.txt': 'Apache-2.0'}
        expected_license = ('LicenseRef-YLDX-Brand' if name in ('web/mark.svg', 'web/wordmark.svg', 'web/ton-icon-180.png', 'web/defiguru-brain.webp', SERVICE_ICONS, STRATEGIST) else
                            'Apache-2.0 AND MIT AND BSD-3-Clause' if name in ('web/ton-codec-0.63.1.mjs', 'web/ton-codec-0.63.1.LICENSES.txt') else
                            'MIT' if name == 'tool/ton-codec/esbuild-LICENSE.md' else third_party.get(name, 'Apache-2.0'))
        if row.get('license') != expected_license:
            raise ValueError('Unknown license classification.')
    actual = set()
    for path in root.rglob('*'):
        relative = path.relative_to(root).as_posix()
        if relative == '.git' or relative.startswith('.git/'):
            continue
        if path.is_symlink():
            raise ValueError('Linked output.')
        if path.is_file():
            actual.add(relative)
    if actual != expected:
        raise ValueError('Unexpected or missing source files; build outputs must be kept outside this source verification.')
    return {'status': 'INTEGRITY_VERIFIED', 'files': len(rows), 'sourceCommit': manifest['sourceCommit'],
            'notice': 'Compare this manifest with a trusted copy; this is not a signature or security certification.'}


if __name__ == '__main__':
    try:
        print(json.dumps(verify(Path(__file__).resolve().parent.parent)))
    except (ValueError, OSError, json.JSONDecodeError):
        print(json.dumps({'status': 'REJECTED', 'reason': 'Source integrity verification failed.'}))
        sys.exit(2)
