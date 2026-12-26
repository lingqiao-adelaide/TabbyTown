"""Makes the pictures in public/assets smaller for the internet. Run once on newly fetched files:
    python3 tools/slim.py public/assets/models/some_model.glb public/assets/textures/some_*.webp
Files that would not get clearly smaller stay as they are."""
import io, json, struct, sys
from concurrent.futures import ProcessPoolExecutor
from PIL import Image

QUALITY = {'colour': 76, 'normal': 78, 'data': 72}


def smaller(data, kind):
    image = Image.open(io.BytesIO(data))
    out = io.BytesIO()
    image.save(out, 'WEBP', quality=QUALITY[kind], method=6)
    return out.getvalue() if out.tell() < len(data) * 0.9 else data


def slim_glb(data):
    length = struct.unpack('<I', data[12:16])[0]
    doc, binary = json.loads(data[20:20 + length]), data[28 + length:]
    kinds = {}
    source = lambda info: (lambda t: t.get('extensions', {}).get('EXT_texture_webp', t).get('source'))(doc['textures'][info['index']])
    for m in doc.get('materials', []):
        pbr = m.get('pbrMetallicRoughness', {})
        for info, kind in ((pbr.get('metallicRoughnessTexture'), 'data'), (m.get('occlusionTexture'), 'data'), (m.get('normalTexture'), 'normal'),
                           (pbr.get('baseColorTexture'), 'colour'), (m.get('emissiveTexture'), 'colour')):
            if info:
                kinds[source(info)] = kind
    views = doc['bufferViews']
    swap = {}
    for i, image in enumerate(doc.get('images', [])):
        if image.get('mimeType') == 'image/webp' and i in kinds:
            v = views[image['bufferView']]
            at = v.get('byteOffset', 0)
            swap[image['bufferView']] = smaller(binary[at:at + v['byteLength']], kinds[i])
    out = bytearray()
    done = {}
    for i, view in enumerate(views):
        # Compressed geometry lies where the extension says; the view itself points into a buffer that is not in the file.
        place = view.get('extensions', {}).get('EXT_meshopt_compression', view)
        if place.get('buffer', 0) != 0:
            raise ValueError('more than one buffer')
        at, size = place.get('byteOffset', 0), place['byteLength']
        if i in swap:
            piece, key = swap[i], ('new', i)
        else:
            piece, key = binary[at:at + size], (at, size)
        if key not in done:
            out += b'\0' * (-len(out) % 16)
            done[key] = len(out)
            out += piece
        place['byteOffset'], place['byteLength'] = done[key], len(piece)
    doc['buffers'][0]['byteLength'] = len(out)
    out += b'\0' * (-len(out) % 4)
    text = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode()
    text += b' ' * (-len(text) % 4)
    return struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(out)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out)


def slim(path):
    data = open(path, 'rb').read()
    try:
        new = slim_glb(data) if path.endswith('.glb') else smaller(data, 'normal' if path.endswith('_nor.webp') else 'data' if path.endswith('_arm.webp') else 'colour')
    except ValueError as error:
        return print(f'{path}: left alone, {error}') or (len(data), len(data))
    if len(new) < len(data):
        open(path, 'wb').write(new)
    return len(data), min(len(new), len(data))


if __name__ == '__main__':
    with ProcessPoolExecutor(6) as pool:
        sizes = list(pool.map(slim, sys.argv[1:]))
    print(f'{sum(a for a, _ in sizes) / 1e6:.1f} MB to {sum(b for _, b in sizes) / 1e6:.1f} MB')
