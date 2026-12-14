"""safe_filename: blocks path traversal in upload/download names."""
# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
from fastapi import HTTPException
from database import safe_filename


def test_safe_filename():
    assert safe_filename("my run.csv") == "my_run.csv"
    assert safe_filename("../../etc/passwd") == "passwd"
    assert safe_filename("/abs/path/x.res") == "x.res"
    assert safe_filename("..\\..\\win.ini") == "win.ini"
    for bad in ("", "..", ".", "a/.."):
        try:
            safe_filename(bad); assert False, bad
        except HTTPException as e:
            assert e.status_code == 400


if __name__ == "__main__":
    test_safe_filename(); print("ok")
