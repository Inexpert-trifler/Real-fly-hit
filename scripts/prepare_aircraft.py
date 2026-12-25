"""Prepare supplied static GLB artwork for the browser. Requires existing NumPy and Pillow."""
import argparse, json, struct, math, io, pathlib
import numpy as np
from PIL import Image, ImageDraw

DT={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}
N={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def matnode(n):
    if 'matrix' in n:return np.array(n['matrix']).reshape(4,4).T
    x,y,z,w=n.get('rotation',[0,0,0,1])
    m=np.eye(4)
    m[:3,:3]=np.array([[1-2*y*y-2*z*z,2*x*y-2*z*w,2*x*z+2*y*w],
        [2*x*y+2*z*w,1-2*x*x-2*z*z,2*y*z-2*x*w],
        [2*x*z-2*y*w,2*y*z+2*x*w,1-2*x*x-2*y*y]]) @ np.diag(n.get('scale',[1,1,1]))
    m[:3,3]=n.get('translation',[0,0,0])
    return m
class Asset:
    def __init__(self,path):
        raw=path.read_bytes()
        magic,ver,total=struct.unpack_from('<4sII',raw)
        assert magic==b'glTF' and ver==2
        p=12; self.bin=None; self.doc=None
        while p<total:
            size,kind=struct.unpack_from('<II',raw,p);p+=8
            if kind==0x4e4f534a:self.doc=json.loads(raw[p:p+size])
            elif kind==0x004e4942:self.bin=memoryview(raw)[p:p+size]
            p+=size
        self.cache={}
    def acc(self,idx):
        if idx in self.cache:return self.cache[idx]
        a=self.doc['accessors'][idx];v=self.doc['bufferViews'][a['bufferView']]
        if 'sparse' in a:raise ValueError('Sparse accessor unsupported')
        dt=np.dtype(DT[a['componentType']]);n=N[a['type']]
        out=np.ndarray((a['count'],n),dtype=dt,buffer=self.bin,
            offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',dt.itemsize*n),dt.itemsize)).copy()
        if a.get('normalized') and dt.kind in 'iu':
            out=np.maximum(out.astype('f4')/np.iinfo(dt).max,-1)
        self.cache[idx]=out
        return out
    def image(self,i):
        im=self.doc['images'][i];v=self.doc['bufferViews'][im['bufferView']]
        start=v.get('byteOffset',0)
        return Image.open(io.BytesIO(self.bin[start:start+v['byteLength']])).convert('RGB')
    def collect(self):
        d=self.doc; groups={}
        def visit(idx,parent,seen):
            if idx in seen:raise ValueError('Cycle')
            n=d['nodes'][idx];m=parent@matnode(n)
            if 'mesh' in n:
                for p in d['meshes'][n['mesh']]['primitives']:
                    if p.get('mode',4)!=4:continue
                    a=p['attributes'];pos=self.acc(a['POSITION']).astype('f8')
                    pos=(pos @ m[:3,:3].T + m[:3,3]).astype('f4')
                    ind=self.acc(p['indices']).reshape(-1).astype('i4') if 'indices' in p else np.arange(len(pos),dtype='i4')
                    ind=ind[:len(ind)//3*3].reshape(-1,3)
                    if 'NORMAL' in a:
                        normals=self.acc(a['NORMAL']) @ np.linalg.pinv(m[:3,:3])
                    else:
                        normals=np.zeros_like(pos)
                        face=np.cross(pos[ind[:,1]]-pos[ind[:,0]],pos[ind[:,2]]-pos[ind[:,0]])
                        for k in range(3):np.add.at(normals,ind[:,k],face)
                    normals=normals/np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1e-12)
                    uv=self.acc(a['TEXCOORD_0']) if 'TEXCOORD_0' in a else np.zeros((len(pos),2),dtype='f4')
                    material=p.get('material',-1)
                    groups.setdefault(material,[]).append((pos,normals.astype('f4'),uv.astype('f4'),ind))
            for child in n.get('children',[]):visit(child,m,seen|{idx})
        for root in d['scenes'][d.get('scene',0)]['nodes']:visit(root,np.eye(4),set())
        result={}
        for mat,parts in groups.items():
            offsets=np.cumsum([0]+[len(p[0]) for p in parts[:-1]])
            result[mat]=tuple(np.concatenate([p[k] for p in parts]) for k in range(3))+(np.concatenate([p[3]+off for p,off in zip(parts,offsets)]),)
        return result
def bounds(groups):
    return np.min([g[0].min(axis=0) for g in groups.values()],axis=0),np.max([g[0].max(axis=0) for g in groups.values()],axis=0)
def preview(paths,out):
    sheet=Image.new('RGB',(840,((len(paths)+1)//2)*240),'#182634');draw=ImageDraw.Draw(sheet)
    for i,path in enumerate(paths):
        g=Asset(path).collect();lo,hi=bounds(g);print(path.name,'bounds',np.round(lo,2),np.round(hi,2),flush=True)
        pos=np.concatenate([v[0] for v in g.values()])
        # glTF top view, +X right and +Z down. Diagnostic point cloud.
        x0=(i%2)*420;y0=(i//2)*240;scale=190/max(hi[0]-lo[0],hi[2]-lo[2])
        xx=((pos[:,0]-(lo[0]+hi[0])/2)*scale+210+x0).astype(int)
        yy=((pos[:,2]-(lo[2]+hi[2])/2)*scale+115+y0).astype(int)
        pix=sheet.load()
        for x,y in zip(xx,yy):
            if 0<=x<sheet.width and 0<=y<sheet.height:pix[x,y]=(150,215,230)
        draw.text((x0+8,y0+218),path.name[:52]+'  +Z down',fill='white')
    sheet.save(out)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('files',nargs='+',type=pathlib.Path);p.add_argument('--preview',type=pathlib.Path)
    args=p.parse_args()
    if args.preview:preview(args.files,args.preview)

def prepare(path, dest, slug, yaw, qualities=('high','low')):
    asset=Asset(path); groups=asset.collect();d=asset.doc
    a=math.radians(yaw);rot=np.array([[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]],dtype='f4')
    groups={k:(p@rot.T,n@rot.T,u,i) for k,(p,n,u,i) in groups.items()}
    lo,hi=bounds(groups);center=(lo+hi)/2;scale=10/max(hi[2]-lo[2],1e-9)
    groups={k:((p-center)*scale,n,u,i) for k,(p,n,u,i) in groups.items()}
    dest.mkdir(parents=True,exist_ok=True)
    for quality,limit in [('high',2048),('low',768)]:
        if quality not in qualities:continue
        parts=[];blob=bytearray();textures={}
        def texture(t):
            if t is None:return None
            image=d['textures'][t]['source']
            if image not in textures:
                name=f'{slug}-{quality}-{image}.webp'
                im=asset.image(image);im.thumbnail((limit,limit),Image.Resampling.LANCZOS)
                im.save(dest/name,'WEBP',quality=92 if quality=='high' else 84,method=6)
                textures[image]=name
            return textures[image]
        for mat,(pos,norm,uv,indices) in groups.items():
            material=d.get('materials',[])[mat] if mat>=0 else {}
            pbr=material.get('pbrMetallicRoughness',{})
            spec=material.get('extensions',{}).get('KHR_materials_pbrSpecularGlossiness',{})
            color=spec.get('diffuseFactor',pbr.get('baseColorFactor',[1,1,1,1]))[:3]
            tx=spec.get('diffuseTexture',pbr.get('baseColorTexture',{}))
            tex=texture(tx.get('index')) if tx else None
            # Merge identical vertices, retaining UV and normal seams.
            v=np.concatenate([pos,norm,uv],axis=1).astype('f4')
            if quality=='low':
                keys=np.concatenate([np.round(pos/.09),np.round(norm*3),np.round(uv*64)],axis=1)
            else:keys=np.round(v,5)
            _,first,inv=np.unique(keys,axis=0,return_index=True,return_inverse=True)
            v=v[first];tri=inv[indices]
            tri=tri[(tri[:,0]!=tri[:,1])&(tri[:,1]!=tri[:,2])&(tri[:,0]!=tri[:,2])]
            # Partition into 16-bit index batches for WebGL 1 mobile support.
            start=0
            while start<len(tri):
                end=min(start+180000,len(tri))
                while True:
                    subset=tri[start:end];used,local=np.unique(subset,return_inverse=True)
                    if len(used)<=60000:break
                    end=start+(end-start)//2
                vertices=np.ascontiguousarray(v[used],dtype='<f4').tobytes()
                index=np.ascontiguousarray(local,dtype='<u2').tobytes()
                vo=len(blob);blob.extend(vertices);ioff=len(blob);blob.extend(index)
                while len(blob)%4:blob.append(0)
                parts.append({'v':vo,'count':len(used),'i':ioff,'indices':int(local.size),'color':color,'texture':tex})
                start=end
        header=json.dumps({'version':1,'parts':parts},separators=(',',':')).encode()
        padding=(-len(header))%4;header+=b' '*padding
        out=dest/f'{slug}-{quality}.sky'
        out.write_bytes(struct.pack('<4sI',b'SKY1',len(header))+header+blob)
        print(out.name,round(out.stat().st_size/1e6,2),'MB',len(parts),'batches',flush=True)
