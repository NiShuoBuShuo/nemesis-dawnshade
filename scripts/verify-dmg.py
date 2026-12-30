"""Check Finder layout and test a standalone copy after ejecting the DMG."""
import pathlib
import subprocess
import sys
import tempfile
from ds_store import DSStore


def run(*args):
    subprocess.run(args, check=True)


with tempfile.TemporaryDirectory() as work:
    root = pathlib.Path(work)
    disk = root / "disk"
    disk.mkdir()
    run("hdiutil", "attach", "-readonly", "-nobrowse", "-mountpoint", disk, sys.argv[1])
    try:
        bundle, = disk.glob("*.app")
        app = root / bundle.name
        assert (disk / "Applications").readlink() == pathlib.Path("/Applications")
        with DSStore.open(str(disk / ".DS_Store"), "r") as store:
            icons = {e.filename: e.value for e in store if e.code == b"Iloc"}
        assert icons[app.name][0] < icons["Applications"][0]
        assert (disk / ".background.tiff").is_file()
        run("ditto", bundle, app)
    finally:
        run("hdiutil", "detach", disk)
    run("codesign", "--verify", "--deep", "--strict", app)
    run("plutil", "-extract", "LSMinimumSystemVersion", "raw", app / "Contents/Info.plist")
    exe = app / "Contents/MacOS/Electron"
    run("file", exe)
    run(exe, "--smoke")
