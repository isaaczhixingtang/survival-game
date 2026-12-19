"""Trim browser setup and later edge-case checks from the demonstration."""
import json
import os
from pathlib import Path
import subprocess

folder = Path(__file__).resolve().parent
result = json.loads((folder / 'browser-results.json').read_text())
ffmpeg = os.environ.get('FFMPEG_PATH', '/Users/isaac/Library/Caches/ms-playwright/ffmpeg-1013/ffmpeg-mac')
subprocess.run([
    ffmpeg, '-y', '-ss', str(max(0, result['flowStartSeconds'] - 0.5)),
    '-i', str(folder / 'admin-item-menu-raw.webm'),
    '-t', str(result['flowDurationMs'] / 1000 + 0.7),
    '-an', '-r', '15', '-c:v', 'libvpx-vp9', '-cpu-used', '8', '-row-mt', '1', '-threads', '4', '-b:v', '0', '-crf', '34',
    str(folder / 'admin-item-menu-demo.webm'),
], check=True)
