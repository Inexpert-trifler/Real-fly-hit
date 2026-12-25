"""Compile the provided GLB into spatial batches, preserving its two JPEG atlases."""
from prepare_aircraft import Asset
from pathlib import Path
import numpy as np, json, sys, struct
out=Path('public/island')
out.mkdir(exist_ok=True)
asset=Asset(Path(sys.argv[1]))
p,n,uv,tri=asset.collect()[0]
for name,im in zip(['land','normal'],asset.doc['images']):
 v=asset.doc['bufferViews'][im['bufferView']]
 off=v['byteOffset']
 (out/(name+'.jpg')).write_bytes(asset.bin[off:off+v['byteLength']])
# Southern airport, local -Z follows its western strip.
rot=np.array([[.8660254,0,.5],[0,1,0],[-.5,0,.8660254]])
p=(p-[(194-400)/800,.06065,(1082-600)/800])@rot.T*10000
n=n@rot.T
x,y,z=p.T
w=np.clip(np.maximum((abs(x-70)-205)/100,(abs(z)-705)/135),0,1)
y[:]=y*w-1.3*(1-w)
# Sample the highest surface at ten metre intervals using barycentric coordinates.
grid=np.full((1600,1200),-19.,dtype='f4')
def project(q):
 return (q[:,[0,2]]+[6500,14000])/10
v=project(p)
for j in range(0,len(tri),1500):
 ids=tri[j:j+1500]
 pts=v[ids]
 lo=np.ceil(pts.min(1)).astype(int)
 size=np.maximum(np.floor(pts.max(1)).astype(int)-lo+1,0)
 counts=size.prod(1)
 ix=np.repeat(np.arange(len(ids)),counts)
 k=np.arange(len(ix))-np.repeat(counts.cumsum()-counts,counts)
 gx=lo[ix,0]+k%size[ix,0];gz=lo[ix,1]+k//size[ix,0]
 a,b,c=pts[ix].transpose(1,0,2)
 u,vv=b-a,c-a
 d=np.stack([gx,gz],1)-a
 def det(a,b):return a[:,0]*b[:,1]-a[:,1]*b[:,0]
 with np.errstate(invalid='ignore',divide='ignore'):
  r=det(d,vv)/det(u,vv);s=det(u,d)/det(u,vv)
  ok=(r>=0)&(s>=0)&(r+s<=1)&(gx>=0)&(gx<1200)&(gz>=0)&(gz<1600)
 h=y[ids[ix[ok]]]
 np.maximum.at(grid,(gz[ok],gx[ok]),h[:,0]+r[ok]*(h[:,1]-h[:,0])+s[ok]*(h[:,2]-h[:,0]))
print(p.min(0),p.max(0))
# Directional terrain occlusion and contact shading.
def height(dx,dz):
 xx,zz=np.rint(v+[dx,dz]).astype(int).T
 return grid[np.clip(zz,0,1599),np.clip(xx,0,1199)]
shadow=np.zeros(len(p))
for step in [1,2,3,5,8,12,18,28,42,65]:
 shadow=np.maximum(shadow,np.clip((height(-step,step*.5)-y-9*step)/(12+step*2),0,1))
ao=sum(np.clip((height(dx,dz)-y-2)/30,0,1) for dx,dz in [(1,0),(-1,0),(0,1),(0,-1)])/4
shade=1-.29*shadow-.24*ao
# Store normal, shading and UVs as fixed-point values.
packed=np.column_stack((np.rint((p+[0,0,6500])*[4,30,4]),np.rint(n*32767),np.rint(shade*32767),np.rint(uv*32767))).astype('<i2')
parts=[];data=bytearray()
tile=np.floor(p[tri].mean(1)[:,[0,2]]/1800).astype(int)
keys=tile[:,0]*100+tile[:,1]
def batch(t):
 used,idx=np.unique(t,return_inverse=True)
 if len(used)>65535:
  batch(t[:len(t)//2]);batch(t[len(t)//2:]);return
 q=p[used];center=(q.min(0)+q.max(0))*.5
 parts.append([len(used),idx.size,*center.round().astype(int).tolist(),int(np.linalg.norm(q-center,axis=1).max()+3)])
 data.extend(packed[used].tobytes());data.extend(idx.astype('<u2').tobytes())
# Roof triangles share upper edges with vertical walls. Store a material flag in the shading sign.
points=p[tri]
face=np.cross(points[:,1]-points[:,0],points[:,2]-points[:,0])
rise=abs(face[:,1])/np.maximum(np.linalg.norm(face,axis=1),1e-8)
_,ids=np.unique(np.rint(p*3).astype(int),axis=0,return_inverse=True)
ids=ids.ravel()
walls=tri[(rise<.46)&(np.ptp(points[:,:,1],axis=1)>3)]
top=np.zeros(len(p),dtype=bool)
top[ids[walls[y[walls]>y[walls].min(1)[:,None]+2]]]=True
eligible=(rise>.78)&(points[:,:,1].mean(1)>-9)&(points[:,:,2].mean(1)>-4600)&(points[:,:,0].mean(1)>-1650)
for _ in range(3):
 roofs=eligible&(top[ids[tri]].sum(1)>=2)
 top[ids[tri[roofs]]]=True
print('roof faces',roofs.sum())
for key in np.unique(keys):
 for isRoof in [False,True]:
  faces=tri[(keys==key)&(roofs==isRoof)]
  if not len(faces):continue
  if isRoof:packed[:,6]*=-1
  batch(faces)
  if isRoof:packed[:,6]*=-1
head=json.dumps(parts).encode();head+=b' '*(-len(head)%2)
(out/'terrain.bin').write_bytes(struct.pack('<I',len(head))+head+data)
# Quadratic height encoding keeps low-altitude precision.
np.rint(np.sqrt(grid+19)*7.8).astype('u1').tofile(out/'height.bin')
for x0,z0 in [(194,1082),(260,960),(365,900),(510,885),(580,930),(500,1050),(365,1150),(245,1200)]:
 a,b=rot[np.ix_([0,2],[0,2])]@np.array([x0-194,z0-1082])*12.5
 print(round(a),round(b),grid[int((b+14000)/10),int((a+6500)/10)])
# Height-derived shadow field for large ground triangles.
shade=np.zeros_like(grid)
for t in range(1,48):
 delta=np.roll(grid, (round(-t*.5),t),axis=(0,1))-grid-t*9
 shade=np.maximum(shade,np.clip(delta/(9+t*.6),0,1))
(out/'shadow.bin').write_bytes(np.rint(255*shade).astype('u1').tobytes())
