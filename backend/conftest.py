"""Run every test file in its own process, as CI does: each one points LABOOK_HOME at its own temp
folder before importing the app, which only works if nothing imported the app earlier."""
import subprocess, sys
import pytest


class ScriptItem(pytest.Item):
    def runtest(self):
        r = subprocess.run([sys.executable, str(self.path)], cwd=self.path.parent, capture_output=True, text=True)
        if r.returncode:
            pytest.fail(r.stdout + r.stderr, pytrace=False)


class ScriptFile(pytest.File):
    def collect(self):
        yield ScriptItem.from_parent(self, name="script")


def pytest_pycollect_makemodule(module_path, parent):
    return ScriptFile.from_parent(parent, path=module_path)
