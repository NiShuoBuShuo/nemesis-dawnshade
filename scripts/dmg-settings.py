import os

app = defines["bundle"]
files = [app]
symlinks = {"Applications": "/Applications"}
icon = os.path.join(app, "Contents/Resources/electron.icns")
background = defines["art"]
window_rect = ((180, 140), (720, 420))
icon_size = 104
text_size = 13
icon_locations = {os.path.basename(app): (111, 242), "Applications": (348, 242)}
format = "UDZO"
