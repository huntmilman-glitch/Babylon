import { S } from "./resolutions.js";
import { normalized } from "./generation.js";
import { context, decodePhoto, png, saveFile } from "./images.js";
import { PREFIX, MAX_ADDRESS_INPUT, encodeSeed } from "./addresses.js";
import {
  seedRecord,
  randomRecord,
  photoRecord,
  firstRecord,
  getCanvas,
  encodeFrame,
  openRecord,
  neighborRecord,
} from "./rooms.js";

// Preview, Copy and TXT share one job for the displayed frame.
let encodingJob = null;

function clearEncoding() {
  if (!encodingJob) return;
  clearTimeout(encodingJob.timer);
  $("encoding").textContent = "";
  encodingJob = null;
}
async function getAddress(rec, q) {
  if (rec !== current || q !== quality)
    throw new DOMException("Frame changed", "AbortError");
  if (rec.addresses[q]) return rec.addresses[q];
  if (rec.kind === "seed") {
    rec.addresses[q] = encodeSeed(rec.seed, q);
    return rec.addresses[q];
  }
  if (encodingJob) return encodingJob.task;

  const controller = new AbortController();
  const job = { controller, timer: null };
  encodingJob = job;
  if (q === "H") {
    job.timer = setTimeout(() => {
      if (encodingJob === job) $("encoding").textContent = "Encoding address…";
    }, 100);
  }
  job.task = encodeFrame(rec, q, controller.signal).finally(() => {
    if (encodingJob === job) clearEncoding();
  });
  return job.task;
}
const $ = (id) => document.getElementById(id);
$("addressInput").maxLength = MAX_ADDRESS_INPUT;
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

let confirmationTimer;
function confirmExport(message = "") {
  clearTimeout(confirmationTimer);
  $("confirmation").textContent = message;
  if (message) confirmationTimer = setTimeout(() => confirmExport(), 3500);
}
function status(message = "", error = false) {
  confirmExport();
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
  encodingJob?.controller.abort();
  clearEncoding();
  confirmExport();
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
      .catch((error) => {
        if (token !== display) return;
        preview.textContent =
          error?.name === "AbortError" ? "Encoding cancelled" : "Address error";
      });
  }
  if (rec.kind === "seed" || rec.addresses[q]) {
    preview.textContent = "";
    update();
  } else {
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
const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
function tab(name, cancel = true) {
  if (cancel) start();
  for (const button of tabs) {
    const active = button.dataset.tab === name;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
  }
  for (const [id, key] of [
    ["nameForm", "name"],
    ["photoForm", "photo"],
    ["addressForm", "address"],
  ]) {
    $(id).hidden = key !== name;
  }
}
document
  .querySelector('[role="tablist"]')
  .addEventListener("keydown", (event) => {
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.isComposing
    )
      return;
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    const destinations = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const next = tabs[destinations[event.key]];
    if (!next) return;
    event.preventDefault();
    tab(next.dataset.tab);
    next.focus();
  });
function changeQuality(q) {
  // A quality choice is an explicit new action; an older import must not overwrite it.
  start();
  if (q !== quality) show(current, q);
}
$("ql").onclick = () => changeQuality("L");
$("qh").onclick = () => changeQuality("H");
for (const button of tabs) button.onclick = () => tab(button.dataset.tab);
$("nameForm").querySelector("form").onsubmit = (event) => {
  event.preventDefault();
  const token = start(),
    name = $("nameInput").value.trim();
  if (!name) return finish(token, "Enter a name", true);
  const rec = seedRecord(name, "name:" + normalized(name));
  try {
    rec.addresses[quality] = encodeSeed(rec.seed, quality);
  } catch (error) {
    return finish(token, errorMessage(error), true);
  }
  show(rec);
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
  if (event.target.closest?.('[role="tablist"]')) return;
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
  const files = Array.from(event.clipboardData?.files || []);
  const file = files.find((item) => item.type.startsWith("image/")) || files[0];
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
$("addressForm").querySelector("form").onsubmit = (event) => {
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
    if (button.disabled || !rec || busy) return;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    try {
      await action(
        rec,
        q,
        () => token === operation && shown === display && !busy,
      );
    } catch (error) {
      if (
        error?.name !== "AbortError" &&
        token === operation &&
        shown === display &&
        !busy
      ) {
        status(errorMessage(error), true);
      }
    } finally {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  };
}
exportAction("copyAddress", async (rec, q, isCurrent) => {
  const address = await getAddress(rec, q);
  try {
    if (!isCurrent()) return;
    await navigator.clipboard.writeText(address);
    if (isCurrent()) confirmExport("Address copied");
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
  if (isCurrent()) confirmExport("PNG download started");
});
exportAction("downloadAddress", async (rec, q, isCurrent) => {
  const address = await getAddress(rec, q);
  saveFile(
    new Blob([address], { type: "text/plain;charset=utf-8" }),
    `babel-${q}-address.txt`,
  );
  if (isCurrent()) confirmExport("TXT download started");
});
show(firstRecord());
