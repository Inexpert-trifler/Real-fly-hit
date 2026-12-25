"""Render small aircraft selection images from the supplied GLBs."""
import pathlib,sys,math
import numpy as np
from PIL import Image,ImageDraw
from prepare_aircraft import Asset,bounds
def render(path,out,yaw):
    asset=Asset(path);groups=asset.collect()
    a=math.radians(yaw);rot=np.array([[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]])
    eye=np.array([1,.85,-1.25]);eye=eye/np.linalg.norm(eye)
    right=np.cross([0,1,0],eye);right=right/np.linalg.norm(right);up=np.cross(eye,right)
    pieces=[];allxy=[]
    for mat,(pos,norm,uv,ind) in groups.items():
        p=pos@rot.T;n=norm@rot.T
        xy=np.stack([p@right,-p@up],axis=1);depth=p@eye
        allxy.append(xy)
        material=asset.doc.get('materials',[])[mat] if mat>=0 else {}
        pbr=material.get('pbrMetallicRoughness',{});spec=material.get('extensions',{}).get('KHR_materials_pbrSpecularGlossiness',{})
        color=np.array(spec.get('diffuseFactor',pbr.get('baseColorFactor',[1,1,1,1]))[:3])
        tx=spec.get('diffuseTexture',pbr.get('baseColorTexture',{}))
        if tx and 'index' in tx:
            img=np.array(asset.image(asset.doc['textures'][tx['index']]['source']).resize((256,256)))
            tuv=uv[ind].mean(axis=1)%1
            colors=img[(tuv[:,1]*256).astype(int)%256,(tuv[:,0]*256).astype(int)%256]*color
        else:colors=np.tile(color*255,(len(ind),1))
        light=.56+.44*np.maximum(0,n[ind].mean(axis=1)@np.array([-.45,.85,.3]))
        colors=np.clip(colors*light[:,None],0,255).astype('uint8')
        pieces.append((xy,depth,ind,colors))
    xy=np.concatenate(allxy);lo=xy.min(axis=0);hi=xy.max(axis=0)
    W,H=960,480;s=min((W-70)/(hi[0]-lo[0]),(H-55)/(hi[1]-lo[1]));center=(lo+hi)/2
    canvas=Image.new('RGBA',(W,H));draw=ImageDraw.Draw(canvas);faces=[]
    for xy,depth,ind,colors in pieces:
        screen=(xy-center)*s+np.array([W/2,H/2])
        for tri,z,col in zip(screen[ind],depth[ind].mean(axis=1),colors):
            faces.append((z,[tuple(p) for p in tri],tuple(int(c) for c in col)+(255,)))
    faces.sort(key=lambda f:f[0])
    for _,tri,col in faces:draw.polygon(tri,fill=col)
    canvas.resize((480,240),Image.Resampling.LANCZOS).save(out,'WEBP',quality=93)
if __name__=='__main__':
    root=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else pathlib.Path.home()/'Downloads'
    out=pathlib.Path('public/models')
    for f,slug,yaw in [
      ('f-14_tomcat.glb','f14',-90),('sukhoi_su-34_-_figther_jet_-_free.glb','su34',90),
      ('l-39za_art_albatros.glb','l39',180),('su-24m_ukraine.glb','su24',0),
      ('vpaf_sukhoi_su-57.glb','su57',-90),('ajs37_viggen_early_war_thunder_heavy_cavalry.glb','viggen',180),
      ('mig-29_upg_loadout3_strike.glb','mig29',180)]:
        render(root/f,out/(slug+'.webp'),yaw);print(slug,flush=True)
