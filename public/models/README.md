# Aircraft assets

The seven imported aircraft are supplied as optimized .sky geometry, WebP textures and
WebP selection thumbnails. Each aircraft has a high-detail and a performance
variant. The original GLBs remain unchanged in the source location.

The .sky format starts with SKY1, a little-endian JSON header length and a
padded JSON header. Parts contain offsets into the following binary data for
position/normal/UV vertices and 16-bit triangle indices.

To rebuild, use the existing Python environment with NumPy and Pillow:

    python3 scripts/build_fleet.py /path/to/original/glbs --thumbnails

The runtime does not require Python, NumPy or Pillow.

The original KX-8 is generated with `node scripts/kestrel.js`. Its parts use vertex colours with material 0.25 for metallic paint. The supplied thumbnail was rendered from the high-detail mesh.
