# Audit aset solcloud/Counter-Strike untuk SIGAP High

Tanggal: 16 Des 2026. Repo sumber tidak punya LICENSE root, jadi kode
dan file repo TIDAK disalin. Aset yang diambil diperoleh dari sumber
asli berlisensi yang dirujuk README repo tersebut.

## Yang diambil (tahap 1, live)

Sumber asli: Ultimate Gun Pack oleh Quaternius, halaman resmi
https://quaternius.com/packs/ultimategun.html (unduhan Google Drive
resmi dari halaman itu). License.txt di dalam pack: **CC0 1.0
Universal (public domain)**, terverifikasi langsung dari file pack.
itch.io resmi pack yang sama juga menyatakan CC0. Format asli OBJ+MTL,
dikonversi sendiri ke GLB (tanpa texture, warna material MTL),
orientasi laras -Z.

| Slot SIGAP | Model asli | Triangle | GLB | gzip (unduhan) |
|---|---|---|---|---|
| M4 | AssaultRifle2_1 | 1.930 | 105.784 B | 22.552 B |
| AK | AssaultRifle_2 (kayu) | 1.306 | 74.244 B | 15.618 B |
| MP7 | SubmachineGun_1 | 1.164 | 62.356 B | 11.866 B |
| AWP | SniperRifle_3 (hijau thumbhole) | 1.722 | 95.684 B | 20.797 B |
| Desert Eagle | Pistol_6 (slide panjang) | 1.878 | 101.588 B | 21.820 B |

Total tambahan unduhan High: **439.656 B (±430 KB) apa adanya** untuk
kelima senjata — terverifikasi live, Cloudflare edge tidak meng-gzip
content-type model/gltf-binary (potensi gzip-nya ±92,7 KB bila jalur
kompresi aman ditemukan; jalur gzip Worker tidak disentuh karena
riwayat bug double-gzip).
Catatan: ini menggantikan rencana awal memakai AWP Sketchfab CC BY
(un1que, 2,95 MB) dan mengisi gap MP7 — keduanya ternyata ada padanan
CC0 di pack yang sama, jadi tidak perlu atribusi CC BY dan jauh lebih
ringan. Pistol_6 siluetnya Desert Eagle (slide panjang ber-rail),
bukan Glock generik, jadi layak untuk slot Desert Eagle.

Atribusi: CC0 tidak mewajibkan, tapi kredit dicantumkan di menu game
("Model senjata grafik HIGH: Ultimate Gun Pack oleh Quaternius (CC0)")
dan di LICENSES.md.

## Audit 17 model repo solcloud

Lisensi menurut README model repo; verdict untuk SIGAP:

| Aset repo | Penulis / lisensi klaim | Ukuran | Verdict | Alasan |
|---|---|---|---|---|
| knife.glb | Kenney, public domain | 426 KB | TUNDA | Genggaman pisau taktis prosedural baru disetujui user; model polos tanpa tangan berisiko merusak rasa. Ambil hanya bila user mau. |
| ak.glb | Quaternius, public domain | 362 KB | AMBIL (dari sumber asli) | AssaultRifle_2 CC0 terverifikasi. |
| m4.glb | Quaternius, public domain | 496 KB | AMBIL (dari sumber asli) | AssaultRifle2_1 CC0 terverifikasi. |
| pistol.glb | Quaternius, public domain | 370 KB | AMBIL varian lebih cocok | Pistol_6 (Desert Eagle) dari pack sama, bukan pistol generik repo. |
| bomb.glb | solcloud, public domain | 297 KB | TUNDA | Tidak ada sumber asli terpisah dari repo; prop bom prosedural SIGAP sudah jalan. |
| kit.glb | šimon, public domain | 1,42 MB | TUNDA | Sama: tanpa sumber asli, besar, belum ada kebutuhan visual. |
| player.glb | ReadyPlayerMe, "CC4" | 2,24 MB | TOLAK | Lisensi meragukan (ReadyPlayerMe bukan CC BY bebas), karakter SIGAP sudah punya ultra+rig. |
| awp.glb | un1que Sketchfab, CC BY | 2,95 MB | TUNDA/tidak perlu | Ada SniperRifle_3 CC0 jauh lebih ringan; hindari beban atribusi+optimasi. |
| usp.glb | xinus22 Sketchfab, CC BY | 1,75 MB | TOLAK | Model Half-Life 2 USP, risiko IP, tidak ada slotnya. |
| p250.glb | csgolaser Sketchfab, CC BY | 1,52 MB | TOLAK | Skin CS:GO, risiko IP Valve. |
| decoy.glb | kidsing Sketchfab, CC BY | 1,45 MB | TUNDA | Tidak ada slot decoy; granat prosedural cukup. |
| flashbang.glb | Alex008 Sketchfab, CC BY | 3,64 MB | TUNDA | Tidak ada slot flashbang; terlalu besar. |
| highexplosive.glb | GANJACKSON TONY, CC BY | 0,94 MB | TUNDA | Granat slot 4 prosedural + tangan; model polos belum tentu lebih baik. |
| incendiary.glb | kidsing, CC BY | 1,54 MB | TUNDA | Tidak ada slot incendiary. |
| molotov.glb | Shivansh Singh, CC BY | 1,83 MB | TUNDA | Tidak ada slot molotov. |
| smoke.glb | GANJACKSON TONY, CC BY | 0,91 MB | TUNDA | Tidak ada slot smoke. |
| map default.glb | Leafia dev, klaim CC0 | 25 MB | TOLAK mutlak | Replika de_dust2, IP Valve, dan 25 MB melawan prinsip ringan. |

## Suara / gambar / font

- Suara: freesound.org per file (lisensi campuran, harus cek satu-satu
  di freesound.org/s/ID). SIGAP suara sintesis WebAudio; TUNDA semua,
  tidak ada kebutuhan mendesak.
- Voice: rekaman teman proyek, public domain menurut README, tapi
  konteks football/CS tidak cocok SIGAP. TOLAK.
- HDR Poly Haven kloofendal (CC0): kandidat environment High nanti,
  TUNDA (belum ada jalur env map di SIGAP, jangan over-engineering).
- locker_room.jpg Flickr CC BY: tidak cocok. TOLAK.
- csgo_icons.ttf dari unknowncheats: lisensi tidak jelas + IP CS.
  TOLAK.

## Integrasi

- Hanya grafik HIGH; Low prosedural persis seperti sebelumnya.
- Muat async tercatat di loading screen MENYIAPKAN ARENA; gagal muat
  fallback prosedural diam-diam.
- Skala normalisasi bounding box: M4 0,92 m, AK 0,98 m, MP7 0,62 m,
  AWP 1,25 m, Desert Eagle 0,42 m (sebanding viewmodel prosedural).
- Scope ADS, anti-clipping (depthTest false, renderOrder 10), slot/
  Q/T, dan muzzle flash di ujung laras dipertahankan. Magasin bukan
  node terpisah: reload High pose seluruh senjata, tanpa magasin lepas.
- Gameplay/hitbox/statistik/multiplayer tidak berubah.
