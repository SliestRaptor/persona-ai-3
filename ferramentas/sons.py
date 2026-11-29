"""Turn the ElevenLabs takes into the app's recorded sounds (public/sons/<id>.mp3).

Usage:  python ferramentas/sons.py <folder with the takes>

The takes are named <sound>-<n>.mp3 (as downloaded from the ElevenLabs flow). For each app sound this
picks the take in CHOSEN, cuts the silence before it, keeps at most MAX seconds with a fade at the end,
and evens out the loudness so a chime and a thunder sit at the same comfortable level, low like the
synthesized sounds (a chat read at night). Needs ffmpeg and numpy.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 48000
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'sons'

# Picked by measuring (onset, length, loudness, brightness), not by ear: see docs/como-funciona.md, section 30.
# id: (take, max seconds, target loudness of the sounding part in dBFS RMS)
# 7.2.1: the interface sounds are the "ui-" takes (abstract app sounds, asked for after the realistic
# first set: a page turning for a new version felt wrong). The thunder stays realistic: it is the story's
# storm, not an interface sound.
CHOSEN = {
    'send': ('ui-send-1', 0.5, -27),
    'receive': ('ui-receive-3', 0.7, -27),
    'phone': ('ui-phone-1', 0.45, -27),
    'achievement': ('ui-achievement-2', 0.8, -26),
    'coin': ('ui-coin-2', 0.6, -27),
    'error': ('ui-error-2', 0.42, -26),
    'initiative': ('ui-initiative-2', 0.5, -27),
    'closer': ('ui-closer-2', 1.1, -27),
    'distant': ('ui-distant-3', 0.95, -27),
    'delete': ('ui-delete-1', 0.55, -27),
    'version': ('ui-version-1', 0.2, -27),
    'created': ('ui-created-3', 0.85, -26),
    'thunder': ('thunder-1', 4.0, -28),
}
PEAK_CEILING_DB = -6.0


def decode(path: Path) -> np.ndarray:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def db(x: float) -> float:
    return 20 * np.log10(max(x, 1e-9))


def prepare(x: np.ndarray, max_s: float, target_db: float) -> np.ndarray:
    peak = float(np.abs(x).max())
    win = int(SR * 0.005)
    env = np.sqrt((x[: len(x) // win * win].reshape(-1, win) ** 2).mean(axis=1))
    loud = np.where(env > peak * 10 ** (-40 / 20))[0]
    start = max(0, loud[0] * win - int(SR * 0.005)) if len(loud) else 0
    y = x[start: start + int(SR * max_s)]
    # Fade in 4 ms (no click) and fade out over the last quarter (never a cut tail).
    fin = min(len(y), int(SR * 0.004))
    y[:fin] *= np.linspace(0, 1, fin)
    fout = max(int(len(y) * 0.25), int(SR * 0.04))
    y[-fout:] *= np.linspace(1, 0, fout) ** 2
    # Level: RMS of the part that sounds, then a ceiling on the peak.
    active = y[np.abs(y) > float(np.abs(y).max()) * 0.05]
    rms = float(np.sqrt((active ** 2).mean())) if len(active) else 1e-9
    gain = 10 ** ((target_db - db(rms)) / 20)
    y = y * gain
    peak = float(np.abs(y).max())
    ceiling = 10 ** (PEAK_CEILING_DB / 20)
    if peak > ceiling:
        y *= ceiling / peak
    return y


def encode(y: np.ndarray, dest: Path) -> None:
    subprocess.run(
        ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', str(dest)],
        input=y.astype(np.float32).tobytes(),
        check=True,
    )


def main() -> None:
    takes = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    for sound, (take, max_s, target) in CHOSEN.items():
        y = prepare(decode(takes / f'{take}.mp3'), max_s, target)
        dest = OUT / f'{sound}.mp3'
        encode(y, dest)
        print(f'{sound:12} {take:14} {len(y) / SR:4.2f} s  pico {db(float(np.abs(y).max())):6.1f} dB  {dest.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
