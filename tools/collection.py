"""Render the original teaser collection for the separate review view."""
from concurrent.futures import ProcessPoolExecutor, as_completed
import hashlib
import json
import sys

import cv2
import export as gallery
from fast import encode

# Each entry identifies the original teaser, an optional better comparison
# frame, and the location of each *corrected* feature in that frame.
CASES = [
    ("cow_bench__CoW-0001", None, [(.23,.205,.105,"The marble reaches the upper left.")]),
    ("cow_bench__CoW-0003", 104, [(.689,.32,.07,"The tip follows the white rod."),(.786,.53,.078,"The bead slides down to its neighbor.")]),
    ("cow_bench__CoW-0004", None, [(.365,.827,.079,"The ball stops beside the gull.")]),
    ("five_bench__five_e1_0003_ocean-birds_002", 6, [(.569,.617,.118,"Only two swans are on the beach."),(.433,.406,.064,"Both beaks are off the sand.")]),
    ("gedit_bench__gedit_background_change_4a7d36259ad94d238a6e7e7e0bd6b643", None, [(.526,.527,.20,"The hydrant stays in place.")]),
    ("ivebench__ive_short_0001", None, [(.406,.425,.12,"The dough has a watercolor texture."),(.54,.875,.072,"The butter has softer edges.")]),
    ("ivebench__ive_short_0004", None, [(.155,.43,.106,"Her companions stay in view."),(.551,.578,.079,"She keeps the original prop."),(.605,.135,.074,"The forest remains behind them.")]),
    ("mtvedit_bench__mtv_h3_000002", None, [(.491,.328,.101,"The garden stays in view.")]),
    ("mtvedit_bench__mtv_h3_000005", None, [(.158,.135,.065,"The background stays turquoise."),(.808,.387,.085,"The rim has a softer sheen.")]),
    ("pcve_rigidbench__air_hockey_chain__edit_grippy_striker", None, [(.62,.419,.068,"The blue mallet stops before contact.")]),
    ("phycove__real__orange_ball_ramp_collision__edit_remove_stationary_ball",None,[]),
    ("physics_iq__piq_0005_perspective-center_take-1_trimmed-ball-behind-rotating-paper",None,[]),
    ("videosciencebench__vsb_chemistry_140",None,[]),
    ("videosciencebench__vsb_chemistry_216",None,[]),
]
# Allow the ibises a full second of motion before the early baseline error.
SOURCE_PAUSES = {"T04": 24}

GROUPS = [("E", "Editing motion and objects", 1, 5),
          ("V", "Editing style and appearance", 6, 9),
          ("D", "Physics and chemistry", 10, 14)]


def render_case(index):
    key = f"T{index:02d}"
    case, hold, fixes = CASES[index-1]
    base = gallery.BUILD / key
    base.mkdir(exist_ok=True,parents=True)
    source = gallery.CAP / 'work/teaser_50/clarity-v5/specs'
    spec = gallery.export_mp4.load_spec(source / (case+'.json'))
    assert spec['case_id'] == case
    failure = spec['failure']
    if hold is not None:
        failure['pause_frame'] = hold
    if key in SOURCE_PAUSES:
        failure['source_pause_frame'] = SOURCE_PAUSES[key]
    if fixes:
        for d, (x,y,r,note) in zip(failure['defects'],fixes,strict=True):
            d.update(correct_roi=dict(cx=x,cy=y,radius_norm=r),correction=note)
    assert all(d['correction'] for d in failure['defects'])
    spec['baseline_label']='MiniMax-H3'
    spec['vcap_label']='Code as Causality'
    spec['timings_s'] = gallery.template_timings(failure['pause_frame'], issues=len(failure['defects']))
    if key in gallery.TRACKS:
        spec['replay_tracks'] = gallery.TRACKS[key]
    if spec['mode']=='i2v':
        pool=gallery.CAP/'teaser/manifests/candidate_pool_84.jsonl'
        row=next(r for r in map(json.loads,pool.read_text().splitlines()) if r['case']==case)
        assert row['cond_use_last_frame']
        v=cv2.VideoCapture(row['video_path'])
        v.set(1,int(v.get(7))-1)
        ok,frame=v.read()
        v.release()
        assert ok and cv2.imwrite(str(base/'condition.png'),frame)
        spec['media']['condition_image']=str(base/'condition.png')
        spec['media'].pop('source', None)
    timing=spec['timings_s']
    v=cv2.VideoCapture(spec['media']['final'])
    timing['act5_final_replay']=int(v.get(7))/24
    v.release()
    gallery.write(base/'spec.json',spec)
    tmp=base/'render.mp4'
    info=gallery.export_mp4.export_teaser_mp4(base/'spec.json',tmp,audit_dir=base/'audit',crf=17)
    errors=info['layout_issues'] or gallery.check_mp4(tmp)
    if errors: raise ValueError((key,errors))
    info['out_mp4']=str(base/'teaser.mp4')
    gallery.write(base/'checks.json',info)
    gallery.opening_poster(base)
    gallery.poster(spec['media']['final'],failure['pause_frame'],base/'thumb.jpg')
    tmp.replace(base/'teaser.mp4')
    gallery.publish(key)
    encode(key)
    return key


def catalog():
    groups=[]
    for group, title, start, end in GROUPS:
        clips=[]
        for i in range(start,end+1):
            key=f"T{i:02d}"
            spec=json.loads((gallery.BUILD/key/'spec.json').read_text())
            clip=dict(id=key,title=spec['title'],mode=spec['mode'])
            for field,suffix in [('rev','.mp4'),('fast','-fast.mp4')]:
                video=gallery.SITE/'media'/(key+suffix)
                clip[field]=hashlib.sha256(video.read_bytes()).hexdigest()[:16]
            clips.append(clip)
        groups.append(dict(id=group,title=title,clips=clips))
    gallery.write(gallery.SITE/'teasers.json',groups)


if __name__ == '__main__':
    ids=list(map(int,sys.argv[1:])) or [13,12,14,2,4,7,1,3,5,6,8,9,10,11]
    with ProcessPoolExecutor(5) as pool:
        jobs=[pool.submit(render_case,i) for i in ids]
        for job in as_completed(jobs):
            try: print('Checked',job.result(),flush=True)
            except Exception as e: print('Failed',repr(e),flush=True)
        for job in jobs: job.result()
    if all((gallery.SITE / f"media/T{i:02d}-fast.mp4").exists() for i in range(1,15)):
        catalog()
