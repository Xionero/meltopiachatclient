// pwa.js — ลงทะเบียน service worker และปุ่มติดตั้งแอปในหน้า Login
(function () {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch((err) => console.warn("SW:", err));
  }

  const btn = document.getElementById("installBtn");
  const hint = document.getElementById("installHint");
  const installed = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone;
  if (installed) return;

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let prompt = null;

  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    prompt = e;
    btn.classList.remove("hidden");
  });
  if (isIOS) btn.classList.remove("hidden");

  btn.addEventListener("click", async () => {
    if (prompt) {
      prompt.prompt();
      await prompt.userChoice;
      prompt = null;
      btn.classList.add("hidden");
    } else {
      hint.textContent = "กดปุ่มแชร์ของเบราว์เซอร์ แล้วเลือก “เพิ่มไปยังหน้าจอโฮม”";
    }
  });
  addEventListener("appinstalled", () => btn.classList.add("hidden"));
})();
