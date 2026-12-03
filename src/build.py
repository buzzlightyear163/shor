# python3 build.py src  -> inlines site.css and termkit.js into <dir>/index.html (from index.src.html)
import sys, pathlib, re
d = pathlib.Path(sys.argv[1]); s = (d / "index.src.html").read_text()
s = s.replace('<link rel="stylesheet" href="site.css">', "<style>\n" + (d / "site.css").read_text() + "</style>")
s = s.replace('<script src="termkit.js"></script>', "<script>\n" + (d / "termkit.js").read_text() + "</script>")
(d / "index.html").write_text(s); print("index.html", len(s), "bytes")
# SHOR: also inline the simulator
s = (d / "index.html").read_text().replace('<script src="sim.js"></script>', "<script>\n" + (d / "sim.js").read_text() + "</script>")
(d / "index.html").write_text(s); print("index.html (with sim.js)", len(s), "bytes")
