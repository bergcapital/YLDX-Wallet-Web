# SPDX-License-Identifier: Apache-2.0
import copy
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zipfile
import io
import zlib

ROOT = Path(__file__).resolve().parents[2]


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


export = load('public_export', ROOT / 'tool/export_public_source.py')
verify = load('public_verify', ROOT / 'tool/verify_public_source.py')


class PublicSourceTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='yldx-source-tests-')
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name).resolve()
        self.repo = self.base / 'source'
        self.repo.mkdir()
        self.rows = []
        for name in ['README.md', 'LICENSE', 'NOTICE', 'SECURITY.md', 'package.json',
                     'web/mark.svg', 'web/wordmark.svg', 'tool/verify_public_source.py',
                     'web/app.mjs', export.POLICY]:
            self.rows.append({'source': name, 'path': name,
                              'license': 'LicenseRef-YLDX-Brand' if name in export.BRAND else 'Apache-2.0'})
            value = ((ROOT / name).read_bytes() if name in export.BRAND else
                     b'{"name":"fixture"}\n' if name.endswith('.json') else b'fixture text\n')
            self.put(name, value)
        self.write_policy()
        self.git('init', '--quiet')
        self.commit()

    def put(self, name, data):
        file = self.repo / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(data)

    def git(self, *args):
        # Disposable repositories must not spawn background maintenance that
        # can recreate pack files while TemporaryDirectory removes the fixture.
        return subprocess.check_output(['git', '-c', 'gc.auto=0', '-c',
                                        'maintenance.auto=false', *args],
                                       cwd=self.repo, stderr=subprocess.DEVNULL).decode().strip()

    def commit(self):
        self.git('add', '--all')
        self.git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
                 'commit', '--quiet', '-m', 'Fixture source')
        return self.git('rev-parse', 'HEAD')

    def write_policy(self):
        self.put(export.POLICY, (json.dumps({'schema': 'yldx.web-publication-policy.v1',
                                          'files': self.rows}) + '\n').encode())

    def snapshot(self):
        return export.snapshot(self.repo)

    def extracted(self):
        payload, manifest = self.snapshot()
        folder = self.base / 'extracted'
        folder.mkdir()
        for name, (data, mode) in payload.items():
            path = folder / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            path.chmod(mode & 0o777)
        return folder, manifest

    def test_export_reads_pinned_git_objects_and_ignores_dirty_and_untracked_secrets(self):
        commit = self.git('rev-parse', 'HEAD')
        old = (self.repo / 'web/app.mjs').read_bytes()
        self.put('web/app.mjs', b'dirty local data never exported')
        self.put('mobile/vault.bin', b'not an input')
        self.put('.env', b'not an input')
        payload, manifest = self.snapshot()
        self.assertEqual(payload['web/app.mjs'][0], old)
        self.assertEqual(manifest['sourceCommit'], commit)
        self.assertFalse(any(name.startswith(('mobile/', '.git/')) or name == '.env' for name in payload))

    def test_dirty_policy_cannot_expand_the_pinned_export(self):
        self.rows.append({'source': '.env', 'path': '.env', 'license': 'Apache-2.0'})
        self.write_policy()
        payload, _ = self.snapshot()
        self.assertNotIn('.env', payload)

    def test_git_replace_commit_and_blob_cannot_change_pinned_export(self):
        first = self.git('rev-parse', 'HEAD')
        old_blob = self.git('rev-parse', first + ':web/app.mjs')
        self.put('web/app.mjs', b'replacement fixture')
        second = self.commit()
        new_blob = self.git('rev-parse', second + ':web/app.mjs')
        self.git('replace', first, second)
        self.git('replace', old_blob, new_blob)
        payload, manifest = export.snapshot(self.repo, first)
        self.assertEqual(manifest['sourceCommit'], first)
        self.assertEqual(payload['web/app.mjs'][0], b'fixture text\n')
        self.assertEqual(manifest['sourceTree'], self.git('--no-replace-objects', 'rev-parse', first + '^{tree}'))

    def test_archive_is_deterministic_and_preserves_git_modes(self):
        (self.repo / 'tool/verify_public_source.py').chmod(0o755)
        self.commit()
        payload, _ = self.snapshot()
        first = export.archive_bytes(payload)
        self.assertEqual(first, export.archive_bytes(payload))
        with zipfile.ZipFile(io.BytesIO(first)) as archive:
            self.assertIsNone(archive.testzip())
            self.assertEqual(archive.getinfo('tool/verify_public_source.py').external_attr >> 16, 0o100755)
            self.assertTrue(all(info.date_time == (1980, 1, 1, 0, 0, 0) for info in archive.infolist()))
            self.assertEqual(set(archive.namelist()), set(payload))

    def test_native_and_private_paths_are_rejected_even_if_policy_contains_them(self):
        for name in ['mobile/lib/main.dart', 'work/key.json', 'docs/DECISIONS.md',
                     'docs/HANDOFF.md', 'docs/MIGRATION-MAP.md', 'web/.env.production']:
            with self.subTest(path=name):
                with self.assertRaises(ValueError):
                    export.safe_path(name)

    def test_traversal_absolute_ambiguous_and_binary_names_are_rejected(self):
        for name in ['../web/app.mjs', '/web/app.mjs', 'web//app.mjs', 'web/./app.mjs',
                     'web/../app.mjs', 'web/a\\b.mjs', 'web/a:app.mjs', 'web/key.p12',
                     'web/secret.jks', '', 'web/\x00.mjs']:
            with self.subTest(path=repr(name)):
                with self.assertRaises(ValueError):
                    export.safe_path(name)

    def test_policy_rejects_duplicate_missing_and_unexpected_licenses(self):
        original = copy.deepcopy(self.rows)
        for rows in [original + [original[0]], original[1:],
                     [{**r, 'license': 'MIT'} if r['path'] == 'web/app.mjs' else r for r in original]]:
            with self.subTest(rows=len(rows)):
                with self.assertRaises(ValueError):
                    export.policy_rows(json.dumps({'schema': 'yldx.web-publication-policy.v1', 'files': rows}).encode())

    def test_explicit_384_file_boundary_is_shared_without_weakening_byte_limits(self):
        self.assertEqual(export.MAX_FILES, 384)
        self.assertEqual(verify.MAX_FILES, 384)
        self.assertEqual(export.MAX_TOTAL, 16 * 1024 * 1024)
        while len(self.rows) < 384:
            name = 'docs/boundary-' + str(len(self.rows)) + '.md'
            self.rows.append({'source': name, 'path': name, 'license': 'Apache-2.0'})
            self.put(name, b'public boundary fixture\n')
        self.write_policy()
        self.commit()
        self.assertEqual(len(export.policy_rows((self.repo / export.POLICY).read_bytes())), 384)
        folder, manifest = self.extracted()
        self.assertEqual(verify.verify(folder)['files'], 384)
        excessive = self.rows + [{'source': 'docs/one-too-many.md', 'path': 'docs/one-too-many.md', 'license': 'Apache-2.0'}]
        with self.assertRaisesRegex(ValueError, 'membership'):
            export.policy_rows(json.dumps({'schema': 'yldx.web-publication-policy.v1', 'files': excessive}).encode())
        manifest['files'].append(dict(manifest['files'][0]))
        (folder / verify.MANIFEST).write_text(json.dumps(manifest))
        with self.assertRaisesRegex(ValueError, 'membership'):
            verify.verify(folder)

    def test_only_exact_public_container_recipes_cross_deploy_boundary(self):
        for name in ['deploy/Dockerfile.wallet', 'deploy/Dockerfile.wallet.dockerignore']:
            self.assertEqual(export.safe_path(name), name)
            self.put(name, b'public container recipe fixture\n')
            self.rows.append({'source': name, 'path': name, 'license': 'Apache-2.0'})
        for name in ['deploy/compose.yml', 'deploy/Dockerfile.telegram-account',
                     'deploy/.env', 'deploy/Dockerfile.private', 'deploy/wallet.env']:
            with self.assertRaises(ValueError):
                export.safe_path(name)
        renamed = copy.deepcopy(self.rows)
        next(row for row in renamed if row['path'] == 'deploy/Dockerfile.wallet')['path'] = 'docs/renamed-recipe.md'
        with self.assertRaisesRegex(ValueError, 'renamed'):
            export.policy_rows(json.dumps({'schema': 'yldx.web-publication-policy.v1', 'files': renamed}).encode())
        self.write_policy()
        self.commit()
        folder, manifest = self.extracted()
        self.assertEqual(verify.verify(folder)['status'], 'INTEGRITY_VERIFIED')
        original = next(row for row in manifest['files'] if row['path'] == 'deploy/Dockerfile.wallet')
        original['path'] = 'deploy/Dockerfile.telegram-account'
        (folder / verify.MANIFEST).write_text(json.dumps(manifest))
        with self.assertRaisesRegex(ValueError, 'deployment recipe'):
            verify.verify(folder)

    def test_committed_symlink_is_not_followed(self):
        path = self.repo / 'web/app.mjs'
        path.unlink()
        path.symlink_to('../NOTICE')
        self.commit()
        with self.assertRaisesRegex(ValueError, 'linked'):
            self.snapshot()

    def test_known_credentials_rejected_without_disclosing_their_value(self):
        samples = [('dop_v1_' + 'a' * 64).encode(),
                   ('ghp_' + 'b' * 40).encode(),
                   ('github_pat_' + 'c' * 60).encode(),
                   b'postgresql://' + b'fixture:synthetic-password@invalid.example/db',
                   b'-----BEGIN ' + b'PRIVATE KEY-----']
        for sample in samples:
            with self.subTest(prefix=sample[:7]):
                with self.assertRaises(ValueError) as caught:
                    export.scan('web/app.mjs', sample)
                self.assertNotIn(sample.decode(), str(caught.exception))
                self.assertIn('suppressed', str(caught.exception))

    def test_brand_byte_changes_are_rejected(self):
        data = (self.repo / 'web/mark.svg').read_bytes()
        with self.assertRaisesRegex(ValueError, 'artwork'):
            export.scan('web/mark.svg', data + b' ')

    def test_oversized_blob_is_rejected_before_its_contents_are_read(self):
        self.put('web/app.mjs', b'a' * (export.MAX_FILE + 1))
        self.commit()
        with self.assertRaisesRegex(ValueError, 'Oversized'):
            self.snapshot()

    def test_total_bound_is_enforced(self):
        with patch.object(export, 'MAX_TOTAL', 1):
            with self.assertRaisesRegex(ValueError, 'total size'):
                self.snapshot()

    def test_new_output_is_atomic_and_existing_output_is_never_overwritten(self):
        target = self.base / 'public.zip'
        export.publish_archive(target, b'fixture', self.repo)
        self.assertEqual(target.read_bytes(), b'fixture')
        with self.assertRaises(ValueError):
            export.publish_archive(target, b'replacement', self.repo)
        self.assertEqual(target.read_bytes(), b'fixture')
        self.assertFalse(list(self.base.glob('.yldx-public-*')))

    def test_output_inside_checkout_relative_or_symlink_parent_is_rejected(self):
        link = self.base / 'linked'
        link.symlink_to(self.base, target_is_directory=True)
        for path in [self.repo / 'release.zip', Path('relative.zip'), link / 'release.zip', self.base / 'gate/../release.zip']:
            with self.subTest(path=str(path)):
                with self.assertRaises(ValueError):
                    export.publish_archive(path, b'fixture', self.repo)

    def test_extracted_snapshot_verifies_and_git_metadata_is_separate(self):
        folder, manifest = self.extracted()
        (folder / '.git').mkdir()
        (folder / '.git/config').write_text('local metadata not shipped')
        result = verify.verify(folder)
        self.assertEqual(result['status'], 'INTEGRITY_VERIFIED')
        self.assertEqual(result['sourceCommit'], manifest['sourceCommit'])

    def test_modified_or_missing_payload_is_rejected(self):
        folder, _ = self.extracted()
        path = folder / 'web/app.mjs'
        path.write_text('modified')
        with self.assertRaises(ValueError):
            verify.verify(folder)
        path.unlink()
        with self.assertRaises(ValueError):
            verify.verify(folder)

    def test_extra_unlisted_files_are_rejected(self):
        folder, _ = self.extracted()
        (folder / 'unlisted.txt').write_text('must not be present')
        with self.assertRaisesRegex(ValueError, 'Unexpected'):
            verify.verify(folder)

    def test_malformed_manifest_values_are_rejected(self):
        folder, original = self.extracted()
        values = [[], {**original, 'sourceCommit': None}, {**original, 'files': [None]}]
        for field, value in [('bytes', True), ('sha256', []), ('gitBlob', None), ('source', {}), ('mode', [])]:
            changed = copy.deepcopy(original)
            changed['files'][0][field] = value
            values.append(changed)
        for value in values:
            with self.subTest(value=str(type(value))):
                (folder / verify.MANIFEST).write_text(json.dumps(value))
                with self.assertRaises(ValueError):
                    verify.verify(folder)

    def test_linked_payload_is_rejected(self):
        folder, _ = self.extracted()
        path = folder / 'web/app.mjs'
        path.unlink(); path.symlink_to('../NOTICE')
        with self.assertRaises(ValueError):
            verify.verify(folder)

    def test_mode_mismatch_is_rejected(self):
        folder, _ = self.extracted()
        (folder / 'web/app.mjs').chmod(0o755)
        with self.assertRaisesRegex(ValueError, 'mode'):
            verify.verify(folder)

    def test_duplicate_manifest_member_is_rejected(self):
        folder, manifest = self.extracted()
        manifest['files'].append(manifest['files'][0])
        (folder / export.MANIFEST).write_text(json.dumps(manifest))
        with self.assertRaisesRegex(ValueError, 'duplicate'):
            verify.verify(folder)


    def test_exact_brain_binary_exports_with_separate_brand_license_and_verifies(self):
        name = 'web/defiguru-brain.webp'
        data = (ROOT / name).read_bytes()
        self.rows.append({'source': name, 'path': name, 'license': 'LicenseRef-YLDX-Brand'})
        self.put(name, data)
        self.write_policy()
        self.commit()
        payload, manifest = self.snapshot()
        self.assertEqual(payload[name][0], data)
        self.assertEqual(len(payload[name][0]), 187316)
        self.assertEqual(export.sha(payload[name][0]), export.BRAND[name])
        row = next(item for item in manifest['files'] if item['path'] == name)
        self.assertEqual(row['license'], 'LicenseRef-YLDX-Brand')
        with zipfile.ZipFile(io.BytesIO(export.archive_bytes(payload))) as archive:
            self.assertEqual(archive.read(name), data)
        folder, manifest = self.extracted()
        self.assertEqual(verify.verify(folder)['status'], 'INTEGRITY_VERIFIED')
        # A valid image manifest cannot turn brand artwork into Apache code.
        next(item for item in manifest['files'] if item['path'] == name)['license'] = 'Apache-2.0'
        (folder / export.MANIFEST).write_text(json.dumps(manifest))
        with self.assertRaisesRegex(ValueError, 'license'):
            verify.verify(folder)

    def test_exact_strategist_exports_verifies_and_cannot_reclassify_brand_license(self):
        name = export.STRATEGIST
        data = (ROOT / name).read_bytes()
        self.rows.append({'source': name, 'path': name, 'license': 'LicenseRef-YLDX-Brand'})
        self.put(name, data)
        self.write_policy()
        self.commit()
        payload, manifest = self.snapshot()
        self.assertEqual(payload[name][0], data)
        folder, manifest = self.extracted()
        self.assertEqual(verify.verify(folder)['status'], 'INTEGRITY_VERIFIED')
        next(row for row in manifest['files'] if row['path'] == name)['license'] = 'Apache-2.0'
        (folder / export.MANIFEST).write_text(json.dumps(manifest))
        with self.assertRaisesRegex(ValueError, 'license'):
            verify.verify(folder)

    def add_service_atlas(self):
        name = export.SERVICE_ICONS
        data = (ROOT / name).read_bytes()
        self.rows.append({'source': name, 'path': name, 'license': 'LicenseRef-YLDX-Brand'})
        self.put(name, data)
        self.write_policy()
        self.commit()
        return name, data

    def test_exact_large_service_atlas_exports_archives_and_verifies_under_brand_license(self):
        name, data = self.add_service_atlas()
        self.assertGreater(len(data), export.MAX_FILE)
        payload, manifest = self.snapshot()
        self.assertEqual(payload[name][0], data)
        self.assertEqual(len(data), 1931995)
        self.assertEqual(export.sha(data), export.BRAND[name])
        self.assertEqual(next(row for row in manifest['files'] if row['path'] == name)['license'],
                         'LicenseRef-YLDX-Brand')
        with zipfile.ZipFile(io.BytesIO(export.archive_bytes(payload))) as archive:
            self.assertEqual(archive.read(name), data)
        folder, _ = self.extracted()
        self.assertEqual(verify.verify(folder)['status'], 'INTEGRITY_VERIFIED')

    def test_service_atlas_over_two_mib_is_rejected_before_blob_contents_are_read(self):
        name, _ = self.add_service_atlas()
        self.put(name, b'x' * (export.MAX_SERVICE_ICONS_FILE + 1))
        self.commit()
        original_git = export.git
        reads = []

        def guarded_git(repo, *args):
            reads.append(args)
            return original_git(repo, *args)

        atlas_blob = self.git('rev-parse', 'HEAD:' + name)
        with patch.object(export, 'git', side_effect=guarded_git):
            with self.assertRaisesRegex(ValueError, 'Oversized'):
                self.snapshot()
        self.assertNotIn(('cat-file', 'blob', atlas_blob), reads)

    def test_service_atlas_verifier_rejects_rewritten_manifest_for_changed_bytes(self):
        name, data = self.add_service_atlas()
        folder, manifest = self.extracted()
        changed = data[:-1] + bytes([data[-1] ^ 1])
        (folder / name).write_bytes(changed)
        # A self-consistent manifest still cannot replace the independent asset pin.
        row = next(item for item in manifest['files'] if item['path'] == name)
        row['sha256'] = export.sha(changed)
        (folder / export.MANIFEST).write_text(json.dumps(manifest))
        with self.assertRaisesRegex(ValueError, 'atlas PNG'):
            verify.verify(folder)

    def test_service_atlas_verifier_rejects_source_alias_and_license_reclassification(self):
        name, _ = self.add_service_atlas()
        folder, original = self.extracted()
        for field, value, reason in [('source', 'web/app.mjs', 'renamed'),
                                     ('license', 'Apache-2.0', 'license')]:
            with self.subTest(field=field):
                manifest = copy.deepcopy(original)
                next(item for item in manifest['files'] if item['path'] == name)[field] = value
                (folder / export.MANIFEST).write_text(json.dumps(manifest))
                with self.assertRaisesRegex(ValueError, reason):
                    verify.verify(folder)



class TonPublicationBoundaryTests(unittest.TestCase):
    def test_only_exact_reviewed_brand_png_is_permitted(self):
        data = (ROOT / 'web/ton-icon-180.png').read_bytes()
        export.safe_path('web/ton-icon-180.png')
        export.scan('web/ton-icon-180.png', data)
        for bad in (data + b'x', data[:-1], data.replace(b'IHDR', b'JHDR', 1)):
            with self.assertRaises(ValueError):
                export.scan('web/ton-icon-180.png', bad)
        with self.assertRaises(ValueError):
            export.safe_path('web/unreviewed.png')

    def test_bundled_upstream_licenses_are_path_specific(self):
        rows = export.policy_rows((ROOT / export.POLICY).read_bytes())
        by_name = {row['source']: row for row in rows}
        self.assertEqual(by_name['web/ton-codec-0.63.1.mjs']['license'], 'Apache-2.0 AND MIT AND BSD-3-Clause')
        self.assertEqual(by_name['tool/ton-codec/esbuild-LICENSE.md']['license'], 'MIT')
        changed = copy.deepcopy(rows)
        next(row for row in changed if row['source'] == 'web/ton-codec-0.63.1.mjs')['license'] = 'Apache-2.0'
        with self.assertRaises(ValueError):
            export.policy_rows(json.dumps({'schema':'yldx.web-publication-policy.v1','files':changed}).encode())


class BrainPublicationBoundaryTests(unittest.TestCase):
    def test_only_exact_reviewed_brain_webp_bytes_and_path_are_permitted(self):
        name = 'web/defiguru-brain.webp'
        data = (ROOT / name).read_bytes()
        self.assertEqual(export.safe_path(name), name)
        export.scan(name, data)
        flipped = data[:-1] + bytes([data[-1] ^ 1])
        for bad in (data + b'x', data[:-1], flipped, b'not an image'):
            with self.subTest(length=len(bad)):
                with self.assertRaisesRegex(ValueError, 'WebP'):
                    export.scan(name, bad)
        for other in ['web/unreviewed.webp', 'web/neural-brain-v1.webp', 'web/another.png']:
            with self.subTest(path=other):
                with self.assertRaises(ValueError):
                    export.safe_path(other)
        # Renaming the binary to an otherwise supported text extension cannot
        # bypass text/binary rejection or move its publication-policy exception.
        with self.assertRaisesRegex(ValueError, 'binary'):
            export.scan('web/renamed-brain.mjs', data)
        rows = export.policy_rows((ROOT / export.POLICY).read_bytes())
        renamed = copy.deepcopy(rows)
        next(row for row in renamed if row['source'] == name)['path'] = 'web/renamed-brain.mjs'
        with self.assertRaisesRegex(ValueError, 'renamed'):
            export.policy_rows(json.dumps({'schema': 'yldx.web-publication-policy.v1', 'files': renamed}).encode())

    def test_brain_exception_checks_container_length_type_and_reviewed_dimensions_independently_of_the_pin(self):
        name = 'web/defiguru-brain.webp'
        data = (ROOT / name).read_bytes()
        self.assertEqual(data[:4], b'RIFF')
        self.assertEqual(data[8:16], b'WEBPVP8 ')
        self.assertEqual(int.from_bytes(data[4:8], 'little'), len(data) - 8)
        samples = []
        for offset, replacement in [(0, b'RIFX'), (4, (len(data) - 9).to_bytes(4, 'little')),
                                    (8, b'AVI '), (12, b'VP8L'),
                                    (16, (len(data) - 21).to_bytes(4, 'little')),
                                    (23, b'bad'), (26, (999).to_bytes(2, 'little')),
                                    (28, (999).to_bytes(2, 'little'))]:
            changed = bytearray(data)
            changed[offset:offset + len(replacement)] = replacement
            samples.append(bytes(changed))
        for bad in samples:
            with self.subTest(header=bad[:30].hex()):
                # Even a mistakenly updated hash pin does not admit a different
                # container, malformed declared lengths or a changed canvas.
                with patch.dict(export.BRAND, {name: export.sha(bad)}):
                    with self.assertRaisesRegex(ValueError, 'WebP'):
                        export.scan(name, bad)

    def test_brand_webp_does_not_weaken_existing_png_or_code_license_boundaries(self):
        name = 'web/defiguru-brain.webp'
        brain = (ROOT / name).read_bytes()
        png = (ROOT / 'web/ton-icon-180.png').read_bytes()
        export.scan('web/ton-icon-180.png', png)
        with self.assertRaisesRegex(ValueError, 'PNG'):
            export.scan('web/ton-icon-180.png', brain)
        with self.assertRaisesRegex(ValueError, 'WebP'):
            export.scan(name, png)
        rows = export.policy_rows((ROOT / export.POLICY).read_bytes())
        self.assertEqual(next(row for row in rows if row['source'] == name)['license'], 'LicenseRef-YLDX-Brand')
        for source in [name, 'web/app.mjs']:
            changed = copy.deepcopy(rows)
            next(row for row in changed if row['source'] == source)['license'] = ('Apache-2.0' if source == name else 'LicenseRef-YLDX-Brand')
            with self.assertRaisesRegex(ValueError, 'license'):
                export.policy_rows(json.dumps({'schema': 'yldx.web-publication-policy.v1', 'files': changed}).encode())


class ServiceAtlasPublicationBoundaryTests(unittest.TestCase):
    def test_only_exact_service_atlas_bytes_and_path_are_permitted(self):
        name = export.SERVICE_ICONS
        data = (ROOT / name).read_bytes()
        self.assertEqual(export.safe_path(name), name)
        export.scan(name, data)
        verify.verify_service_icons(data)
        for bad in [data[:-1], data + b'x', data[:-1] + bytes([data[-1] ^ 1]),
                    b'not a PNG', b'\x89PNG\r\n\x1a\n']:
            with self.subTest(length=len(bad)):
                with self.assertRaisesRegex(ValueError, 'atlas PNG'):
                    export.scan(name, bad)
                with self.assertRaisesRegex(ValueError, 'atlas PNG'):
                    verify.verify_service_icons(bad)
        for other in ['web/service-icons-3d-copy.png', 'web/service-icons-3d.webp',
                      'docs/service-icons-3d.png']:
            with self.subTest(path=other):
                with self.assertRaises(ValueError):
                    export.safe_path(other)
        with self.assertRaisesRegex(ValueError, 'binary'):
            export.scan('web/service-icons-3d.mjs', data)

    def test_service_atlas_header_is_checked_independently_of_the_hash_pin(self):
        name = export.SERVICE_ICONS
        data = (ROOT / name).read_bytes()
        changes = [(0, b'\x88'), (8, (12).to_bytes(4, 'big')), (12, b'JHDR'),
                   (16, (1620).to_bytes(4, 'big')), (20, (972).to_bytes(4, 'big')),
                   (24, b'\x10'), (25, b'\x02'), (26, b'\x01'), (27, b'\x01'),
                   (28, b'\x01'), (29, b'\x00\x00\x00\x00')]
        for offset, replacement in changes:
            changed = bytearray(data)
            changed[offset:offset + len(replacement)] = replacement
            if offset != 29:
                # Keep the header checksum valid so it cannot hide a missing
                # signature, dimensions, bit-depth or color-type check.
                changed[29:33] = zlib.crc32(changed[12:29]).to_bytes(4, 'big')
            bad = bytes(changed)
            with self.subTest(offset=offset):
                with patch.dict(export.BRAND, {name: export.sha(bad)}):
                    with self.assertRaisesRegex(ValueError, 'atlas PNG'):
                        export.scan(name, bad)
                with patch.object(verify, 'SERVICE_ICONS_SHA256', export.sha(bad)):
                    with self.assertRaisesRegex(ValueError, 'atlas PNG'):
                        verify.verify_service_icons(bad)

    def test_service_atlas_policy_rejects_destination_and_source_aliases(self):
        name = export.SERVICE_ICONS
        original = export.policy_rows((ROOT / export.POLICY).read_bytes())
        for field, value in [('path', 'web/service-icons-3d.mjs'),
                             ('path', 'docs/service-icons-3d.png'),
                             ('source', 'web/app.mjs')]:
            changed = copy.deepcopy(original)
            next(row for row in changed if row['path'] == name)[field] = value
            with self.subTest(field=field, value=value):
                with self.assertRaises(ValueError):
                    export.policy_rows(json.dumps({'schema': 'yldx.web-publication-policy.v1',
                                                   'files': changed}).encode())

    def test_service_atlas_size_exception_does_not_expand_other_inputs_or_brand_pins(self):
        name = export.SERVICE_ICONS
        self.assertEqual(export.file_limit(name), 2 * 1024 * 1024)
        self.assertEqual(verify.file_limit(name), 2 * 1024 * 1024)
        for other in ['web/app.mjs', 'web/service-icons-3d.mjs', 'web/ton-icon-180.png',
                      'web/defiguru-brain.webp']:
            with self.subTest(path=other):
                self.assertEqual(export.file_limit(other), 1024 * 1024)
                self.assertEqual(verify.file_limit(other), 1024 * 1024)
        oversized = b'x' * (1024 * 1024 + 1)
        with self.assertRaisesRegex(ValueError, 'Oversized'):
            export.scan('web/app.mjs', oversized)
        for other in ['web/defiguru-brain.webp', 'web/ton-icon-180.png',
                      'web/mark.svg', 'web/wordmark.svg']:
            export.scan(other, (ROOT / other).read_bytes())
        rows = export.policy_rows((ROOT / export.POLICY).read_bytes())
        row = next(item for item in rows if item['source'] == name)
        self.assertEqual(row, {'source': name, 'path': name, 'license': 'LicenseRef-YLDX-Brand'})
        changed = copy.deepcopy(rows)
        next(item for item in changed if item['source'] == name)['license'] = 'Apache-2.0'
        with self.assertRaisesRegex(ValueError, 'license'):
            export.policy_rows(json.dumps({'schema': 'yldx.web-publication-policy.v1',
                                           'files': changed}).encode())


class StrategistPublicationBoundaryTests(unittest.TestCase):
    def test_only_exact_path_bytes_and_container_are_accepted_by_independent_pins(self):
        name = export.STRATEGIST
        data = (ROOT / name).read_bytes()
        self.assertEqual(export.safe_path(name), name)
        export.scan(name, data)
        verify.verify_strategist(data)
        for bad in (data + b'x', data[:-1], data[:-1] + bytes([data[-1] ^ 1]), b'not an image'):
            with self.subTest(length=len(bad)):
                with self.assertRaisesRegex(ValueError, 'WebP'):
                    export.scan(name, bad)
                with self.assertRaisesRegex(ValueError, 'WebP'):
                    verify.verify_strategist(bad)
        for alias in ('web/strategist.webp', 'docs/defiguru-strategist.webp', 'web/defiguru-strategist.png'):
            with self.assertRaisesRegex(ValueError, 'boundary'):
                export.safe_path(alias)

    def test_updated_pin_cannot_admit_changed_webp_canvas_or_container(self):
        name = export.STRATEGIST
        data = (ROOT / name).read_bytes()
        for offset, replacement in [(0, b'RIFX'), (4, (len(data)-9).to_bytes(4, 'little')),
                                    (8, b'AVI '), (12, b'VP8L'),
                                    (16, (len(data)-21).to_bytes(4, 'little')),
                                    (23, b'bad'), (26, (899).to_bytes(2, 'little')),
                                    (28, (899).to_bytes(2, 'little'))]:
            bad = bytearray(data)
            bad[offset:offset+len(replacement)] = replacement
            bad = bytes(bad)
            with self.subTest(offset=offset):
                with patch.dict(export.BRAND, {name: export.sha(bad)}):
                    with self.assertRaisesRegex(ValueError, 'WebP'):
                        export.scan(name, bad)
                with patch.object(verify, 'STRATEGIST_SHA256', export.sha(bad)):
                    with self.assertRaisesRegex(ValueError, 'WebP'):
                        verify.verify_strategist(bad)

    def test_brand_policy_rejects_source_destination_aliases_and_apache_reclassification(self):
        rows = export.policy_rows((ROOT / export.POLICY).read_bytes())
        name = export.STRATEGIST
        self.assertEqual(next(row['license'] for row in rows if row['source'] == name), 'LicenseRef-YLDX-Brand')
        for field, value in [('path', 'web/app.mjs'), ('source', 'web/app.mjs'), ('license', 'Apache-2.0')]:
            changed = copy.deepcopy(rows)
            next(row for row in changed if row['source'] == name)[field] = value
            with self.assertRaises(ValueError):
                export.policy_rows(json.dumps({'schema':'yldx.web-publication-policy.v1', 'files':changed}).encode())


if __name__ == '__main__':
    unittest.main()
