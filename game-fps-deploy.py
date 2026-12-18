#!/usr/bin/env python3
"""Deploy SIGAP arena shooter (single static HTML) to Cloudflare Worker game-fps
+ custom domain game.faalsight.web.id, via connector API. No minify.
HTML is gzip+base64 embedded in the Worker and decompressed at runtime.
Pattern follows aws-simulator-deploy.py."""
import base64, gzip, hashlib, json, os, subprocess, sys

ROOT = os.path.expanduser("~/workspace/game-fps")
ZONE_ID = "9f61fc0af440a6600528bd9a72fee189"
HOSTNAME = "game.faalsight.web.id"
SCRIPT = "game-fps"
CF = "/opt/hatch/bin/cloudflare"

def cf_exec(js):
    args = json.dumps({"code": js})
    r = subprocess.run([CF, "execute", "--arguments-json", args],
                       capture_output=True, text=True)
    if r.returncode != 0:
        print("CF EXEC FAIL", r.returncode, r.stdout[-2000:], r.stderr[-2000:]); sys.exit(1)
    out = json.loads(r.stdout)
    return out["content"][0]["text"]

def main():
    html = open(os.path.join(ROOT, "index.html"), "rb").read()
    assets = {}
    assets_dir = os.path.join(ROOT, "assets")
    if os.path.isdir(assets_dir):
        # Termasuk subfolder assets/high/ untuk model grafik High.
        for dirpath, _dirs, files in os.walk(assets_dir):
            for name in sorted(files):
                if name.endswith((".glb", ".png", ".json", ".pak", ".webp")):
                    full = os.path.join(dirpath, name)
                    rel = os.path.relpath(full, assets_dir).replace(os.sep, "/")
                    raw = open(full, "rb").read()
                    assets["/assets/" + rel] = base64.b64encode(gzip.compress(raw, 9, mtime=0)).decode()
                    print(f"asset {rel} {len(raw)}B")
    manifest = open(os.path.join(ROOT, "manifest.webmanifest"), "rb").read()
    room = open(os.path.join(ROOT, "room.js")).read()
    colliders = open(os.path.join(ROOT, "server-colliders.json")).read().strip()
    assert "__COLLIDERS__" in room
    room = room.replace("__COLLIDERS__", colliders)
    blob = base64.b64encode(gzip.compress(html, 9, mtime=0)).decode()
    chunks = [blob[i:i+8000] for i in range(0, len(blob), 8000)]
    print(f"html {len(html)}B gzip-b64 {len(blob)} chars chunks {len(chunks)}")
    chunks_js = ",\n".join(json.dumps(c) for c in chunks)
    worker = """// SIGAP arena shooter — static browser game, all state in the visitor's browser.
const MANIFEST = __MANIFEST__;
const assetCache = {};
// Aset disimpan gzip di KV, tapi SELALU didekompresi di Worker.
// JANGAN kirim byte gzip dengan content-encoding: Cloudflare edge
// meng-gzip ulang respons itu (double-gzip), browser hanya membuka
// satu lapis, GLTFLoader menerima byte gzip dan gagal parse sehingga
// bot jatuh ke fallback balok (bug 16 Des 2026). Edge tetap meng-gzip
// respons polos ini untuk browser, jadi unduhan tetap kecil.
async function assetGzip(env, path) {
  if (!assetCache[path]) {
    const count = Number(await env.ASSETS_KV.get(path + "#count"));
    if (!count) return null;
    const parts = [];
    let total = 0;
    for (let i = 0; i < count; i++) {
      const part = new Uint8Array(await env.ASSETS_KV.get(path + "#" + i, {type: "arrayBuffer"}));
      parts.push(part); total += part.length;
    }
    const gz = new Uint8Array(total);
    let off = 0;
    for (const part of parts) { gz.set(part, off); off += part.length; }
    assetCache[path] = gz;
  }
  return assetCache[path];
}
async function assetBytes(env, path) {
  const gz = await assetGzip(env, path);
  if (!gz) return null;
  return await new Response(
    new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))
  ).arrayBuffer();
}
let cached = null;
async function page(env) {
  if (!cached) {
    const bytes = await assetBytes(env, "/index.html");
    cached = new TextDecoder().decode(bytes);
  }
  return cached;
}
__ROOM__
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/room/")) {
      const id = env.ROOM.idFromName("global");
      return env.ROOM.get(id).fetch(request);
    }
    if (url.pathname === "/manifest.webmanifest") {
      return new Response(MANIFEST, {headers: {
        "content-type": "application/manifest+json; charset=utf-8",
        "cache-control": "public, max-age=3600",
        "x-content-type-options": "nosniff"}});
    }
    if (url.pathname.startsWith("/assets/") && /\\.(glb|png|json|pak|webp)$/.test(url.pathname)) {
      const bytes = await assetBytes(env, url.pathname);
      if (!bytes) return new Response("Aset tidak ditemukan.", {status: 404});
      const headers = {
          "content-type": url.pathname.endsWith(".png") ? "image/png"
            : url.pathname.endsWith(".webp") ? "image/webp"
            : url.pathname.endsWith(".json") ? "application/json; charset=utf-8"
            : url.pathname.endsWith(".pak") ? "application/octet-stream"
            : "model/gltf-binary",
          "cache-control": "public, max-age=86400",
          "x-content-type-options": "nosniff"
        };
      return new Response(bytes, {headers});
    }
    if (url.pathname !== "/" && url.pathname !== "/index.html") {
      return new Response("Tidak ditemukan. Buka / untuk main SIGAP.", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8" }
      });
    }
    return new Response(await page(env), {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=3600",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "x-frame-options": "SAMEORIGIN"
      }
    });
  }
};
""".replace("__MANIFEST__", json.dumps(manifest.decode())).replace("__ROOM__", room)

    # Aset GLB ke KV (argumen CLI terbatas, unggah per potongan 45KB b64)
    ns_js = """
async () => {
  const list = await cloudflare.request({method: "GET",
    path: `/accounts/${accountId}/storage/kv/namespaces`, query: {per_page: 100}});
  let ns = (list.result || []).find(n => n.title === "sigap-assets");
  if (!ns) {
    const created = await cloudflare.request({method: "POST",
      path: `/accounts/${accountId}/storage/kv/namespaces`, body: {title: "sigap-assets"}});
    ns = created.result;
  }
  return JSON.stringify({id: ns.id, title: ns.title});
}
"""
    ns_id = json.loads(cf_exec(ns_js))["id"]
    print("kv namespace", ns_id, flush=True)
    assets["/index.html"] = blob
    # Inkremental: sha256 b64 tiap aset disimpan di KV (path#sha);
    # hanya aset berubah yang diunggah, dalam batch per panggilan API.
    shas = {path: hashlib.sha256(b64.encode()).hexdigest()
            for path, b64 in assets.items()}
    # Keadaan unggahan terakhir disimpan lokal; KV GET sha tidak andal
    # lewat connector, jadi file lokal ini sumber kebenaran inkremental.
    state_path = os.path.join(ROOT, ".deploy-state.json")
    try:
        existing = json.load(open(state_path))
        if not isinstance(existing, dict):
            existing = {}
    except Exception:
        existing = {}
    changed = [path for path in sorted(assets)
               if existing.get(path) != shas[path]]
    print("aset berubah:", changed, flush=True)
    # Daftar put: (key, b64-atau-teks, contentType)
    puts = []
    for path in changed:
        parts = [assets[path][i:i+34000]
                 for i in range(0, len(assets[path]), 34000)]
        for idx, part in enumerate(parts):
            puts.append((path + "#" + str(idx), part, "application/octet-stream"))
        puts.append((path + "#count", str(len(parts)), "text/plain"))
        puts.append((path + "#sha", shas[path], "text/plain"))
    # Batch ~102KB b64 per panggilan (batas argumen tunggal 128KB;
    # tiap panggilan cf_exec butuh approval user, batch kecil =
    # puluhan kartu approval). Potongan KV 34KB agar 3 potongan
    # muat satu batch.
    batches, cur, cur_len = [], [], 0
    for item in puts:
        if cur and cur_len + len(item[1]) > 108000:
            batches.append(cur); cur, cur_len = [], 0
        cur.append(item); cur_len += len(item[1])
    if cur: batches.append(cur)
    for bi, batch in enumerate(batches):
        up_js = """
async () => {
  let ok = 0;
  for (const [key, val, ct] of __ITEMS__) {
    let body = val;
    if (ct === "application/octet-stream") {
      const bin = atob(val);
      body = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) body[i] = bin.charCodeAt(i);
    }
    const r = await cloudflare.request({method: "PUT",
      path: `/accounts/${accountId}/storage/kv/namespaces/__NS__/values/` +
        encodeURIComponent(key),
      body, contentType: ct});
    if (r.success) ok++;
  }
  return JSON.stringify({ok, total: __TOTAL__});
}
""".replace("__ITEMS__", json.dumps(batch)).replace("__NS__", ns_id) \
   .replace("__TOTAL__", str(len(batch)))
        print("kv batch", bi + 1, "/", len(batches), cf_exec(up_js), flush=True)
    json.dump(shas, open(state_path, "w"))

    deploy_js = """
async () => {
  const NAME = "__NAME__", HOST = "__HOST__", ZONE = "__ZONE__";
  const code = __CODE__;
  const metadata = { main_module: "index.js", compatibility_date: "2026-11-20",
    bindings: [{type: "kv_namespace", name: "ASSETS_KV", namespace_id: "__NS__"},
      {type: "durable_object_namespace", name: "ROOM", class_name: "SigapRoom"}],
    migrations: {new_tag: "v1-multiplayer", new_sqlite_classes: ["SigapRoom"]} };
  try {
    const ns = await cloudflare.request({method: "GET",
      path: `/accounts/${accountId}/workers/durable_objects/namespaces`});
    if ((ns.result || []).some(n => n.class === "SigapRoom" && n.script === NAME))
      delete metadata.migrations;
  } catch(e) {}
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], {type: "application/json"}));
  form.append("index.js", new Blob([code], {type: "application/javascript+module"}), "index.js");
  const put = await cloudflare.request({method: "PUT",
    path: `/accounts/${accountId}/workers/scripts/${NAME}`, body: form});
  const sub = await cloudflare.request({method: "POST",
    path: `/accounts/${accountId}/workers/scripts/${NAME}/subdomain`,
    body: {enabled: true}});
  const dom = await cloudflare.request({method: "PUT",
    path: `/accounts/${accountId}/workers/domains`,
    body: {hostname: HOST, service: NAME, zone_id: ZONE, enabled: true}});
  return JSON.stringify({deployed: put.success, id: put.result && put.result.id,
    subdomain: sub.success,
    domain: dom.success, hostname: dom.result && dom.result.hostname,
    service: dom.result && dom.result.service, enabled: dom.result && dom.result.enabled});
}
""".replace("__NS__", ns_id).replace("__NAME__", SCRIPT).replace("__HOST__", HOSTNAME) \
   .replace("__ZONE__", ZONE_ID).replace("__CODE__", json.dumps(worker))
    print(cf_exec(deploy_js))

if __name__ == "__main__":
    main()
