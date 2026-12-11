# SPDX-License-Identifier: Apache-2.0
"""Offline negative controls; tiny public bytes, no package downloads/tools."""
import importlib.util
import io
from pathlib import Path
import tarfile
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location('wallet_crypto_prepare', Path(__file__).resolve().parents[1] / 'prepare_web_wallet_crypto.py')
M = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(M)


def archive(entries):
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode='w:gz') as tar:
        for name, kind in entries:
            item = tarfile.TarInfo(name)
            if kind == 'link':
                item.type = tarfile.SYMTYPE
                item.linkname = '/tmp/forbidden'
                tar.addfile(item)
            else:
                item.size = len(kind)
                tar.addfile(item, io.BytesIO(kind))
    return raw.getvalue()


class PrepareTests(unittest.TestCase):
    def test_reproduction_rejects_changed_runtime_without_installing_or_downloading(self):
        names = {name: 'web/vendor-wallet/' + name for name in (
            'crypto-bundle.mjs', 'crypto-bundle.LICENSES.txt', 'esbuild-metafile.json',
            'runtime-source-lock.json', 'runtime-packages.json', 'receive-qr.mjs',
            'receive-qr-metafile.json', 'receive-qr-source-lock.json',
            'receive-qr.LICENSES.txt', 'extra-package-inventory.json')}
        for suffix in ('.mjs', '-metafile.json', '-source-lock.json'):
            names['qr-decoder-test' + suffix] = 'test/support/qr-decoder-test' + suffix
            names['fake-indexeddb-test' + suffix] = 'test/support/fake-indexeddb' + suffix
        names['fake-indexeddb-test.LICENSES.txt'] = 'test/support/fake-indexeddb.LICENSES.txt'
        with tempfile.TemporaryDirectory() as d:
            work = Path(d)
            (work / 'output').mkdir()
            for name, source in names.items():
                (work / 'output' / name).write_bytes((M.ROOT / source).read_bytes())
            self.assertEqual(len(M.verify_reproduction(work)), 17)
            (work / 'output/crypto-bundle.mjs').write_bytes(b'changed runtime')
            with self.assertRaises(ValueError):
                M.verify_reproduction(work)

    def test_extracts_only_bounded_ordinary_files_and_hashes_bytes(self):
        with tempfile.TemporaryDirectory() as d:
            rows = M.extract_archive(archive([('package/index.js', b'public')]), Path(d))
            self.assertEqual((Path(d) / 'index.js').read_bytes(), b'public')
            self.assertEqual(rows[0]['sha256'], M.sha(b'public'))

    def test_traversal_absolute_and_other_root_rejected(self):
        for name in ['package/../outside', '/package/x', 'other/x', 'package/a\\b', 'package//x']:
            with self.subTest(name=name), tempfile.TemporaryDirectory() as d:
                with self.assertRaises(ValueError):
                    M.extract_archive(archive([(name, b'public')]), Path(d))

    def test_symlinks_rejected(self):
        with tempfile.TemporaryDirectory() as d, self.assertRaises(ValueError):
            M.extract_archive(archive([('package/link', 'link')]), Path(d))

    def test_duplicate_members_rejected(self):
        with tempfile.TemporaryDirectory() as d, self.assertRaises(ValueError):
            M.extract_archive(archive([('package/a', b'a'), ('package/a', b'a')]), Path(d))

    def test_oversized_member_rejected_before_write(self):
        old = M.MAX_FILE
        try:
            M.MAX_FILE = 2
            with tempfile.TemporaryDirectory() as d, self.assertRaises(ValueError):
                M.extract_archive(archive([('package/a', b'public')]), Path(d))
        finally:
            M.MAX_FILE = old

    def test_registry_origin_is_fixed_https_without_userinfo(self):
        self.assertEqual(M.require_registry('https://registry.npmjs.org/qr/0.7.2'), 'https://registry.npmjs.org/qr/0.7.2')
        for url in ['http://registry.npmjs.org/a', 'https://registry.npmjs.org.evil/a', 'https://user@registry.npmjs.org/a', 'https://registry.npmjs.org:444/a', 'https://registry.npmjs.org/a#secret']:
            with self.subTest(url=url), self.assertRaises(ValueError):
                M.require_registry(url)


if __name__ == '__main__':
    unittest.main()
