"""A narration with more than one voice (the narrator and a character), from ElevenLabs, with every word's timing:
public/<film>/voice.wav and src/films/<film>/words.json, the same outputs as voice.py.

python scripts/voice_multi.py --film <name> [--force] [--gap 0.15] [--tempo 1.0]

Reads src/films/<name>/lines.json: {"voices": {key: {voice_id, model, settings, filter?}}, "lines": [[key, text], ...]}.
Each line is one call to /with-timestamps, given the lines before and after it as previous_text/next_text so the
delivery flows; a voice's optional "filter" (an ffmpeg audio filter) colours it (a speaker, a phone). The lines are
trimmed to their words and joined with `gap` seconds between speakers. Cost: up to one credit a character, like
voice.py: quote it and get a yes first. Cached per line by a hash of its text, voice and neighbours, so a re-run
re-records only the lines that changed.
"""
import base64, hashlib, json, re, subprocess, sys, time
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from _common import Film, film_name, eleven

f = Film(film_name())
L = json.loads((f.src / 'lines.json').read_text(encoding='utf-8'))
VO, lines = L['voices'], L['lines']
gap = float(sys.argv[sys.argv.index('--gap') + 1]) if '--gap' in sys.argv else 0.15
tempo = float(sys.argv[sys.argv.index('--tempo') + 1]) if '--tempo' in sys.argv else 1.0  # the whole take faster (atempo), words follow
cache = f.out / 'lines'
cache.mkdir(parents=True, exist_ok=True)
SR = 44100


def words_of(al, t0):
    words, cur = [], None
    for ch, s, e in zip(al['characters'], al['character_start_times_seconds'], al['character_end_times_seconds']):
        if re.match(r"[\w'’]", ch):
            if cur is None:
                cur = {'w': '', 's': s - t0, 'e': e - t0, 'p': ''}
            cur['w'] += ch
            cur['e'] = e - t0
        else:
            if cur is not None:
                words.append(cur)
                cur = None
            if words and ch.strip():
                words[-1]['p'] += ch
    if cur:
        words.append(cur)
    return words


total_chars, t_start = 0, time.time()
segs = []
for i, (k, text) in enumerate(lines):
    V = VO[k]
    prev = ' '.join(t for _, t in lines[max(0, i - 2):i])
    nxt = ' '.join(t for _, t in lines[i + 1:i + 2])
    sig = hashlib.sha1(json.dumps([text, V, prev, nxt], sort_keys=True).encode()).hexdigest()[:12]
    jp, mp = cache / f'{i:02d}_{sig}.json', cache / f'{i:02d}_{sig}.mp3'
    if '--force' in sys.argv or not jp.exists():
        print(f'line {i} ({k}): {len(text)} characters to ElevenLabs')
        total_chars += len(text)
        body = {'text': text, 'model_id': V.get('model', 'eleven_multilingual_v2'), 'voice_settings': V.get('settings', {})}
        if prev:
            body['previous_text'] = prev
        if nxt:
            body['next_text'] = nxt
        res = eleven(f'/v1/text-to-speech/{V["voice_id"]}/with-timestamps?output_format=mp3_44100_128', body)
        mp.write_bytes(base64.b64decode(res['audio_base64']))
        jp.write_text(json.dumps(res['alignment']))
    al = json.loads(jp.read_text())
    st = al['character_start_times_seconds']
    en = al['character_end_times_seconds']
    a = max(0.0, min(st) - 0.04)
    b = max(en) + 0.06
    wav = cache / f'{i:02d}.wav'
    flt = f"atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS" + (',' + V['filter'] if V.get('filter') else '')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(mp), '-af', flt, '-ac', '1', '-ar', str(SR), str(wav)], check=True)
    segs.append((k, wav, words_of(al, a), b - a))

# join: a gap between different speakers, a shorter breath within one
lst = cache / 'concat.txt'
sil = cache / 'sil.wav'
words, t, parts = [], 0.0, []
for j, (k, wav, ws, dur) in enumerate(segs):
    if j:
        g = gap if k != segs[j - 1][0] else gap / 2
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'anullsrc=r={SR}:cl=mono', '-t', f'{g:.3f}', str(cache / f'gap{j:02d}.wav')], check=True)
        parts.append(cache / f'gap{j:02d}.wav')
        t += g
    parts.append(wav)
    for w in ws:
        words.append({'w': w['w'], 's': round(t + w['s'], 3), 'e': round(t + w['e'], 3), 'p': w['p'], 'who': k})
    t += dur
lst.write_text(''.join(f"file '{p}'\n" for p in parts))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst)] + (['-af', f'atempo={tempo}'] if tempo != 1 else []) + ['-ac', '1', '-ar', str(SR), str(f.voice)], check=True)
for w in words:
    w['s'], w['e'] = round(w['s'] / tempo, 3), round(w['e'] / tempo, 3)
t /= tempo
f.words.write_text(json.dumps(words, ensure_ascii=False, indent=1), encoding='utf-8')
print(f'{f.voice}: {t:.1f} s, {len(words)} words; {total_chars} characters sent this run ({time.time() - t_start:.0f} s)')
for w in words:
    print(f"{w['s']:6.2f}-{w['e']:5.2f} {w['who']} {w['w']}{w['p']}")
