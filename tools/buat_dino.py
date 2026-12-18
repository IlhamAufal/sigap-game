import json, struct, os

WARNA = {'kulit':(0.16,0.27,0.09), 'perut':(0.55,0.47,0.24), 'gelap':(0.03,0.03,0.02), 'mata':(0.9,0.55,0.02), 'gigi':(0.85,0.82,0.70)}
MAT = list(WARNA)

def sub(a,b): return [a[i]-b[i] for i in range(3)]
def cross(a,b): return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
def dot(a,b): return sum(a[i]*b[i] for i in range(3))
def norm(a):
    l = dot(a,a)**0.5 or 1.0
    return [v/l for v in a]

# balok meruncing dari titik a ke b; (lebar, tebal) di tiap ujung
def seg(m, a, b, w0, h0, w1, h1):
    up = norm(cross(sub(b,a), [1,0,0]))
    p = []
    for c,w,h in ((a,w0,h0),(b,w1,h1)):
        for sx,sy in ((-1,-1),(1,-1),(1,1),(-1,1)):
            p.append([c[0]+sx*w/2+up[0]*sy*h/2, c[1]+up[1]*sy*h/2, c[2]+up[2]*sy*h/2])
    pusat = [sum(v[i] for v in p)/8 for i in range(3)]
    tri = []
    for q in ((0,1,2,3),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):
        for t in ((q[0],q[1],q[2]),(q[0],q[2],q[3])):
            v = [p[i] for i in t]
            n = cross(sub(v[1],v[0]), sub(v[2],v[0]))
            if dot(n,n) < 1e-14: continue
            if dot(n, sub(v[0],pusat)) < 0:
                v = [v[0],v[2],v[1]]
                n = [-x for x in n]
            tri.append((v, norm(n)))
    return (m, tri)

# (nama, induk, posisi lokal, bagian). Depan = +Z
nodes = [
 ('Pinggul', None, (0,0.95,0), [seg('kulit',(0,0,-0.25),(0,0.02,0.18),0.28,0.32,0.36,0.42)]),
 ('Badan','Pinggul',(0,0.02,0.1), [seg('kulit',(0,0,0),(0,0.08,0.5),0.38,0.44,0.26,0.30), seg('perut',(0,-0.18,0),(0,-0.06,0.48),0.28,0.14,0.18,0.10)]),
 ('Leher','Badan',(0,0.1,0.45), [seg('kulit',(0,-0.02,-0.04),(0,0.32,0.22),0.22,0.24,0.16,0.18)]),
 ('Kepala','Leher',(0,0.32,0.22), [seg('kulit',(0,0.03,-0.06),(0,0.05,0.16),0.22,0.20,0.20,0.17), seg('kulit',(0,0.04,0.15),(0,0.0,0.46),0.17,0.12,0.09,0.07)]
   + [seg('mata',(s*0.108,0.08,0.05),(s*0.108,0.08,0.11),0.02,0.05,0.02,0.04) for s in (-1,1)]
   + [seg('gelap',(s*0.12,0.08,0.075),(s*0.12,0.08,0.09),0.01,0.045,0.01,0.045) for s in (-1,1)]
   + [seg('gigi',(s*0.055,-0.02,z),(s*0.055,-0.07,z),0.02,0.03,0.002,0.002) for s in (-1,1) for z in (0.22,0.29,0.36)]),
 ('Rahang','Kepala',(0,-0.06,0.05), [seg('perut',(0,0,-0.02),(0,-0.03,0.36),0.15,0.07,0.07,0.04)]
   + [seg('gigi',(s*0.04,0.01,z),(s*0.04,0.05,z),0.018,0.025,0.002,0.002) for s in (-1,1) for z in (0.20,0.28)]),
 ('Ekor1','Pinggul',(0,0.02,-0.2), [seg('kulit',(0,0,0),(0,0,-0.65),0.26,0.28,0.14,0.15)]),
 ('Ekor2','Ekor1',(0,0,-0.65), [seg('kulit',(0,0,0.02),(0,0.06,-0.75),0.14,0.15,0.02,0.02)]),
]
for s,sisi in ((1,'Kiri'),(-1,'Kanan')):
    nodes += [
     ('Paha'+sisi,'Pinggul',(s*0.18,-0.05,0), [seg('kulit',(0,0.08,-0.03),(0,-0.42,0.14),0.16,0.30,0.10,0.14)]),
     ('Betis'+sisi,'Paha'+sisi,(0,-0.42,0.14), [seg('kulit',(0,0,0),(0,-0.34,-0.2),0.10,0.13,0.07,0.08)]),
     ('Kaki'+sisi,'Betis'+sisi,(0,-0.34,-0.2), [seg('kulit',(0,0.01,0),(0,-0.11,0.08),0.08,0.08,0.11,0.07)]
       + [seg('kulit',(x,-0.11,0.06),(x*1.8,-0.115,0.24),0.045,0.05,0.03,0.035) for x in (-0.04,0.04)]
       + [seg('gelap',(x*1.8,-0.115,0.23),(x*1.9,-0.135,0.31),0.028,0.03,0.002,0.002) for x in (-0.04,0.04)]
       + [seg('gelap',(-s*0.06,-0.07,0.08),(-s*0.07,0.03,0.19),0.03,0.04,0.002,0.002)]),
     ('Lengan'+sisi,'Badan',(s*0.16,-0.08,0.36), [seg('kulit',(0,0.02,0),(s*0.02,-0.18,0.04),0.08,0.09,0.06,0.06), seg('kulit',(s*0.02,-0.18,0.04),(s*0.02,-0.20,0.24),0.055,0.055,0.04,0.04)]
       + [seg('gelap',(s*0.02+x,-0.20,0.23),(s*0.02+x*1.5,-0.25,0.30),0.018,0.02,0.002,0.002) for x in (-0.02,0.02)]),
    ]

buf = bytearray()
views, accs, meshes, out = [], [], [], []
def accessor(data):
    start = len(buf)
    for v in data: buf.extend(struct.pack('<3f', *v))
    views.append({'buffer':0,'byteOffset':start,'byteLength':len(buf)-start,'target':34962})
    accs.append({'bufferView':len(views)-1,'componentType':5126,'count':len(data),'type':'VEC3',
                 'min':[min(v[i] for v in data) for i in range(3)],'max':[max(v[i] for v in data) for i in range(3)]})
    return len(accs)-1

idx = {n[0]:i for i,n in enumerate(nodes)}
for nama, induk, pos, bagian in nodes:
    prims = []
    for i,m in enumerate(MAT):
        tri = [t for bm,ts in bagian if bm == m for t in ts]
        if not tri: continue
        P = [v for vs,n in tri for v in vs]
        N = [n for vs,n in tri for _ in vs]
        prims.append({'attributes':{'POSITION':accessor(P),'NORMAL':accessor(N)},'material':i})
    meshes.append({'name':nama,'primitives':prims})
    node = {'name':nama,'translation':list(pos),'mesh':len(meshes)-1}
    anak = [idx[n[0]] for n in nodes if n[1] == nama]
    if anak: node['children'] = anak
    out.append(node)

gltf = {'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':out,'meshes':meshes,
  'materials':[{'name':m,'pbrMetallicRoughness':{'baseColorFactor':list(WARNA[m])+[1],'metallicFactor':0,'roughnessFactor':0.9}} for m in MAT],
  'accessors':accs,'bufferViews':views,'buffers':[{'byteLength':len(buf)}]}
js = json.dumps(gltf, separators=(',',':')).encode()
js += b' ' * (-len(js) % 4)
os.makedirs('assets', exist_ok=True)
with open('assets/dino_raptor.glb','wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 28+len(js)+len(buf)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    f.write(struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
print('OK assets/dino_raptor.glb', sum(a['count'] for a in accs[::2])//3, 'segitiga')
