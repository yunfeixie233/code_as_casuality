"""Build reviewable gallery teasers with the controller's original teaser pipeline."""
import argparse
from concurrent.futures import ProcessPoolExecutor, as_completed
import fcntl
import json
import os
from pathlib import Path
import shutil
import sys
import textwrap

import cv2

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
SITE = ROOT / "gallery"
BUILD = ROOT / ".build"
CAP = Path(os.environ.get("VIDEO_CAP_ROOT", ROOT.parent / "video-cap-v1")).resolve()
sys.path[:0] = [str(CAP), str(CAP / "src")]
from teaser.render import export_mp4
from teaser.render.verify_exports import check_mp4
from teaser.spec.extract_spec import extract_case_spec
from teaser.spec.schema import validate_spec
from studio import registry

cv2.setNumThreads(1)
export_mp4.WEB_DIR = TOOLS / "teaser"
RUN = CAP / "work/runs/causality-teasers"
STUDIO = CAP / 'studio/static/causality'
GROUPS = dict(G="General Editing", P="Real-World Physical Laws",
              R="Symbolic & Visual Reasoning", S="Scientific Domains",
              A="Anti-Physics Counterfactuals")
PICKS = json.loads((TOOLS / "cases.json").read_text())
MANIFESTS = ["shortlist80_640p/manifests/all_80_640p.jsonl",
             "shortlist20_genedit_640p/manifests/all_20_genedit_640p.jsonl"]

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

def attach(src, dst):
    # Studio includes inode change time in revision checks. Linking a raw
    # experiment would make a new teaser look like a rerender of the original.
    if dst.exists() and dst.samefile(src):
        return
    tmp = dst.with_suffix('.partial')
    shutil.copy2(src,tmp)
    tmp.replace(dst)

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
    spec=extract_case_spec(case_id=key,vcap_case_dir=cap,h3_case_dir=h3,
        domain=GROUPS[key[0]], mode=row['task_mode'], title_override=title, use_vlm=False)
    code=(cap/'edit_video.py').read_text().splitlines()
    excerpt=textwrap.dedent('\n'.join(code[start-1:end])).strip("\n")
    if not excerpt or max(map(len,excerpt.splitlines()))>78:
        raise ValueError(f'Review snippet for {key}')
    spec['code_panel']['lines']=excerpt.splitlines()
    spec['failure'].update(pause_frame=hold,source='manual',caption=action)
    spec['diffusion'].update(compare_frame=hold,value_callout=action)
    spec['benchmark']=row['benchmark']
    # Both full comparisons share the same time base. Hold the chosen moment
    # before switching to the actual program, its recorded draft and the wipe.
    spec['timings_s'].update(act0_source=4.5,act1_h3_fail=1.5,act2_code=2.5,
                             act3_draft=2.5,act4_diffusion=1,act5_final_replay=5.5)
    if 'act4_diffusion' not in validate_spec(spec)['timings_s']:
        spec['timings_s']['act3_draft'] += spec['timings_s'].pop('act4_diffusion')
    if row["task_mode"] != 'v2v':
        spec['media']['source']=''
    elif not spec['media'].get('source'):
        spec['media']['source']=row['video_path']
    for k in ('h3_baseline','draft','final'):
        p=Path(spec['media'][k])
        if not p.is_file():raise FileNotFoundError(p)
        v=cv2.VideoCapture(str(p))
        n=int(v.get(cv2.CAP_PROP_FRAME_COUNT))
        v.release()
        if k=='h3_baseline': length=n
        if n!=length or not 0<=hold<n:raise ValueError((key,k,n,length,hold))
    spec=validate_spec(spec)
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
        poster(tmp,125,base/'poster.jpg')
        poster(spec['media']['final'],pick[2],base/'thumb.jpg')
        tmp.replace(base/'teaser.mp4')
    return key

def deploy():
    STUDIO.mkdir(parents=True,exist_ok=True)
    for file in SITE.iterdir():
        if file.is_file() and not file.name.startswith('.'):
            link(file,STUDIO/file.name)
    for file in (SITE/'media').rglob('*'):
        if file.is_file():link(file,STUDIO/file.relative_to(SITE))

def publish(key):
    base=BUILD/key
    row,h3,cap=sources(key)
    spec=json.loads((base/'spec.json').read_text())
    run_case=RUN/'results'/key
    run_case.mkdir(parents=True,exist_ok=True)
    for name in ['sam_draft.mp4','draft.mp4','write_mask.mp4','noise_strength.mp4','edit_video.py',
                 'turn1_program.json','authored_bundle.json','post_render_critic.json','source.mp4']:
        if (cap/name).is_file():attach(cap/name,run_case/name)
    attach(h3/'minimax_h3_final.mp4',run_case/'minimax_h3_final.mp4')
    summary=json.loads((cap/'summary.json').read_text())
    summary.update(case=key,original_case=row['case'],instruction=spec['title'],benchmark=row['benchmark'],
                   num_frames=round(sum(spec['timings_s'].values())*24),width=1920,height=1080,fps=24,teaser=True)
    write(run_case/'summary.json',summary)
    link(base/'teaser.mp4',run_case/'video_cap_final.mp4')
    for leaf,suffix in [('teaser.mp4','.mp4'),('poster.jpg','.jpg'),('thumb.jpg','-thumb.jpg')]:
        link(base/leaf,SITE/'media'/(key+suffix))
    n=len(list((RUN/'results').glob('*/video_cap_final.mp4')))
    registry.register_run(run_dir=RUN,version_id='causality-teasers',title=f'Code as Causality ({n}/25)',
        description='MiniMax-H3 and Video CaP v20.48',tags=['teaser','v20.48'],overwrite=True,async_media=True)
    print('Published',key,n,flush=True)

def catalog():
    data=[]
    for group,name in GROUPS.items():
        clips=[dict(id=k,title=title,case=sources(k)[0]['case'],
                    rev=format((SITE/'media'/(k+'.mp4')).stat().st_mtime_ns,'x')) for k,title,*_ in PICKS
               if k.startswith(group) and (SITE/'media'/(k+'.mp4')).exists()]
        if clips:data.append(dict(id=group,title=name,clips=clips))
    write(SITE/'cases.json',data)
    deploy()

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
