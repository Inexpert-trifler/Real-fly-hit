"""Small, single-draw silhouettes from the actual textured .sky models."""
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1] / 'public' / 'models'


def compact(slug):
    data = (root / (slug + '-low.sky')).read_bytes()
    start = 8 + struct.unpack_from('<I', data, 4)[0]
    vertices, triangles = [], []
    offset = 0
    for part in json.loads(data[8:start])['parts']:
        v = np.frombuffer(data, '<f4', part['count'] * 8, start + part['v']).reshape(-1, 8)
        idx = np.frombuffer(data, '<u2', part['indices'], start + part['i']).reshape(-1, 3)
        colors = np.tile(part["color"][:3], (len(v), 1)).astype(float)
        if part.get('texture'):
            tex = np.asarray(Image.open(root / part['texture']).convert('RGB'))
            x, y = ((v[:, 6:8] % 1) * [tex.shape[1], tex.shape[0]]).astype(int).T
            colors *= tex[y % tex.shape[0], x % tex.shape[1]] / 255
        vertices.append(np.column_stack([v[:, :6], colors]))
        triangles.append(idx.astype(int) + offset)
        offset += len(v)
    v = np.concatenate(vertices)
    cells = np.rint(v[:, :3] / [.19, .10, .19])
    _, keys = np.unique(cells, axis=0, return_inverse=True)
    keys = keys.ravel()
    # Merge across material seams. Average the normals and sampled livery.
    avg = np.array([np.bincount(keys, weights=column) for column in v.T]).T
    avg /= np.bincount(keys)[:, None]
    avg[:, 3:6] /= np.maximum(.001, np.linalg.norm(avg[:, 3:6], axis=1, keepdims=True))
    idx = keys[np.concatenate(triangles)]
    ordered, ids = np.unique(np.sort(idx, axis=1), axis=0, return_index=True)
    idx = idx[ids[np.all(np.diff(ordered, axis=1) != 0, axis=1)]]
    used, remap = np.unique(idx, return_inverse=True)
    mesh = avg[used]
    assert 0 < len(mesh) < 65536 and np.isfinite(mesh).all()
    packed = np.empty((len(mesh), 12), dtype=np.uint8)
    packed[:, :6] = np.rint(mesh[:, :3] * 2048).astype('<i2').view(np.uint8)
    packed[:, 6:9] = np.rint(mesh[:, 3:6] * 127).astype('i1').view(np.uint8)
    packed[:, 9:] = np.rint(mesh[:, 6:9].clip(0, 1) * 255).astype('u1')
    print(slug, len(mesh), 'vertices', len(idx), 'triangles')
    return struct.pack('<II', len(mesh), idx.size) + packed.tobytes() + remap.astype('<u2').tobytes()


if __name__ == '__main__':
    fleet = json.loads((root / 'manifest.json').read_text())
    (root / 'distant.bin').write_bytes(b''.join(compact(plane['slug']) for plane in fleet))
