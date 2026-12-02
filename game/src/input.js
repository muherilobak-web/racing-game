// input.js — Masukan keyboard dan tetikus.
//
// Panah atau WASD untuk gas/rem/setir, spasi untuk rem, P jeda, R ulang
// instan, M bisu, Enter mulai. Klik tetikus dipakai untuk tombol di layar
// (mulai, balapan lagi). Tombol panah dan spasi dicegah menggulir halaman.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const clicks = [];

  const keyName = (e) => {
    const k = e.key.toLowerCase();
    if (k === " ") return "space";
    return k;
  };

  window.addEventListener("keydown", (e) => {
    const k = keyName(e);
    if (
      ["arrowup", "arrowdown", "arrowleft", "arrowright", "space"].includes(k)
    ) {
      e.preventDefault();
    }
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener("keyup", (e) => {
    keys.delete(keyName(e));
  });
  window.addEventListener("blur", () => {
    keys.clear();
  });

  canvas.addEventListener("mousedown", (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    clicks.push({
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    });
  });

  function controlFromKeys() {
    const up = keys.has("arrowup") || keys.has("w");
    const down = keys.has("arrowdown") || keys.has("s");
    const left = keys.has("arrowleft") || keys.has("a");
    const right = keys.has("arrowright") || keys.has("d");
    const space = keys.has("space");
    return {
      throttle: up ? 1 : 0,
      brake: down || space ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
    };
  }

  function wasPressed(k) {
    return pressed.has(k);
  }

  function endFrame() {
    pressed.clear();
    clicks.length = 0;
  }

  return { keys, pressed, clicks, controlFromKeys, wasPressed, endFrame };
}
