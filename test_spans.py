import unittest
from verify_spans import token_positions, prepare, decode_span


class StrictSpanTest(unittest.TestCase):
    def test_repeated(self):
        text = "reason is reason"
        offsets = [(0,0), (0,3), (3,6), (7,9), (9,13), (13,16), (0,0)]
        self.assertEqual(token_positions(text,0,6,offsets),[1,2])
        self.assertEqual(token_positions(text,10,16,offsets),[4,5])
        with self.assertRaises(ValueError):
            token_positions(text,10,16,offsets[:5])
        with self.assertRaises(ValueError):
            token_positions(text,10,16,[])

    def test_utf16_source(self):
        text, a, z = decode_span([dict(key="v", text="📖 reason", offset=4)],"v-7-6")
        self.assertEqual(text[a:z],"reason")

    def test_target_near_tail(self):
        class Offsets(list):
            def tolist(self):
                return self
        def tokenizer(window, **opts):
            self.assertFalse(opts["truncation"])
            return {"offset_mapping":[Offsets((i,i+1) for i in range(len(window)))],
                    "window":window}
        data, positions = prepare(tokenizer,"a"*3000+"reason",3000,3006,32)
        self.assertEqual("".join(data["window"][i] for i in positions),"reason")
        with self.assertRaises(ValueError):
            prepare(tokenizer,"reason",0,6,4)

