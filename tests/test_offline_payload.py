"""Round-trip split binary data, legacy compatibility and fail-closed reads."""
import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from offline_payload import metadata_js,payload_html,read_embedded_pack,dump

class OfflinePayloadTests(unittest.TestCase):
    def setUp(self):
        self.pack={"manifest":{"id":"test"},"sprites":{},"images":{"a/b":"data:image/webp;base64,AA=="},"sounds":{"one":"data:audio/wav;base64,BB=="}}
        self.runtime={"width":1280}
    def page(self):
        return "<script>\n"+metadata_js(self.pack,self.runtime)+"</script>\n"+payload_html(self.pack)
    def test_round_trip(self):
        self.assertEqual(read_embedded_pack(self.page()),(self.pack,self.runtime))
        self.assertNotIn("data:image",metadata_js(self.pack,self.runtime))
    def test_legacy(self):
        self.assertEqual(read_embedded_pack("window.SnackDashAssetPack="+dump(self.pack)+";\nwindow.SnackDashRuntime="+dump(self.runtime)),(self.pack,self.runtime))
    def test_incomplete(self):
        with self.assertRaisesRegex(ValueError,"Incomplete"):
            read_embedded_pack(self.page().replace('data-sd-key="one"','data-missing-key="one"'))
    def test_duplicate(self):
        with self.assertRaisesRegex(ValueError,"duplicate"):
            read_embedded_pack(self.page()+payload_html(self.pack))
if __name__=="__main__":unittest.main()
