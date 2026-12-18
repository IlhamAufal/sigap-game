# SIGAP — Arena Shooter

Game FPS arena di browser, tanpa install. Rebranding bersih ala arena
shooter klasik: nama, map, senjata, dan aset orisinal SIGAP, tanpa aset,
map, teks, atau kode dari game mana pun.

**Live:** https://game.faalsight.web.id

## Mode

- **Team Deathmatch 5v5** (default) dan **Free For All** melawan bot,
  atau multiplayer satu room server-otoritatif (Cloudflare Durable Object).
- **Bomb Mission**: map Perpustakaan Tua, Site A/B bebas dipilih player,
  pasang/jinakkan bom, ronde tanpa respawn.
- **Ally Mission**: kabur dari dino di Lembah Fosil, dua ronde tukar peran,
  ronde kedua jadi T-Rex.

## Isi repo

- `index.html` — seluruh game klien (three.js, grafik Low/High, SFX
  WebAudio prosedural, bot NPC, HUD).
- `room.js` — server multiplayer (Durable Object), collider disuntik dari
  `server-colliders.json` saat deploy.
- `game-fps-deploy.py` — deploy ke Cloudflare Worker (tanpa minify).
  Kredensial tidak ada di repo; script memakai connector lokal pemilik.
- `LICENSES.md` — lisensi dan asal tiap aset pihak ketiga.
- `ASSET-AUDIT-solcloud.md` — audit aset kandidat yang ditolak/diambil.
- `tools/` — generator model dino dan uji WebSocket.

## Aset biner

GLB/WebP/PNG dan paket `dino_trex.pak` tidak ikut commit. Daftar path,
ukuran, dan SHA-256-nya ada di `assets-manifest.json`. Sesudah clone:

```bash
python3 fetch-assets.py
```

Script itu mengunduh aset dari situs live ke `assets/`, `assets/high/`,
dan `assets/ui/`, lalu memverifikasi hash tiap file. Sesudah itu game bisa
dijalankan dari server statis lokal mana pun.

Catatan lisensi aset: file motion Mixamo mentah dan mesh CGTrader mentah
(T-Rex, blood splash) sengaja tidak ada di repo; yang dipakai hanya hasil
retarget menyatu di GLB rig/ultra, paket ter-encode `dino_trex.pak`, dan
atlas sprite hasil render. Sumber/lisensi model granat belum dikonfirmasi
pemilik, dicatat apa adanya di `LICENSES.md`.

## Aturan proyek

- Kelancaran bermain kunci utama; fitur harus pasti kepakai.
- Deploy tanpa `--minify`; aset disajikan byte polos tanpa
  `content-encoding` (double-gzip pernah membuat GLB gagal dimuat).
- Grafik Low tetap ringan; High memakai model ultra/rig dan senjata GLB.
