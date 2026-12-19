# Lisensi aset pihak ketiga SIGAP

## Model senjata grafik HIGH (M4, AK, MP7, AWP, Desert Eagle)

- Karya: Ultimate Gun Pack (AssaultRifle2_1, AssaultRifle_2,
  SubmachineGun_1, SniperRifle_3, Pistol_6)
- Penulis: Quaternius
- Sumber: https://quaternius.com/packs/ultimategun.html
- Lisensi: CC0 1.0 Universal (public domain dedication),
  https://creativecommons.org/publicdomain/zero/1.0/
  — terverifikasi dari License.txt di dalam pack resmi, 16 Des 2026.
- Perubahan: dikonversi OBJ+MTL ke GLB, orientasi/satuan dinormalisasi
  saat runtime. Atribusi tidak diwajibkan CC0; dicantumkan sebagai
  kredit di menu game.

Audit lengkap kandidat aset lain: ASSET-AUDIT-solcloud.md.

## Animasi manusia + bot ultra grafik HIGH (locomotion + aksi)

- Karya: motion capture Mixamo (rifle aiming idle, walking, rifle run,
  walking/run backwards, strafe left/right + varian cepat, firing rifle,
  reloading, hit reaction, rifle jump, toss grenade), diunggah user
  16 Des 2026.
- Sumber: Adobe Mixamo (https://www.mixamo.com).
- Lisensi: ketentuan Mixamo mengizinkan pemakaian animasi di dalam
  game/proyek akhir; file motion mentah tidak didistribusikan ulang
  secara standalone. Di SIGAP yang dipakai hanya hasil retarget yang
  menyatu ke model rig game (prajurit_rig_biru/merah.glb untuk manusia,
  prajurit_ultra_biru/merah.glb untuk bot).
- Perubahan: dikonversi FBX ke GLB (FBX2glTF), di-retarget offline ke
  skeleton 17 sendi model rig, root motion XZ dibuang (in-place).

## Animasi jongkok + death grafik HIGH (donor Ara)

- Karya: klip Crouch aim idle, Rifle death (fall forward), dan
  Rifle death (fall backward) dari model Ara 3D Gen preset
  The Soldier (basis MakeHuman).
- Sumber: file cadangan user `sigap-ara-high-cadangan.glb`.
- Lisensi: basis MakeHuman CC0; model Ara sendiri tidak dipasang
  di game, hanya gerakannya di-retarget menyatu ke model rig
  manusia dan bot ultra SIGAP (JongkokBidik, MatiDepan,
  MatiBelakang).
- Perubahan: retarget offline ke skeleton 17 sendi lalu node
  segmen ultra; root motion death dipertahankan agar badan jatuh
  ke lantai, jongkok in-place.

## Model T-Rex Ally Mission grafik HIGH (kiriman user)

- Karya: Tyrannosaurus Rex free low-poly, diunggah user 17 Des 2026
  (t-rex.fbx/.blend/.obj; tekstur eksternal tidak ikut terunggah).
- Sumber: CGTrader https://www.cgtrader.com/items/3878367/download-page
- Lisensi: Royalty Free CGTrader — model boleh dimasukkan ke game,
  tetapi file produk tidak boleh didistribusikan/diekstrak end user;
  untuk software/game wajib langkah wajar mencegah akses file produk
  (format proprietary/terenkripsi/packed). Karena itu mesh hasil
  konversi TIDAK di-deploy sebagai GLB polos dan file mentah tidak
  masuk repo publik.
- Pemasangan 17 Des 2026: mesh disederhanakan 26.680 -> 13.420
  segitiga, dikuantisasi, material prosedural abu kecokelatan
  (tekstur asli tidak ikut terunggah), lalu dikemas format
  proprietary SIGAPPAK1 (gzip + keystream XOR) di
  assets/high/dino_trex.pak; hanya runtime game yang men-decode.
  Klip roar asli dipakai saat skill raungan; gerak lain prosedural
  ke tulang model. Grafik Low tetap T-Rex prosedural lama.

## Model granat grafik HIGH (kiriman user)

- Karya: texturedgrenade.obj (badan/fuse/handle/safety pin),
  diunggah user 17 Des 2026. File material grenade2.mtl dan
  teksturnya tidak ikut terunggah.
- Sumber/lisensi: belum disebut user — dicatat apa adanya, jangan
  dianggap bebas lisensi. Perlu dikonfirmasi user.
- Pemasangan 17 Des 2026: disederhanakan 14.874 -> 2.874 segitiga,
  dikonversi ke assets/high/granat.glb untuk viewmodel slot 4 dan
  proyektil lemparan grafik HIGH, material prosedural hijau zaitun
  + metal. Grafik Low tetap granat prosedural lama.

## Efek darah (blood splash kiriman user)

- Karya: Blood Splash, diunggah user 18 Des 2026
  (00_OBJ_blood_splash_0_aus8.zip berisi blood_splash.obj/.mtl;
  texture map terpisah tidak dikirim).
- Sumber: CGTrader https://www.cgtrader.com/items/3237265/download-page
- Lisensi: Royalty Free CGTrader — model boleh dimasukkan ke game,
  tetapi file produk tidak boleh didistribusikan/diekstrak end user.
  Karena itu mesh TIDAK di-deploy dalam bentuk model apa pun dan
  file mentah tidak masuk repo publik.
- Pemasangan 18 Des 2026: mesh (276.385 face) di-render OFFLINE
  dari 8 sudut menjadi atlas sprite transparan
  assets/blood_atlas.webp (1024x512, material merah dari .mtl).
  Yang live hanya sprite hasil render itu sebagai cipratan
  stilisasi + partikel tetesan prosedural.

## Peti / box / kontainer arena (18 Des 2026)

- Bukan aset pihak ketiga: model prosedural buatan sendiri di
  index.html — tekstur canvas (papan kayu, peti militer olive
  berstempel SIGAP, kontainer bergelombang) + rangka geometri
  (tiang sudut, rel, brace diagonal) rata batas collider lama.
- Aset GLB CC0 (Kenney/Quaternius) dipertimbangkan tetapi tidak
  dipakai: skala non-uniform mengikuti collider arena yang
  beragam (mis. barikade 4,5x1,2, kontainer 12x2,8) akan
  mendistorsi model; prosedural pas persis dan nol unduhan.

## Pohon arena, senjata di tanah, orb heal (18 Des 2026)

- Pohon: model prosedural orisinal SIGAP (batang/cabang/tajuk blob
  InstancedMesh + tekstur kulit kayu/daun canvas yang digambar kode).
  Bukan aset pihak ketiga; tidak ada unduhan baru.
- Model senjata di tanah: prosedural orisinal SIGAP, bentuk generik
  mengikuti dimensi viewmodel sendiri. Bukan aset Point Blank.
- Orb heal FFA: ikon plus hijau 3D orisinal SIGAP. Mekanik terinspirasi
  genre shooter, tanpa menyalin aset/ikon game lain.

## Tekstur alas arena (18 Des 2026)

- Bukan aset pihak ketiga: tekstur prosedural buatan sendiri di
  index.html digambar canvas oleh kode (aspal agregat/retak/tambalan/
  oli + marka jalan, paving plaza, tanah Lembah Fosil, lantai kayu dan
  karpet Perpustakaan Tua, overlay noise makro). Nol unduhan baru.

## Gambar kartu senjata (18 Des 2026)

- assets/ui/senjata-*.webp adalah render dari model yang sudah
  tercatat di atas: GLB High Quaternius CC0 (M4/AK/MP7/AWP/Desert
  Eagle), granat GLB kiriman user, dan pisau prosedural buatan
  sendiri. Dirender headless three.js, latar transparan.

## Menara sniper + senjata tangan bot (18 Des 2026)
Tiga menara arena utama (tengah plaza, NE, SW) dan geometri senjata
di tangan bot per nama senjata adalah aset prosedural orisinal buatan
sendiri (tekstur fasad canvas, kotak gabungan), tanpa aset pihak
ketiga dan tanpa unduhan tambahan.

## Dinding/bangunan prosedural (18 Des 2026)
Fasad gudang/depo (panel beton, shutter, trim), bata gang bergrafiti
SIGAP, beton perimeter/pilar + pagar visual, pos jaga sudut, rak buku
+ panel kayu Perpustakaan Tua, batu Lembah Fosil, dan atap adalah
tekstur canvas orisinal buatan sendiri di index.html, tanpa aset pihak
ketiga dan tanpa unduhan tambahan.

## Model raptor Ally Mission grafik HIGH (kiriman user, 19 Des 2026)

- Karya: Raptor.FBX (FBX 7300) + Raptor_DF_0_q0l7.tga (tekstur
  2048x2048) + Raptor_OBJ.rar, diunggah user 19 Des 2026.
- Sumber/lisensi: belum disebut user — dicatat apa adanya, jangan
  dianggap bebas lisensi. Perlu dikonfirmasi user. Path internal FBX
  menyebut folder penjualan model low-poly, jadi perlakukan sebagai
  aset berlisensi yang file produknya tidak boleh didistribusikan.
- Pemasangan 19 Des 2026: FBX dikonversi offline, mesh statis tanpa
  skin/tulang/animasi bawaan disederhanakan 31.982 -> 14.240
  segitiga, tekstur diperkecil 2048 -> JPEG 1024, skala dinormalisasi
  menyamai raptor lama, lalu dikemas format proprietary SIGAPPAK1
  (gzip + keystream XOR) di assets/high/dino_raptor.pak (391.140
  byte); hanya runtime game yang men-decode. File mentah FBX/TGA/RAR
  tidak masuk repo publik dan tidak di-deploy polos. Grafik Low tetap
  raptor GLB lama; gagal muat paket High fallback ke model lama.
  Gerak jalan/lari/lompat/cakar/gigit dipetakan whole-body prosedural
  karena model tidak punya tulang/node kaki/kepala terpisah.
