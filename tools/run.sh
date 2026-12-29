#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export VIDEO_CAP_ROOT="${VIDEO_CAP_ROOT:-$(dirname "$PWD")/video-cap-v1}"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENCV_FFMPEG_THREADS=2
exec "$VIDEO_CAP_ROOT/work/venv/bin/python" tools/export.py "$@"
