"""Synthesise the narration with Piper and write durations.json.
   Voice: Alba (en_GB, medium), University of Edinburgh CSTR, CC BY 4.0. Synthesised speech, not a person.
   PIPER_PY=<dir with piper installed>  VOICE=<path to .onnx>  OUT=<dir>  FFMPEG=<ffmpeg>"""
import json, os, subprocess, sys, wave
here = os.path.dirname(os.path.abspath(__file__))
out = os.environ.get('OUT', os.path.join(here, '..', '..', '.film-work', 'audio'))
voice = os.environ['VOICE']
os.makedirs(out, exist_ok=True)
lines = json.load(open(os.path.join(here, 'narration.json'), encoding='utf-8'))
durs = {}
env = dict(os.environ); env['PYTHONPATH'] = os.environ.get('PIPER_PY', '') + os.pathsep + env.get('PYTHONPATH', '')
for l in lines:
    wav = os.path.join(out, l['id'] + '.wav')
    subprocess.run([sys.executable, '-m', 'piper', '-m', voice, '-f', wav, '--length-scale', os.environ.get('LENGTH', '1.08'), '--', l['text']], check=True, env=env, capture_output=True)
    with wave.open(wav) as w: durs[l['id']] = round(w.getnframes() / w.getframerate(), 3)
    print(l['id'], durs[l['id']])
json.dump(durs, open(os.path.join(here, 'durations.json'), 'w'), indent=2)
