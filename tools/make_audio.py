"""依 data/audio-manifest.json 用 Kokoro 開源語音模型產生 MP3。

用法：python tools/make_audio.py <模型資料夾> [--jobs 4]
模型資料夾需有 kokoro-v1.0.onnx 與 voices-v1.0.bin（下載網址見 README）。
只會產生新增或內容有變動的音檔。需要 pip install kokoro-onnx soundfile，以及 ffmpeg。
"""
import argparse, json, os, subprocess, sys
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LETTERS = {"A": "ˈeɪ.", "B": "bˈiː.", "C": "sˈiː.", "D": "dˈiː."}
RATE = 24000
_k = None


def init(model_dir, threads):
    global _k
    import onnxruntime as ort
    from kokoro_onnx import Kokoro
    opt = ort.SessionOptions()
    opt.intra_op_num_threads = threads
    sess = ort.InferenceSession(str(Path(model_dir) / "kokoro-v1.0.onnx"), opt, providers=["CPUExecutionProvider"])
    _k = Kokoro.from_session(sess, str(Path(model_dir) / "voices-v1.0.bin"))


def make(item):
    import numpy as np
    parts = [np.zeros(int(RATE * 0.25), dtype="float32")]
    for seg in item["seg"]:
        lang = "en-gb" if seg["voice"].startswith("b") else "en-us"
        text = seg["text"].replace("’", "'").replace("“", '"').replace("”", '"')
        if "letter" in seg:
            # 選項字母要和句子一起合成；單獨合成一個字母時發音會失真
            ph = LETTERS[seg["letter"]] + " " + _k.tokenizer.phonemize(text, lang)
            a, _ = _k.create(ph, voice=seg["voice"], speed=0.95, lang=lang, is_phonemes=True)
        else:
            a, _ = _k.create(text, voice=seg["voice"], speed=0.95, lang=lang)
        gap = seg.get("gap", 0.2)
        parts += [a.astype("float32"), np.zeros(int(RATE * gap), dtype="float32")]
    pcm = np.concatenate(parts)
    pcm = pcm / max(0.01, float(abs(pcm).max())) * 0.89
    out = ROOT / "audio" / item["file"]
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
                    "-c:a", "libmp3lame", "-b:a", "48k", str(out)], input=pcm.tobytes(), check=True)
    return item["file"], item["key"], len(pcm) / RATE


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("model_dir")
    ap.add_argument("--jobs", type=int, default=4)
    args = ap.parse_args()
    items = json.loads((ROOT / "data" / "audio-manifest.json").read_text(encoding="utf8"))
    (ROOT / "audio").mkdir(exist_ok=True)
    lock_path = ROOT / "audio" / "lock.json"
    lock = json.loads(lock_path.read_text()) if lock_path.exists() else {}
    todo = [i for i in items if lock.get(i["file"]) != i["key"] or not (ROOT / "audio" / i["file"]).exists()]
    todo.sort(key=lambda i: -sum(len(s.get("text", "")) for s in i["seg"]))
    print(f"{len(todo)} / {len(items)} files to make", flush=True)
    total = 0
    threads = max(1, (os.cpu_count() or 4) // args.jobs - 1)
    with ProcessPoolExecutor(args.jobs, initializer=init, initargs=(args.model_dir, threads)) as ex:
        futs = [ex.submit(make, i) for i in todo]
        for n, f in enumerate(as_completed(futs), 1):
            name, key, sec = f.result()
            lock[name] = key
            total += sec
            if n % 25 == 0 or n == len(todo):
                lock_path.write_text(json.dumps(lock, indent=0, sort_keys=True))
                print(f"{n}/{len(todo)} {total/60:.1f} min of audio", flush=True)
