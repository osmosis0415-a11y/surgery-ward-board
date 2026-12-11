"use strict";
const ordersForm = document.getElementById("orders-form");
const ordersFileMeta = document.getElementById("orders-file-meta");
if (ordersForm && ordersFileMeta) {
  ordersForm.elements.photo.addEventListener("change", () => {
    const count = ordersForm.elements.photo.files.length;
    ordersFileMeta.textContent = count ? count + " photo(s) selected" : "JPG / PNG / WebP";
  });
}
const ordersHistory = document.getElementById("orders-history");
const ordersDate = document.getElementById("orders-date");
const ordersList = document.getElementById("orders-list");
const ordersStatus = document.getElementById("orders-status");
const previews = [];
const isDemo = document.body.dataset.mode === "demo";
const dbName = isDemo ? "surgery-orders-demo" : "surgery-orders-personal";
const openOrders = new Promise((resolve,reject) => {
  const request = indexedDB.open(dbName,1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore("photos",{keyPath:"id",autoIncrement:true}).createIndex("date","date");
  };
  request.onsuccess = () => {
    // Let "Clear this device" delete the database while this page is open.
    request.result.onversionchange = () => request.result.close();
    resolve(request.result);
  };
  request.onerror = () => reject(request.error);
});
function selectedDay() {
  return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
}
async function photoTransaction(mode, work) {
  const database = await openOrders;
  return new Promise((resolve,reject) => {
    const tx = database.transaction("photos",mode);
    const request = work(tx.objectStore("photos"));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
// Order-sheet photos show patient details, so they are kept for 3 days only.
const keepDays = 3;
function cutoffDay() {
  const today = new Date(selectedDay() + "T00:00:00Z");
  today.setUTCDate(today.getUTCDate() - keepDays);
  return today.toISOString().slice(0,10);
}
async function deleteOldPhotos() {
  const cutoff = cutoffDay();
  return photoTransaction("readwrite",store => {
    const request = store.index("date").openCursor(IDBKeyRange.upperBound(cutoff,true));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
    return null;
  });
}
let renderCount = 0;
async function showOrderPhotos() {
  const revision = ++renderCount;
  const date = ordersHistory.open ? ordersDate.value : selectedDay();
  const entries = date ? await photoTransaction("readonly",store => store.index("date").getAll(date)) : [];
  if (revision !== renderCount) return;
  while (previews.length) URL.revokeObjectURL(previews.pop());
  ordersList.replaceChildren();
  ordersStatus.textContent = entries.length ? entries.length + " photo(s) saved for " + date : "No saved photos for this date.";
  for (const record of entries) {
    const card = document.createElement("article");
    const url = URL.createObjectURL(record.photo);
    previews.push(url);
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    const img = document.createElement("img");
    img.src = url;
    img.alt = "Order-sheet photo. Open to enlarge.";
    img.loading = "lazy";
    img.style.cssText = "display:block;max-width:100%;width:220px;max-height:200px;object-fit:contain";
    link.append(img);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary";
    remove.textContent = "Remove photo";
    remove.onclick = async () => {
      if (!confirm("Remove this photo from the board?")) return;
      try {
        await photoTransaction("readwrite",store => store.delete(record.id));
        await showOrderPhotos();
      } catch { ordersStatus.textContent = "Could not remove the photo."; }
    };
    card.append(link,remove);
    ordersList.append(card);
  }
}
ordersDate.value = selectedDay();
ordersDate.onchange = () => showOrderPhotos().catch(() => {
  ordersStatus.textContent = "Could not load saved photos.";
});
ordersHistory.ontoggle = () => showOrderPhotos().catch(() => {
  ordersStatus.textContent = "Could not load saved photos.";
});
ordersForm.onsubmit = async event => {
  event.preventDefault();
  const date = selectedDay();
  const files = [...ordersForm.elements.photo.files];
  if (!date || !files.length) return;
  if (files.some(file => !["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024)) {
    ordersStatus.textContent = "Choose JPG, PNG, or WebP images up to 12 MB each.";
    return;
  }
  const submit = ordersForm.querySelector("button");
  submit.disabled = true;
  try {
    await photoTransaction("readwrite",store => {
      for (const photo of files) store.add({date,photo});
    });
    ordersForm.reset();
    if (ordersFileMeta) ordersFileMeta.textContent = "JPG / PNG / WebP";
    ordersDate.value = date;
    ordersHistory.open = false;
    await showOrderPhotos();
  } catch { ordersStatus.textContent = "Could not save the photos on this device."; }
  finally { submit.disabled = false; }
};
ordersDate.min = cutoffDay();
deleteOldPhotos().catch(console.warn).then(showOrderPhotos).catch(() => {
  ordersStatus.textContent = "Photo storage is unavailable in this browser.";
});
