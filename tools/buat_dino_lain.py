# Sting, Acid, T-Rex: turunan kerangka raptor (nama node sama)
src = open('tools/buat_dino.py', encoding='utf-8').read()
dasar, ekspor = src.split('buf = bytearray()')
ekspor = 'buf = bytearray()' + ekspor

def duri(g, titik, tinggi):
    return [g['seg']('aksen',(x,y,z),(x,y+tinggi,z-tinggi*0.6),0.05,0.09,0.004,0.004) for x,y,z in titik]

DINO = {
 'sting': dict(skala=(0.85,1.15,0.95), bagian={'Leher':1.3},
   warna={'kulit':(0.18,0.07,0.28),'perut':(0.45,0.30,0.50),'aksen':(0.85,0.15,0.55)},
   tambah=lambda g:{'Badan':duri(g,[(0,0.22,0.05),(0,0.23,0.22),(0,0.22,0.39)],0.22),
                    'Kepala':duri(g,[(-0.07,0.11,0.0),(0.07,0.11,0.0)],0.24)}),
 'acid': dict(skala=(0.85,0.7,0.8), bagian={'Kepala':1.2},
   warna={'kulit':(0.20,0.24,0.04),'perut':(0.60,0.55,0.15),'aksen':(0.45,0.90,0.05)},
   tambah=lambda g:{'Badan':[g['seg']('aksen',(s*0.2,0.08,0.02),(s*0.2,0.14,0.34),0.20,0.26,0.14,0.18) for s in (-1,1)]
                    + [g['seg']('aksen',(0,0.2,0.05),(0,0.24,0.3),0.20,0.18,0.14,0.12)]}),
 'trex': dict(skala=(2.3,2.2,2.2), bagian={'Kepala':1.55,'LenganKiri':0.6,'LenganKanan':0.6},
   warna={'kulit':(0.24,0.09,0.04),'perut':(0.50,0.34,0.20),'aksen':(0.08,0.04,0.02)},
   tambah=lambda g:{'Badan':duri(g,[(0,0.22,0.05),(0,0.23,0.25),(0,0.22,0.42)],0.09)}),
}

for nama, d in DINO.items():
    g = {}
    exec(dasar, g)
    g['WARNA'].update(d['warna'])
    g['MAT'] = list(g['WARNA'])
    extra = d['tambah'](g)
    S, k = d['skala'], d['bagian']
    baru = []
    for n, induk, pos, bagian in g['nodes']:
        f = [S[i]*k.get(n,1) for i in range(3)]
        geo = [(m, [([[v[i]*f[i] for i in range(3)] for v in vs], g['norm']([nr[i]/f[i] for i in range(3)]))
                    for vs,nr in tri]) for m,tri in bagian + extra.get(n,[])]
        baru.append((n, induk, tuple(pos[i]*S[i]*k.get(induk,1) for i in range(3)), geo))
    g['nodes'] = baru
    exec(ekspor.replace('dino_raptor', 'dino_' + nama), g)
