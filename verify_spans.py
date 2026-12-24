"""Optional offline ModernBERT check for two or more Lens IDs. No downloads."""
import argparse
import base64
import gzip
import itertools
import json
import re
from pathlib import Path


def decode_span(books, uid):
    key, start, size = uid.split("-")
    b = next((b for b in books if b["key"] == key), None)
    if b is None:
        raise ValueError("Unknown document revision")
    raw = b["text"].encode("utf-16-le")
    a, n = int(start) - b["offset"], int(size)
    if a < 0 or n <= 0 or (a + n) * 2 > len(raw):
        raise ValueError("Invalid UTF-16 interval")
    begin = len(raw[:a*2].decode("utf-16-le"))
    end = begin + len(raw[a*2:(a+n)*2].decode("utf-16-le"))
    return b["text"], begin, end


def token_positions(text, begin, end, offsets):
    if not 0 <= begin < end <= len(text):
        raise ValueError("Invalid target interval")
    required = {i for i in range(begin, end) if not text[i].isspace()}
    selected = []
    if not required:
        raise ValueError("Empty target")
    for i, (left, right) in enumerate(offsets):
        if left < right and right > begin and left < end:
            selected.append(i)
            required.difference_update(range(left, right))
    if required or not selected:
        raise ValueError("Tokenizer did not cover the full target")
    return selected


def prepare(tokenizer, text, begin, end, limit=256):
    # Reduce context around the actual span. Never truncate the tokenizer output.
    margin = 640
    while True:
        lo = max(0, begin - margin)
        window = text[lo:end+margin]
        inputs = tokenizer(window, return_offsets_mapping=True, truncation=False,
                           return_tensors="pt")
        offsets = inputs.pop("offset_mapping")[0].tolist()
        if len(offsets) <= limit:
            return inputs, token_positions(window, begin-lo, end-lo, offsets)
        if not margin:
            raise ValueError("Target itself exceeds the token budget")
        margin //= 2


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ids", nargs="*", default=["Pd48afd9727-248730-6",
                                                     "Pd48afd9727-248744-6"])
    parser.add_argument("--model", help="Local ModernBERT directory or cached name")
    args = parser.parse_args()
    html = Path(__file__).with_name("PhilTrace-Lens.html").read_text(encoding="utf8")
    payload = re.search(r'const payload="([^"]+)"', html).group(1)
    books = json.loads(gzip.decompress(base64.b64decode(payload)))["books"]
    spans = [(uid, *decode_span(books, uid)) for uid in args.ids]
    if len({" ".join(t[a:z].lower().split()) for _, t, a, z in spans}) != 1:
        raise ValueError("Compare occurrences of a single term")
    for uid, text, a, z in spans:
        print(uid, " ".join((text[max(0,a-45):a]+"⟦"+text[a:z]+"⟧"+text[z:z+40]).split()))
    if not args.model:
        print("Checked source offsets only. Use --model for local inference.")
        return
    import torch
    from transformers import AutoModel, AutoTokenizer
    tokenizer = AutoTokenizer.from_pretrained(args.model, local_files_only=True, use_fast=True)
    model = AutoModel.from_pretrained(args.model, local_files_only=True).eval()
    if not tokenizer.is_fast or model.config.model_type != "modernbert":
        raise ValueError("ModernBERT and an offset-aware fast tokenizer required")
    vectors = {}
    with torch.inference_mode():
        for uid, text, a, z in spans:
            inputs, indices = prepare(tokenizer, text, a, z)
            vector = model(**inputs).last_hidden_state[0, indices].float().mean(dim=0)
            if not torch.isfinite(vector).all() or vector.norm() < 1e-8:
                raise ValueError("Invalid hidden state")
            print(uid, "target subwords", indices)
            vectors[uid] = vector / vector.norm()
    for p, q in itertools.combinations(vectors, 2):
        print(p, q, "cosine", float(vectors[p] @ vectors[q]))


if __name__ == "__main__":
    main()

