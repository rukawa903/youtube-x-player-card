"""Generate the site with synthetic values and check its initial HTML."""
from html.parser import HTMLParser
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest
from urllib.parse import parse_qs, urlsplit


ROOT = Path(__file__).resolve().parents[1]
BASE = "https://example.org/player-test/"
VIDEO_ID = "TestOnly001"
CONFIG = {
    "baseUrl": BASE.rstrip("/"),
    "imageUrl": f"{BASE}card.jpg?v=1&size=large",
    "videoId": VIDEO_ID,
    "durationSeconds": 10,
    "title": 'MIX & "サンプル" <比較>',
    "description": "音声サンプル A & B",
    "twitterSite": "@Example_01",
}


class Document(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.in_head = False
        self.metadata = {}
        self.elements = []
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, raw_attrs):
        attrs = dict(raw_attrs)
        self.elements.append((tag, attrs))
        if tag == "head":
            self.in_head = True
        if tag == "meta" and self.in_head:
            key = attrs.get("name") or attrs.get("property")
            if key:
                self.metadata.setdefault(key, []).append(attrs["content"])

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False


class StaticTests(unittest.TestCase):
    def build(self, config):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        config_file = Path(tmp.name, "config.json")
        out = Path(tmp.name, "site")
        config_file.write_text(json.dumps(config), encoding="utf-8")
        proc = subprocess.run(
            ["node", str(ROOT / "build.mjs"), str(config_file), str(out)],
            text=True, capture_output=True,
        )
        return proc, out

    def test_share_page_metadata(self):
        proc, out = self.build(CONFIG)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        targets = {
            "a": f"https://www.youtube.com/embed/{VIDEO_ID}?playsinline=1",
            "b": f"{BASE}embed/b.html",
            "c": f"{BASE}embed/c.html",
            "d": f"{BASE}embed/d.html",
            "e": f"{BASE}embed/e.html",
            "f": None,
        }
        for variant, target in targets.items():
            with self.subTest(variant=variant):
                doc = Document(out / f"{variant}.html")
                expected = {
                    "twitter:card": "player" if target else "summary_large_image",
                    "twitter:title": f"{variant.upper()} | {CONFIG['title']}",
                    "twitter:description": CONFIG["description"],
                    "twitter:image": CONFIG["imageUrl"],
                    "twitter:site": CONFIG["twitterSite"],
                    "og:type": "website",
                    "og:title": f"{variant.upper()} | {CONFIG['title']}",
                    "og:description": CONFIG["description"],
                    "og:image": CONFIG["imageUrl"],
                    "og:url": f"{BASE}{variant}.html",
                }
                if target:
                    expected.update({
                        "twitter:player": target,
                        "twitter:player:width": "640",
                        "twitter:player:height": "360",
                    })
                self.assertEqual(
                    {key: values for key, values in doc.metadata.items()
                     if key.startswith(("twitter:", "og:"))},
                    {key: [value] for key, value in expected.items()},
                )
                self.assertFalse(any(tag == "script" for tag, _ in doc.elements))
        self.assertIn("User-agent: Twitterbot\nAllow: /", (out / "robots.txt").read_text())
        self.assertTrue((out / ".nojekyll").is_file())

    def test_embedding_parameters_and_fallback(self):
        proc, out = self.build({**CONFIG, "twitterSite": ""})
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertNotIn("twitter:site", Document(out / "b.html").metadata)
        for variant in ("b", "c", "d", "e"):
            with self.subTest(variant=variant):
                doc = Document(out / "embed" / f"{variant}.html")
                frames = [attrs for tag, attrs in doc.elements if tag == "iframe"]
                self.assertEqual(len(frames), 1)
                frame = frames[0]
                url = urlsplit(frame["src"])
                self.assertEqual((url.scheme, url.hostname, url.path),
                                 ("https", "www.youtube.com", f"/embed/{VIDEO_ID}"))
                self.assertEqual(doc.metadata["referrer"], ["strict-origin-when-cross-origin"])
                self.assertEqual(frame["referrerpolicy"], "strict-origin-when-cross-origin")
                self.assertIn("allowfullscreen", frame)
                self.assertNotIn("sandbox", frame)
                params = {"playsinline": ["1"]}
                scripts = [attrs["src"] for tag, attrs in doc.elements if tag == "script"]
                if variant != "b":
                    params.update(enablejsapi=["1"], origin=["https://example.org"], autoplay=["0"])
                self.assertEqual(parse_qs(url.query), params)
                self.assertEqual("autoplay" in frame["allow"].split("; "), variant in ("c", "d"))
                if variant == "e":
                    self.assertIn("autoplay 'none'", frame["allow"])
                self.assertEqual(scripts, [] if variant == "b" else ["../copy.js", "../player.js"])
                links = [attrs["href"] for tag, attrs in doc.elements if tag == "a"]
                self.assertIn(f"https://www.youtube.com/watch?v={VIDEO_ID}", links)
        self.assertFalse((out / "embed/f.html").exists())

    def test_dashboard_has_all_six_copy_targets_and_links(self):
        proc, out = self.build(CONFIG)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        doc = Document(out / "index.html")
        copies = [attrs["data-copy"] for tag, attrs in doc.elements if tag == "button"]
        self.assertEqual(copies, [f"url-{variant}" for variant in "abcdef"])
        urls = {attrs["id"]: attrs["value"] for tag, attrs in doc.elements if tag == "input"}
        self.assertEqual(urls, {f"url-{variant}": f"{BASE}{variant}.html" for variant in "abcdef"})
        links = [attrs["href"] for tag, attrs in doc.elements if tag == "a"]
        self.assertEqual(links.count("https://cards-dev.x.com/validator"), 6)
        self.assertIn("./embed/d.html", links)
        self.assertIn("./embed/e.html", links)

    def test_invalid_inputs_do_not_generate_pages(self):
        invalid = {
            "baseUrl": "http://example.org/play/",
            "imageUrl": "http://example.org/card.jpg",
            "videoId": "not-a-video-id",
            "durationSeconds": 10.1,
            "title": " ",
            "twitterSite": "invalid",
        }
        for key, value in invalid.items():
            with self.subTest(key=key):
                proc, out = self.build({**CONFIG, key: value})
                self.assertNotEqual(proc.returncode, 0)
                self.assertIn(key, proc.stderr)
                self.assertFalse(out.exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
