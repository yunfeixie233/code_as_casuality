"""Build reviewable gallery teasers with the controller's original teaser pipeline."""
import argparse
from concurrent.futures import ProcessPoolExecutor, as_completed
import fcntl
import json
import os
from pathlib import Path
import shutil
import sys
import hashlib

import cv2

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
SITE = ROOT / "gallery"
BUILD = ROOT / ".build"
CAP = Path(os.environ.get("VIDEO_CAP_ROOT", ROOT.parent / "video-cap-v1")).resolve()
sys.path[:0] = [str(CAP), str(CAP / "src")]
from teaser.render import export_mp4
from teaser.render.verify_exports import check_mp4
from teaser.spec.schema import validate_spec

cv2.setNumThreads(1)
export_mp4.WEB_DIR = TOOLS / "teaser"
NOTES = json.loads((TOOLS/'annotations.json').read_text())
GROUPS = dict(G="General Editing", P="Real-World Physical Laws",
              R="Symbolic & Visual Reasoning", S="Scientific Domains",
              A="Anti-Physics Counterfactuals")
PICKS = json.loads((TOOLS / "cases.json").read_text())
MANIFESTS = ["shortlist80_640p/manifests/all_80_640p.jsonl",
             "shortlist20_genedit_640p/manifests/all_20_genedit_640p.jsonl"]

def time_source_comparisons(spec):
    if spec['mode'] != 't2v':
        # Hold each annotation for at least two seconds, even for late failures.
        frames = min(72, max(24, spec['failure']['pause_frame'] + 1))
        # Three 24 fps frames are exactly 125 ms. Preserve the frame boundary
        # when the teaser schema serializes durations to milliseconds.
        seconds = 2 + ((frames + 2) // 3) / 8
        spec['timings_s'].update(act0_source=seconds, act1_h3_fail=seconds)


def sources(key):
    general = key.startswith('G')
    manifest = CAP / 'work' / MANIFESTS[general]
    row = next(d for d in map(json.loads, manifest.read_text().splitlines()) if d['shortlist_id']==key)
    prefix = 's20_genedit_640p_' if general else 's80_640p_'
    h3, cap = [CAP/'work/runs'/(prefix+model)/'results'/row['case'] for model in ('minimax_h3','vcap_v2048')]
    return row,h3,cap

def link(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.exists() and dst.samefile(src):
        return
    tmp = dst.with_name('.'+dst.name+'.'+str(os.getpid()))
    tmp.unlink(missing_ok=True)
    try:
        os.link(src,tmp)
    except OSError:
        shutil.copyfile(src,tmp)
    os.replace(tmp,dst)

def write(path, data):
    tmp = path.with_suffix('.tmp.'+str(os.getpid()))
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n')
    tmp.replace(path)

def prepare(pick):
    key,title,hold,start,end,action = pick
    row,h3,cap = sources(key)
    summary = json.loads((cap/'summary.json').read_text())
    if summary.get('streaming_preliminary'):
        raise ValueError(f'{key} is awaiting final review')
    info = NOTES[key]
    code = (cap/'edit_video.py').read_text().splitlines()
    steps = []
    for number, note in info["steps"]:
        snippet = code[number-1].strip()
        if not snippet or len(snippet)>58 or snippet.startswith("#"):
            raise ValueError(f"Review program {key} line {number}: {snippet}")
        steps.append(dict(code=snippet, note=note))
    def region(box):
        x,y,r=box
        return dict(cx=x,cy=y,radius_norm=r)
    defects = [dict(roi=region(bad), caption=error, correct_roi=region(good), correction=fix)
               for bad,error,good,fix in info["pairs"]]
    media = dict(h3_baseline=str(h3/'minimax_h3_final.mp4'), draft=str(cap/'draft.mp4'),
                 final=str(cap/'video_cap_final.mp4'), write_mask=str(cap/'write_mask.mp4'),
                 noise_strength=str(cap/'noise_strength.mp4'))
    if row['task_mode']=='v2v':
        media["source"]=str(cap/'source.mp4') if (cap/'source.mp4').exists() else row['video_path']
    elif row['task_mode'] in ('i2v','it2v'):
        media['condition_image']=row['cond_image_path']
    spec=dict(case_id=key,title=title,domain=GROUPS[key[0]],benchmark=row['benchmark'],
              mode=row['task_mode'],media=media,objective_bold=info['prompt'],bold_phrases=info['bold'],
              failure=dict(pause_frame=hold,source="manual",defects=defects),
              code_panel=dict(lines=steps),vcap_label='Code as Causality',
              diffusion=dict(sigma_start=(summary.get("program") or {}).get("sigma_start") or .58))
    for k in ('h3_baseline','draft','final'):
        p=Path(spec['media'][k])
        if not p.is_file():raise FileNotFoundError(p)
        v=cv2.VideoCapture(str(p))
        n=int(v.get(cv2.CAP_PROP_FRAME_COUNT))
        v.release()
        if k=='h3_baseline': length=n
        if n!=length or not 0<=hold<n:raise ValueError((key,k,n,length,hold))
    spec=validate_spec(spec)
    time_source_comparisons(spec)
    spec["timings_s"]["act5_final_replay"]=length/24
    path=BUILD/key
    path.mkdir(parents=True,exist_ok=True)
    write(path/'spec.json',spec)
    return spec

def poster(video, n, target):
    v=cv2.VideoCapture(str(video))
    v.set(cv2.CAP_PROP_POS_FRAMES,n)
    ok,frame=v.read()
    v.release()
    if not ok:raise ValueError(f'Cannot decode {video} at frame {n}')
    width=1280 if target.name=='poster.jpg' else 320
    frame=cv2.resize(frame,(width,round(width*frame.shape[0]/frame.shape[1])),interpolation=cv2.INTER_AREA)
    if not cv2.imwrite(str(target),frame,[cv2.IMWRITE_JPEG_QUALITY,92]):
        raise OSError(target)

def render(pick,audit):
    key=pick[0]
    spec=prepare(pick)
    base=BUILD/key
    tmp=base/'render.mp4'
    res=export_mp4.export_teaser_mp4(base/'spec.json',tmp,audit_dir=base/'audit',audit_only=audit,crf=17)
    if not audit:res['out_mp4']=str(base/'teaser.mp4')
    write(base/('audit.json' if audit else 'checks.json'),res)
    problems=res['layout_issues'] or (not audit and check_mp4(tmp))
    if problems:raise ValueError(f'{key}: {problems}')
    if not audit:
        timing=spec['timings_s']
        poster(tmp,round(24*(timing['act0_source']+timing['act1_h3_fail']-1.15)),base/'poster.jpg')
        poster(spec['media']['final'],pick[2],base/'thumb.jpg')
        tmp.replace(base/'teaser.mp4')
    return key

def publish(key):
    base=BUILD/key
    for leaf,suffix in [('teaser.mp4','.mp4'),('poster.jpg','.jpg'),('thumb.jpg','-thumb.jpg')]:
        link(base/leaf,SITE/'media'/(key+suffix))
    print('Built',key,flush=True)

def catalog():
    data=[]
    for group,name in GROUPS.items():
        clips=[]
        for k,title,*_ in PICKS:
            video=SITE/'media'/(k+'.mp4')
            if not k.startswith(group) or not video.exists():
                continue
            row=sources(k)[0]
            item=dict(id=k,title=title,case=row['case'],mode=row['task_mode'],
                      rev=hashlib.sha256(video.read_bytes()).hexdigest()[:16])
            fast=video.with_name(k+'-fast.mp4')
            if fast.exists() and fast.stat().st_mtime_ns >= video.stat().st_mtime_ns:
                item["fast"]=hashlib.sha256(fast.read_bytes()).hexdigest()[:16]
            clips.append(item)
        if clips:data.append(dict(id=group,title=name,clips=clips))
    write(SITE/'cases.json',data)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('ids',nargs='*')
    parser.add_argument('--audit',action='store_true')
    parser.add_argument('--deploy',action='store_true')
    parser.add_argument('--force',action='store_true')
    parser.add_argument('--jobs',type=int,default=3)
    args=parser.parse_args()
    BUILD.mkdir(exist_ok=True)
    selected=[p for p in PICKS if not args.ids or p[0] in args.ids]
    if args.ids and len(selected)!=len(set(args.ids)):raise ValueError("Unknown selection")
    if not args.deploy:
        errors=[]
        with ProcessPoolExecutor(args.jobs) as pool:
            fs={pool.submit(render,p,args.audit):p[0] for p in selected
                if args.force or args.audit or not (SITE/'media'/(p[0]+'.mp4')).exists()}
            for f in as_completed(fs):
                try:
                    key=f.result()
                    with (BUILD/'publish.lock').open('a') as lock:
                        fcntl.flock(lock,fcntl.LOCK_EX)
                        if not args.audit:
                            publish(key)
                            catalog()
                    print('Checked',key,flush=True)
                except Exception as exc:
                    print('Failed',fs[f],repr(exc),flush=True)
                    errors.append(fs[f])
        if errors:raise RuntimeError(errors)
    if not args.audit:catalog()
if __name__=='__main__':main()
