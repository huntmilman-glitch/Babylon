import { S } from "./resolutions.js";
import { normalized } from "./generation.js";
import { context, decodePhoto, png, saveFile } from "./images.js";
import { PREFIX, MAX_ADDRESS_INPUT } from "./addresses.js";
import {
  seedRecord,
  randomRecord,
  photoRecord,
  firstRecord,
  getCanvas,
  getAddress,
  openRecord,
  neighborRecord,
} from "./rooms.js";

const $ = (id) => document.getElementById(id);
const infoDialog = $("projectInfo");
const infoButton = $("openInfo");
infoButton.addEventListener("click", () => {
  if (!infoDialog.open) infoDialog.showModal();
});
$("closeInfo").addEventListener("click", () => infoDialog.close());
infoDialog.addEventListener("close", () => infoButton.focus());
const view = $("view");
const ctx = context(view);
let quality = "L",
  current = null,
  operation = 0,
  display = 0,
  idle = null;
let busy = false;

function status(message = "", error = false) {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
}
function start(message = "") {
  const token = ++operation;
  busy = Boolean(message);
  status(message);
  return token;
}
function finish(token, message = "", error = false) {
  if (token !== operation) return;
  busy = false;
  status(message, error);
}
function errorMessage(error) {
  return error instanceof Error ? error.message : "Unknown error";
}
function cancelPreview() {
  if (!idle) return;
  if (idle.kind === "idle") cancelIdleCallback(idle.id);
  else clearTimeout(idle.id);
  idle = null;
}
function render() {
  if (!current) return;
  const token = ++display,
    rec = current,
    q = quality,
    n = S[q];
  if (view.width !== n || view.height !== n) view.width = view.height = n;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(getCanvas(rec, q), 0, 0);
  view.classList.toggle("low", q === "L");
  view.setAttribute("aria-label", `${rec.name}, ${n} × ${n}`);
  $("resultName").textContent = rec.name;
  cancelPreview();
  const preview = $("addressPreview");
  function update() {
    idle = null;
    if (token !== display) return;
    getAddress(rec, q)
      .then((address) => {
        if (token === display)
          preview.textContent =
            address.length > 100 ? address.slice(0, 100) + "…" : address;
      })
      .catch(() => {
        if (token === display) preview.textContent = "Address error";
      });
  }
  if (rec.kind === "seed" || rec.addresses[q]) update();
  else {
    preview.textContent = `${PREFIX}-${q}…`;
    idle = globalThis.requestIdleCallback
      ? { kind: "idle", id: requestIdleCallback(update, { timeout: 350 }) }
      : { kind: "timer", id: setTimeout(update, 40) };
  }
}
function show(rec, q = quality) {
  current = rec;
  quality = q;
  for (const k of ["L", "H"]) {
    const button = $(k === "L" ? "ql" : "qh");
    button.classList.toggle("active", k === q);
    button.setAttribute("aria-pressed", String(k === q));
  }
  render();
}
function tab(name, cancel = true) {
  if (cancel) start();
  for (const button of document.querySelectorAll("[data-tab]")) {
    const active = button.dataset.tab === name;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  for (const [id, key] of [
    ["nameForm", "name"],
    ["photoForm", "photo"],
    ["addressForm", "address"],
  ]) {
    $(id).hidden = key !== name;
  }
}
function changeQuality(q) {
  // A quality choice is an explicit new action; an older import must not overwrite it.
  start();
  if (q !== quality) show(current, q);
}
$("ql").onclick = () => changeQuality("L");
$("qh").onclick = () => changeQuality("H");
for (const button of document.querySelectorAll("[data-tab]"))
  button.onclick = () => tab(button.dataset.tab);
$("nameForm").onsubmit = (event) => {
  event.preventDefault();
  const token = start(),
    name = $("nameInput").value.trim();
  if (!name) return finish(token, "Enter a name", true);
  show(seedRecord(name, "name:" + normalized(name)));
};
$("newRandom").onclick = () => {
  start();
  show(randomRecord());
};
function neighbor(delta) {
  start();
  show(neighborRecord(current, quality, delta));
}
$("prevImage").onclick = () => neighbor(-1);
$("nextImage").onclick = () => neighbor(1);
document.addEventListener("keydown", (event) => {
  if (
    infoDialog.open ||
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.isComposing ||
    event.target.closest?.("input,textarea,select,[contenteditable=true]")
  )
    return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    neighbor(event.key === "ArrowLeft" ? -1 : 1);
  }
});
async function handlePhoto(file) {
  if (!file) return;
  tab("photo", false);
  const token = start("Loading image…");
  try {
    const images = await decodePhoto(file);
    if (token !== operation) return;
    show(photoRecord(images, file.name || "Pasted photo"));
    finish(token);
  } catch (error) {
    finish(token, errorMessage(error), true);
  }
}
$("file").onchange = (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  void handlePhoto(file);
};
// Prevent file navigation without stopping events from reaching the upload zone.
for (const name of ["dragover", "drop"]) {
  document.addEventListener(name, (event) => {
    if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
  });
}

const drop = $("drop");
drop.onclick = () => $("file").click();
for (const name of ["dragenter", "dragover"])
  drop.addEventListener(name, (event) => {
    event.preventDefault();
    drop.classList.add("drag");
  });
for (const name of ["dragleave", "drop"])
  drop.addEventListener(name, (event) => {
    event.preventDefault();
    drop.classList.remove("drag");
  });
drop.addEventListener(
  "drop",
  (event) => void handlePhoto(event.dataTransfer.files[0]),
);
document.addEventListener("paste", (event) => {
  if (infoDialog.open) return;
  const file = Array.from(event.clipboardData?.items || [])
    .find((item) => item.kind === "file" && item.type.startsWith("image/"))
    ?.getAsFile();
  if (file) {
    event.preventDefault();
    void handlePhoto(file);
  }
});
async function openAddress(input, token = start("Reading address…")) {
  try {
    const { rec, q } = await openRecord(input);
    if (token !== operation) return;
    show(rec, q);
    finish(token);
  } catch (error) {
    finish(token, errorMessage(error), true);
  }
}
$("addressForm").onsubmit = (event) => {
  event.preventDefault();
  void openAddress($("addressInput").value);
};
$("importAddress").onclick = () => $("addressFile").click();
$("addressFile").onchange = async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  const token = start("Reading file…");
  if (file.size > MAX_ADDRESS_INPUT)
    return finish(token, "Address file is too large", true);
  try {
    const input = await file.text();
    if (token !== operation) return;
    $("addressInput").value = input;
    await openAddress(input, token);
  } catch (error) {
    finish(token, errorMessage(error), true);
  }
};
function exportAction(id, action) {
  const button = $(id);
  button.onclick = async () => {
    const rec = current,
      q = quality,
      token = operation,
      shown = display;
    if (button.disabled || !rec) return;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    try {
      await action(
        rec,
        q,
        () => token === operation && shown === display && !busy,
      );
    } catch (error) {
      if (token === operation && shown === display && !busy)
        status(errorMessage(error), true);
    } finally {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  };
}
exportAction("copyAddress", async (rec, q, isCurrent) => {
  const address = await getAddress(rec, q);
  try {
    await navigator.clipboard.writeText(address);
    if (isCurrent()) status("Address copied");
  } catch {
    if (!isCurrent()) return;
    tab("address", false);
    $("addressInput").value = address;
    $("addressInput").focus();
    $("addressInput").select();
    status("Copy the selected address manually or download the TXT file");
  }
});
exportAction("downloadImage", async (rec, q, isCurrent) => {
  saveFile(await png(getCanvas(rec, q)), `babel-${q}-${S[q]}.png`);
  if (isCurrent()) status("PNG ready");
});
exportAction("downloadAddress", async (rec, q, isCurrent) => {
  const address = await getAddress(rec, q);
  saveFile(
    new Blob([address], { type: "text/plain;charset=utf-8" }),
    `babel-${q}-address.txt`,
  );
  if (isCurrent()) status("TXT ready");
});
show(firstRecord());
