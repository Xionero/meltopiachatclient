// โหลดจากเน็ตก่อนเสมอ (อัปเดตเกมแล้วเห็นทันที) ใช้ cache เฉพาะตอนเน็ตหลุด
const CACHE = "rpg-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // ไม่ยุ่งกับ API, โดเมนอื่น และการโหลดเสียงแบบแบ่งช่วง
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.includes("/api/") || req.headers.has("range")) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.status === 200) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)));
        }
        return res;
      })
      .catch(async () => (await caches.match(req)) || Response.error())
  );
});
