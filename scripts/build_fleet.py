"""Rebuild runtime aircraft from the seven user-supplied GLBs."""
import argparse
from pathlib import Path
from prepare_aircraft import prepare
from aircraft_thumbnails import render
FLEET=[
 ('f-14_tomcat.glb','f14',-90),
 ('sukhoi_su-34_-_figther_jet_-_free.glb','su34',90),
 ('l-39za_art_albatros.glb','l39',180),
 ('su-24m_ukraine.glb','su24',0),
 ('vpaf_sukhoi_su-57.glb','su57',-90),
 ('ajs37_viggen_early_war_thunder_heavy_cavalry.glb','viggen',180),
 ('mig-29_upg_loadout3_strike.glb','mig29',180)]
if __name__=='__main__':
 parser=argparse.ArgumentParser()
 parser.add_argument('source',type=Path)
 parser.add_argument('--output',type=Path,default=Path('public/models'))
 parser.add_argument('--thumbnails',action='store_true')
 args=parser.parse_args()
 for filename,slug,yaw in FLEET:
  prepare(args.source/filename,args.output,slug,yaw)
  if args.thumbnails:render(args.source/filename,args.output/(slug+'.webp'),yaw)
