#!/usr/bin/env python3
"""Deploy SIGAP arena shooter (single static HTML) to Cloudflare Worker game-fps
+ custom domain game.faalsight.web.id, via connector API. No minify.
HTML is gzip+base64 embedded in the Worker and decompressed at runtime.
Pattern follows aws-simulator-deploy.py."""
import base64, gzip, json, os, subprocess, sys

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
        for name in sorted(os.listdir(assets_dir)):
            if name.endswith((".glb", ".png")):
                raw = open(os.path.join(assets_dir, name), "rb").read()
                assets["/assets/" + name] = base64.b64encode(gzip.compress(raw, 9)).decode()
                print(f"asset {name} {len(raw)}B")
    manifest = open(os.path.join(ROOT, "manifest.webmanifest"), "rb").read()
    blob = base64.b64encode(gzip.compress(html, 9)).decode()
    chunks = [blob[i:i+8000] for i in range(0, len(blob), 8000)]
    print(f"html {len(html)}B gzip-b64 {len(blob)} chars chunks {len(chunks)}")
    chunks_js = ",\n".join(json.dumps(c) for c in chunks)
    worker = """// SIGAP arena shooter — static browser game, all state in the visitor's browser.
const CHUNKS = [
__CHUNKS__
];
const MANIFEST = __MANIFEST__;
const assetCache = {};
async function assetBytes(env, path) {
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
    assetCache[path] = await new Response(
      new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))
    ).arrayBuffer();
  }
  return assetCache[path];
}
let cached = null;
async function page() {
  if (!cached) {
    const gz = Uint8Array.from(atob(CHUNKS.join("")), c => c.charCodeAt(0));
    cached = await new Response(
      new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))
    ).text();
  }
  return cached;
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/manifest.webmanifest") {
      return new Response(MANIFEST, {headers: {
        "content-type": "application/manifest+json; charset=utf-8",
        "cache-control": "public, max-age=3600",
        "x-content-type-options": "nosniff"}});
    }
    if (url.pathname.startsWith("/assets/") && /\\.(glb|png)$/.test(url.pathname)) {
      const bytes = await assetBytes(env, url.pathname);
      if (!bytes) return new Response("Aset tidak ditemukan.", {status: 404});
      return new Response(bytes, {
        headers: {
          "content-type": url.pathname.endsWith(".png") ? "image/png" : "model/gltf-binary",
          "cache-control": "public, max-age=86400",
          "x-content-type-options": "nosniff"
        }
      });
    }
    if (url.pathname !== "/" && url.pathname !== "/index.html") {
      return new Response("Tidak ditemukan. Buka / untuk main SIGAP.", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8" }
      });
    }
    return new Response(await page(), {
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
""".replace("__CHUNKS__", chunks_js).replace("__MANIFEST__", json.dumps(manifest.decode()))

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
    print("kv namespace", ns_id)
    for path, b64 in assets.items():
        parts = [b64[i:i+45000] for i in range(0, len(b64), 45000)]
        for idx, part in enumerate(parts):
            up_js = """
async () => {
  const bin = atob(__B64__);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const r = await cloudflare.request({method: "PUT",
    path: `/accounts/${accountId}/storage/kv/namespaces/__NS__/values/__KEY__`,
    body: bytes, contentType: "application/octet-stream"});
  return JSON.stringify({success: r.success});
}
""".replace("__B64__", json.dumps(part)).replace("__NS__", ns_id) \
               .replace("__KEY__", path.replace("/", "%2F") + "%23" + str(idx))
            print("kv put", path, idx, cf_exec(up_js))
        cnt_js = """
async () => {
  const r = await cloudflare.request({method: "PUT",
    path: `/accounts/${accountId}/storage/kv/namespaces/__NS__/values/__KEY__`,
    body: "__COUNT__", contentType: "text/plain"});
  return JSON.stringify({success: r.success});
}
""".replace("__NS__", ns_id).replace("__KEY__", path.replace("/", "%2F") + "%23count") \
               .replace("__COUNT__", str(len(parts)))
        print("kv count", path, cf_exec(cnt_js))

    deploy_js = """
async () => {
  const NAME = "__NAME__", HOST = "__HOST__", ZONE = "__ZONE__";
  const code = __CODE__;
  const metadata = { main_module: "index.js", compatibility_date: "2026-11-20",
    bindings: [{type: "kv_namespace", name: "ASSETS_KV", namespace_id: "__NS__"}] };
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
