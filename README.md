# SIGAP — Arena Shooter

Game FPS arena ringan yang berjalan penuh di browser, tanpa install. Mode utama
saat ini **5 vs 5** melawan bot: kamu + 4 bot sekutu biru melawan 5 bot musuh
merah, di satu map gudang/plaza low-poly.

**Live:** https://game.faalsight.web.id

SIGAP adalah rebranding bersih: nama, map, senjata, dan aset dibuat sendiri
(prosedural di kode + model GLB prajurit milik pemilik repo). Tempo mainnya
cepat ala arena shooter klasik, tapi tidak ada aset, map, teks, atau kode dari
game mana pun di dalamnya.

## Aturan proyek (penting)

- **Kelancaran bermain adalah kunci utama.** Fitur yang terasa berat
  (menurunkan FPS, membebani HP, susah dirawat) harus dilaporkan dan
  di-takeout, bukan dipertahankan demi daftar fitur.
- **Satu room / satu mode aktif saja** selama di Cloudflare. Mode lain boleh
  ada di kode, tapi tidak jalan barengan.
- Render hanya yang terlihat: frustum culling per objek, geometri/material
  bersama, pixel ratio dibatasi, pooling partikel/tracer, update bot jauh
  dibatasi frekuensinya.
- Deploy **tanpa minify** (bundle minified pernah merusak sesi di proyek
  lain; di sini juga dilarang).
- Commit message gaya caveman: satu baris pendek dengan prefix,
  mis. `feat: minimap`, `fix: collider`.
- Kredensial tidak pernah masuk repo/chat. Token Cloudflare dan sejenisnya
  dimasukkan pemilik sendiri di mesin/dashboard-nya.

## Arsitektur

- `index.html` — seluruh game dalam satu file statis (Three.js dari CDN,
  WebAudio untuk suara sintesis, tanpa file audio). Semua state di browser
  pemain; belum ada server multiplayer.
- `manifest.webmanifest` — PWA ringan (fullscreen, landscape, ikon di
  `/assets/`). Sengaja **tanpa service worker** agar versi lama tidak
  nyangkut di HP; konsekuensinya instalasi di sebagian browser hanya jadi
  shortcut layar utama.
- `game-fps-deploy.py` — deploy ke Cloudflare Worker `game-fps` +
  custom domain `game.faalsight.web.id` lewat connector API lokal pemilik.
  HTML di-gzip+base64 dan di-embed di Worker, didekompresi saat runtime.
  Aset biner (GLB/PNG) diunggah ke KV namespace `sigap-assets` per potongan
  dan disajikan Worker di `/assets/<nama>` dengan cache 1 hari.
- `assets/` — aset biner: `prajurit_pria_merah.glb`,
  `prajurit_wanita_biru.glb` (model bot, ~225–234 KB, ~2.000 triangle,
  tinggi ~1,79 m, node `Pinggul/Badan/Kepala/Lengan*/Paha*/Betis*`),
  `icon-192.png`, `icon-512.png`. Di produksi aset ini disajikan dari KV
  Worker di `/assets/`; salinan sumbernya ada di folder `assets/` repo ini
  (bila belum ter-upload, lihat catatan di bawah).

### Sistem penting di `index.html`

- **Collider satu sumber data**: dinding/bangunan/peti adalah data AABB yang
  sama untuk tabrakan pemain & bot, tembakan (ray analitik slab-method),
  granat, line-of-sight bot, pathfinding grid A\* bot, dan denah minimap.
- **Senjata sebagai data**: `WEAPONS` berisi konfigurasi tiap senjata
  (damage badan/headshot, fire rate, magasin, reload, spread, recoil, zoom
  scope, karakter suara). Damage text membaca nilai aktual dari konfigurasi
  senjata aktif. Senjata saat ini: M4, AK, MP7, AWP (primary), Desert Eagle
  (secondary), pisau (melee), granat.
- **Slot senjata**: `1` primary, `2` secondary, `3` melee, `4` granat
  (numpad juga bekerja). Tombol `T` hanya mengganti primary saat menu/respawn.
  Granat tidak langsung melempar: klik kiri ditahan = menahan (indikator
  kekuatan), dilepas = dilempar.
- **Skor berbasis tim**: `TEAMS.ally` / `TEAMS.enemy`, siap mode tim lain
  (mis. 5vs2) tanpa mengubah cara skor dihitung.
- **Animasi prosedural**: reload viewmodel (magasin lepas/masuk/kokang),
  siklus jalan bot mengikuti jarak nyata agar kaki tidak meluncur
  (fase/bobot per bot), pose aim, flinch, roboh saat mati.
- **Scope**: bingkai scope dengan jendela bidik transparan, FOV menyempit,
  akurasi naik, gerak melambat. Spread dinamis + crosshair mengikuti spread.
- **Minimap**: denah dari collider asli, sekutu selalu terlihat, musuh hanya
  bila ≤22 m atau baru menembak (keadilan).
- **Ping**: diukur dari browser ke asal game tiap 2 detik, bar hijau/kuning/
  merah.

## Kontrol

### PC

- WASD/panah gerak, mouse aim (pointer lock), klik kiri tahan tembak
- Klik kanan tahan: scope · Shift sprint · Spasi lompat · Ctrl/C jongkok
- R reload · 1/2/3/4 slot senjata · T ganti primary (menu/respawn saja)
- Granat (slot 4): klik kiri tahan lalu lepas untuk melempar
- Tab tahan: leaderboard antar tim · Esc menu

### HP (GUI minimalis ala FPS mobile)

- Joystick kiri bawah, geser sisi kanan untuk aim
- Tombol tembak besar kanan bawah + tembak tambahan kecil kiri; sambil
  menahan tombol tembak, geser jari seperti joystick untuk mengendalikan
  recoil (geser bawah menahan spray)
- Ikon kecil transparan: scope, lompat; konsol sekunder collapsible (⋯)
  berisi slot 1/2/3/4, leaderboard, reload, jongkok
- Tengah layar bersih untuk POV; health bar tipis di bawah tengah

## Deploy

```bash
python3 game-fps-deploy.py
```

Script mengharapkan sumber di `~/workspace/game-fps/` dan akses Cloudflare
connector lokal pemilik (`/opt/hatch/bin/cloudflare`). Jangan deploy dengan
`--minify`. Setelah deploy, verifikasi: halaman live 200 dan identik dengan
sumber, aset `/assets/*.glb` 200, manifest 200.

## Catatan aset biner

Snapshot push yang dipakai untuk upload awal repo ini hanya menerima teks
UTF-8, jadi file biner (`assets/*.glb`, `assets/*.png`) mungkin belum masuk
repo. Pemilik bisa meng-upload-nya sendiri lewat web GitHub ke folder
`assets/`. Game live tidak terpengaruh karena aset produksi disajikan dari
KV Worker di `/assets/`.

## Arah berikutnya (belum dikerjakan)

- Multiplayer satu room (mis. Cloudflare Durable Objects); pengumuman
  headshot/kill beruntun baru masuk akal saat ada pemain manusia.
- Mode dinosaur / ally mission memakai fondasi yang sama.
- Setting grafis Low/Medium/Ultra bila grafis naik kelas.
- Server pindah ke PC pemilik bila beban multiplayer nyata; selama statis,
  Cloudflare lebih unggul.
