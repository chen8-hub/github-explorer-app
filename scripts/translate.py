"""英译中，仅在数据更新任务的本地 CPU 上运行，不上传文本。

Helsinki-NLP OPUS-MT en-zh (Apache-2.0), converted by Sams200 (CC BY 4.0).
https://huggingface.co/Helsinki-NLP/opus-mt-en-zh
https://huggingface.co/Sams200/opus-mt-en-zh
https://creativecommons.org/licenses/by/4.0/
"""
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
from urllib.request import urlopen


REV = "b86e9540537d109f999f23f0f6de71b99bd9ad0a"
BASE = f"https://huggingface.co/Sams200/opus-mt-en-zh/resolve/{REV}/"
# 只读取固定版本的模型参数、词表和分词器，禁止从仓库加载 Python 代码。
FILES = {
    "config.json": (8192, None),
    "shared_vocabulary.json": (2_000_000, None),
    "source.spm": (900_000, "5775ddc9e3ff2fae91554da56468ad35ff56edaba870fea74447bc7234bfdaa8"),
    "target.spm": (900_000, "81dc94efa84e4025ef38d25d5d07429fe41e3eb29d44003f1db6fe98487b0052"),
    "model.bin": (320_000_000, "0b0e8c79c0b88caa9187220f5abbb01ca79b989347d53e047862a185e53272ff"),
}


def validate(file, limit, digest):
    if not 0 < file.stat().st_size <= limit:
        raise ValueError(f"模型大小异常 {file.name}")
    if digest:
        with file.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                raise ValueError(f"校验失败 {file.name}")
    else:
        json.loads(file.read_text("utf8"))


def prepare(directory):
    directory.mkdir(parents=True, exist_ok=True)
    for name, (limit, digest) in FILES.items():
        file = directory / name
        if file.is_file():
            validate(file, limit, digest)
            continue
        part = directory / (name + ".part")
        with urlopen(BASE + name, timeout=60) as response, part.open("wb") as output:
            while chunk := response.read(1024 * 1024):
                output.write(chunk)
                if output.tell() > limit:
                    raise ValueError(f"模型过大 {name}")
        validate(part, limit, digest)
        part.replace(file)


def translate(directory, descriptions):
    import ctranslate2
    import sentencepiece

    src = sentencepiece.SentencePieceProcessor(model_file=str(directory / "source.spm"))
    tgt = sentencepiece.SentencePieceProcessor(model_file=str(directory / "target.spm"))
    engine = ctranslate2.Translator(str(directory), device="cpu", compute_type="int8",
                                   inter_threads=1, intra_threads=min(4, os.cpu_count() or 1))
    vocab = json.loads((directory / "shared_vocabulary.json").read_text("utf8"))
    # OPUS-MT 的英中模型需要指定目标语言，cmn_Hans 为简体普通话。
    prefix = [">>cmn_Hans<<"] if ">>cmn_Hans<<" in vocab else []
    for start in range(0, len(descriptions), 32):
        inputs = [prefix + src.encode(s, out_type=str) + ["</s>"]
                  for s in descriptions[start:start + 32]]
        results = engine.translate_batch(inputs, beam_size=2, max_decoding_length=192,
                                         no_repeat_ngram_size=4)
        yield from (tgt.decode(r.hypotheses[0]) for r in results)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(os.environ.get("TRANSLATOR_MODEL_DIR") or tmp) / REV
        prepare(folder)
        if "--prepare" not in sys.argv:
            rows = json.loads(sys.stdin.buffer.read())
            print(json.dumps(list(translate(folder, rows)), ensure_ascii=True))
