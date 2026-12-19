// ---------- Board zoom ----------
const ZOOM_MIN = 0.4;
const ZOOM_MAX = 2;

let zoom = 1;
let pinch = null;

// Applies the current zoom without re-rendering the board
function applyZoom() {
  const sizer = $("sizer");
  const canvas = $("canvas");
  if (!sizer || !canvas) return;

  sizer.style.width = CANVAS_W * zoom + "px";
  sizer.style.height = CANVAS_H * zoom + "px";
  canvas.style.transform = `scale(${zoom})`;
  $("zoomFit").textContent = Math.round(zoom * 100) + "%";
}

// Changes the zoom and keeps the point under (ax, ay) in place
function setZoom(next, ax, ay) {
  const board = $("board");
  if (!board) return;

  next = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next));
  if (next === zoom) return;

  const x = ax ?? board.clientWidth / 2;
  const y = ay ?? board.clientHeight / 2;
  const cx = (board.scrollLeft + x) / zoom;
  const cy = (board.scrollTop + y) / zoom;

  zoom = next;
  applyZoom();
  board.scrollLeft = cx * zoom - x;
  board.scrollTop = cy * zoom - y;
}

// Zooms so that all cards are visible
function fitBoard(c) {
  const board = $("board");
  if (!board) return;

  if (!c.board.nodes.length) {
    zoom = 1;
    applyZoom();
    return;
  }

  const xs = c.board.nodes.map((n) => n.x);
  const ys = c.board.nodes.map((n) => n.y);
  const minX = Math.min(...xs) - 30;
  const minY = Math.min(...ys) - 30;
  const width = Math.max(...xs) + 132 + 30 - minX;
  const height = Math.max(...ys) + 190 + 30 - minY;

  const fit = Math.min(board.clientWidth / width, board.clientHeight / height, 1.2);
  zoom = Math.max(ZOOM_MIN, fit);
  applyZoom();
  board.scrollLeft = Math.max(0, minX * zoom);
  board.scrollTop = Math.max(0, minY * zoom);
}

// ---------- Buttons ----------
document.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn || !["zoomIn", "zoomOut", "zoomFit"].includes(btn.id)) return;

  sound.click();
  if (btn.id === "zoomIn") setZoom(zoom * 1.25);
  if (btn.id === "zoomOut") setZoom(zoom / 1.25);
  if (btn.id === "zoomFit") fitBoard(currentCase());
});

// ---------- Pinch with two fingers ----------
function touchDist(t) {
  return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
}

document.addEventListener("touchstart", (e) => {
  const board = $("board");
  if (!board || e.touches.length !== 2 || !board.contains(e.target)) return;
  pinch = { dist: touchDist(e.touches), zoom };
}, { passive: true });

document.addEventListener("touchmove", (e) => {
  if (!pinch || e.touches.length !== 2) return;
  e.preventDefault();

  const rect = $("board").getBoundingClientRect();
  const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
  const my = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
  setZoom(pinch.zoom * (touchDist(e.touches) / pinch.dist), mx, my);
}, { passive: false });

document.addEventListener("touchend", (e) => {
  if (e.touches.length < 2) pinch = null;
});

// ---------- Trackpad pinch and Ctrl + wheel ----------
document.addEventListener("wheel", (e) => {
  const board = $("board");
  if (!board || !e.ctrlKey || !board.contains(e.target)) return;
  e.preventDefault();

  const rect = board.getBoundingClientRect();
  setZoom(zoom * Math.exp(-e.deltaY * 0.01), e.clientX - rect.left, e.clientY - rect.top);
}, { passive: false });
