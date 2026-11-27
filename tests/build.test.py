import re
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class BuildTest(unittest.TestCase):
    def test_public_build_has_its_own_source_and_reproduces_artifact(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / 'index.html'
            subprocess.run(['python3', str(ROOT / 'tools/build.py'), '--output', str(output)],
                           cwd=tmp, check=True)
            html = output.read_text()
            self.assertEqual(output.read_bytes(), (ROOT / 'fleet-wish.html').read_bytes())
            self.assertNotRegex(html, r'<!-- (?:STYLES|RUNTIME|LICENSE) -->')
            self.assertEqual(len(re.findall(r'<script>', html)), 1)
            self.assertNotIn('ship-wish/v1', html)


if __name__ == '__main__':
    unittest.main()
