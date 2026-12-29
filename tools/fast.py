"""Build lightweight streams without touching original MP4s."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import os
import subprocess
import sys

MEDIA = Path(__file__).resolve().parents[1]/'gallery/media'


def encode(key):
    original = MEDIA / (key + '.mp4')
    target = MEDIA / (key + '-fast.mp4')
    if target.exists() and target.stat().st_mtime_ns >= original.stat().st_mtime_ns:
        return
    tmp = target.with_name(f'.{key}-{os.getpid()}.partial.mp4')
    try:
        subprocess.run([
            'ffmpeg','-loglevel','error','-nostdin','-y','-threads','3','-i',str(original),
            '-vf','scale=1280:720:flags=lanczos','-an','-c:v','libx264','-threads','4',
            '-preset','fast','-crf','24','-maxrate','1500k','-bufsize','2100k',
            '-g','48','-pix_fmt','yuv420p','-movflags','+faststart',str(tmp)
        ],check=True)
        tmp.replace(target)
        print(key, original.stat().st_size, target.stat().st_size, flush=True)
    finally:
        tmp.unlink(missing_ok=True)


if __name__ == '__main__':
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(encode,sys.argv[1:]))
