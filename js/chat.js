// chat.js — ช่องพิมพ์แชทด้านล่าง + ประวัติแชท (คอมกด Enter, มือถือกดปุ่มแชท)
(function () {
  const MAX_HISTORY = 40; // เก็บข้อความเก่าได้ประมาณนี้

  const style = document.createElement("style");
  style.textContent = `
    #chatLog {
      position: fixed;
      z-index: 54;
      left: 50%;
      transform: translateX(-50%);
      width: min(420px, 82vw);
      max-height: min(26vh, 200px);
      overflow-y: auto;
      overflow-x: hidden;
      pointer-events: none;
      display: none;
      flex-direction: column;
      gap: 3px;
      padding: 2px 0;
      scrollbar-width: thin;
      scrollbar-color: rgba(148,163,184,.35) transparent;
      /* PC: ยกสูงพ้น skill hotbar */
      bottom: calc(168px + env(safe-area-inset-bottom, 0px));
    }
    /* มือถือ: ตำแหน่งเดิมที่โอเคแล้ว */
    @media (pointer: coarse) {
      #chatLog {
        bottom: calc(118px + env(safe-area-inset-bottom, 0px));
      }
    }
    #chatLog::-webkit-scrollbar { width: 3px; }
    #chatLog::-webkit-scrollbar-thumb { background: rgba(148,163,184,.35); border-radius: 3px; }
    #chatLog .chat-line {
      pointer-events: none;
      padding: 2px 4px;
      background: none;
      border: none;
      color: #f8fafc;
      font: 15px/1.45 Prompt, sans-serif;
      word-break: break-word;
      -webkit-text-stroke: 0.65px #000;
      paint-order: stroke fill;
      text-shadow:
        0 0 2px #000,
        1px 0 0 #000,
        -1px 0 0 #000,
        0 1px 0 #000,
        0 -1px 0 #000;
      animation: chatFadeIn .18s ease-out;
    }
    #chatLog .chat-line .chat-name {
      color: #7dd3fc;
      font-weight: 600;
      margin-right: 6px;
    }
    #chatLog .chat-line.me .chat-name { color: #86efac; }
    @keyframes chatFadeIn {
      from { opacity: 0; transform: translateY(3px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    #chatForm {
      position: fixed;
      z-index: 55;
      left: 50%;
      transform: translateX(-50%);
      display: none;
      gap: 6px;
      width: min(420px, 82vw);
      /* PC: เหนือ skill bar */
      bottom: calc(128px + env(safe-area-inset-bottom, 0px));
    }
    @media (pointer: coarse) {
      #chatForm {
        bottom: calc(82px + env(safe-area-inset-bottom, 0px));
      }
    }
    #chatForm input {
      flex: 1;
      min-width: 0;
      padding: 8px 12px;
      border-radius: 12px;
      border: none;
      outline: none;
      background: rgba(10, 15, 28, 0.55);
      color: #f8fafc;
      font: 16px Prompt, sans-serif;
      user-select: text;
      -webkit-user-select: text;
      touch-action: auto;
      -webkit-text-stroke: 0.4px #000;
      text-shadow: 0 1px 2px rgba(0,0,0,.75);
    }
    #chatForm input::placeholder {
      color: rgba(248,250,252,.5);
      -webkit-text-stroke: 0;
      text-shadow: none;
    }
    #chatForm button {
      padding: 0 16px;
      border: none;
      border-radius: 12px;
      background: rgba(2, 132, 199, 0.85);
      color: #fff;
      font: 600 14px Prompt, sans-serif;
      text-shadow: 0 1px 2px rgba(0,0,0,.5);
    }
  `;
  document.head.appendChild(style);

  // ---------- ประวัติแชท ----------
  const log = document.createElement("div");
  log.id = "chatLog";
  log.setAttribute("aria-live", "polite");
  document.body.appendChild(log);

  function ensureLogVisible() {
    if (typeof inGame !== "undefined" && inGame) log.style.display = "flex";
  }

  window.addChatHistory = function (handle, text) {
    if (!handle || !text) return;
    ensureLogVisible();
    const line = document.createElement("div");
    line.className = "chat-line";
    const me =
      typeof session !== "undefined" &&
      session &&
      session.handle &&
      handle.toLowerCase() === String(session.handle).toLowerCase();
    if (me) line.classList.add("me");
    const name = document.createElement("span");
    name.className = "chat-name";
    name.textContent = handle;
    line.appendChild(name);
    line.appendChild(document.createTextNode(text));
    log.appendChild(line);
    while (log.children.length > MAX_HISTORY) log.removeChild(log.firstChild);
    log.scrollTop = log.scrollHeight;
  };

  setInterval(() => {
    if (typeof inGame === "undefined") return;
    log.style.display = inGame ? "flex" : "none";
  }, 400);

  // ---------- ฟอร์มพิมพ์ ----------
  const form = document.createElement("form");
  form.id = "chatForm";
  form.innerHTML =
    '<input maxlength="80" autocomplete="off" enterkeyhint="send" placeholder="พิมพ์ข้อความ..." aria-label="พิมพ์ข้อความแชท"><button type="submit">ส่ง</button>';
  document.body.appendChild(form);
  const input = form.querySelector("input");

  const close = () => {
    form.style.display = "none";
    input.value = "";
    input.blur();
  };

  window.openChat = () => {
    if (!inGame || activeModal) return;
    Object.keys(keys).forEach((k) => (keys[k] = false));
    mouseAttackHeld = false;
    form.style.display = "flex";
    ensureLogVisible();
    input.focus();
  };

  window.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.repeat || !inGame || activeModal) return;
    if (form.style.display === "flex") return;
    e.preventDefault();
    window.openChat();
  });

  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") close();
  });
  input.addEventListener("blur", close);
  form.querySelector("button").addEventListener("pointerdown", (e) => e.preventDefault());
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (text && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "chat", text }));
    }
    close();
  });
})();
