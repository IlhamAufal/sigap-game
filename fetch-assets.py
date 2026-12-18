#!/usr/bin/env python3
"""Unduh aset biner SIGAP dari situs live dan verifikasi SHA-256.

Aset biner (GLB/WebP/PNG/.pak) tidak ikut commit repo ini; daftar path,
ukuran, dan hash-nya ada di assets-manifest.json. Jalankan sekali sesudah
clone:  python3 fetch-assets.py
"""
import hashlib, json, os, sys, urllib.request

BASE = "https://game.faalsight.web.id/"
ROOT = os.path.dirname(os.path.abspath(__file__))

def main():
    manifest = json.load(open(os.path.join(ROOT, "assets-manifest.json")))
    gagal = []
    for a in manifest:
        dest = os.path.join(ROOT, a["path"])
        if os.path.exists(dest):
            data = open(dest, "rb").read()
            if hashlib.sha256(data).hexdigest() == a["sha256"]:
                print("ok (sudah ada)", a["path"]); continue
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        data = None
        for _ in range(4):
            try:
                req = urllib.request.Request(BASE + a["path"],
                    headers={"User-Agent": "Mozilla/5.0 (SIGAP fetch-assets)"})
                with urllib.request.urlopen(req) as r:
                    data = r.read()
                break
            except Exception:
                data = None
        if data is None:
            gagal.append(a["path"]); print("UNDUH GAGAL", a["path"]); continue
        h = hashlib.sha256(data).hexdigest()
        if h != a["sha256"] or len(data) != a["bytes"]:
            gagal.append(a["path"]); print("HASH BEDA", a["path"], len(data)); continue
        open(dest, "wb").write(data)
        print("unduh ok", a["path"], len(data))
    if gagal:
        print("GAGAL:", gagal); sys.exit(1)
    print("Semua", len(manifest), "aset cocok hash-nya.")

if __name__ == "__main__":
    main()
