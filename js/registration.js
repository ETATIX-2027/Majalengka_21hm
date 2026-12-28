(function () {
  "use strict";

  var CATEGORIES = {
    "5K Student Category": 150000,
    "5K Fun Run": 200000,
    "10K Open": 250000,
    "10K Master": 250000,
    "Half Marathon Open": 350000,
    "Half Marathon Master": 350000
  };
  var DRAFT_KEY = "mhm27-draft";
  var MAX_UPLOAD = 5 * 1024 * 1024;
  var rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

  var params = new URLSearchParams(window.location.search);
  var category = params.get("category") || "";
  var price = CATEGORIES[category];

  if (price === undefined) {
    window.location.replace("index.html#pilih-tiket");
    return;
  }

  var form = document.getElementById("registration-form");
  var pages = Array.prototype.slice.call(form.querySelectorAll(".wizard-page"));
  var indicators = Array.prototype.slice.call(document.querySelectorAll("[data-step-indicator]"));
  var current = 1;

  document.getElementById("category-input").value = category;
  document.getElementById("category-label").textContent = category;
  document.getElementById("category-price").textContent = rupiah.format(price);
  document.getElementById("payment-total").textContent = rupiah.format(price);
  document.getElementById("qris-nominal").textContent = rupiah.format(price);

  var birthDate = form.elements.birth_date;
  birthDate.max = new Date().toISOString().split("T")[0];

  function validateStep(section) {
    var firstInvalid = null;
    var fields = section.querySelectorAll("input, select, textarea");
    for (var i = 0; i < fields.length; i++) {
      var el = fields[i];
      var ok = el.checkValidity();
      el.setAttribute("aria-invalid", ok ? "false" : "true");
      if (!ok && !firstInvalid) firstInvalid = el;
    }
    if (firstInvalid) {
      firstInvalid.classList.add("invalid-flash");
      setTimeout(function () { firstInvalid.classList.remove("invalid-flash"); }, 900);
      firstInvalid.focus();
      firstInvalid.reportValidity();
      return false;
    }
    return true;
  }

  function goTo(step) {
    current = step;
    pages.forEach(function (page) {
      page.hidden = Number(page.dataset.step) !== step;
    });
    indicators.forEach(function (li) {
      var n = Number(li.dataset.stepIndicator);
      li.classList.toggle("is-active", n === step);
      li.classList.toggle("is-done", n < step);
      if (n === step) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    if (step === 3) buildSummary();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function row(term, value) {
    return "<div><dt>" + term + "</dt><dd>" + value + "</dd></div>";
  }

  function buildSummary() {
    var e = form.elements;
    document.getElementById("summary-personal").innerHTML =
      row("Nama Lengkap", escapeHtml(e.full_name.value)) +
      row("Tempat, Tanggal Lahir", escapeHtml(e.birth_place.value) + ", " + formatDate(e.birth_date.value)) +
      row("Jenis Kelamin", e.gender.value) +
      row("Jenis Identitas", e.id_type.value) +
      row("Nomor Identitas", escapeHtml(e.id_number.value)) +
      row("No. WhatsApp", escapeHtml(e.whatsapp.value)) +
      row("E-mail", escapeHtml(e.email.value)) +
      row("Alamat Lengkap", escapeHtml(e.address.value));
    document.getElementById("summary-race").innerHTML =
      row("Kategori", escapeHtml(category)) +
      row("Nominal", rupiah.format(price)) +
      row("Nama BIB", escapeHtml(e.bib_name.value.toUpperCase())) +
      row("Ukuran Jersey", e.jersey_size.value) +
      row("Nama Kontak Darurat", escapeHtml(e.emergency_name.value)) +
      row("Nomor Kontak Darurat", escapeHtml(e.emergency_phone.value));
  }

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function formatDate(iso) {
    if (!iso) return "-";
    var d = new Date(iso + "T00:00:00");
    return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  }

  form.querySelectorAll("[data-goto]").forEach(function (btn) {
    btn.addEventListener("click", function () { goTo(Number(btn.dataset.goto)); });
  });
  form.querySelectorAll("[data-prev]").forEach(function (btn) {
    btn.addEventListener("click", function () { goTo(current - 1); });
  });
  form.addEventListener("click", function (event) {
    var nextButton = event.target.closest("[data-next]");
    if (!nextButton) return;
    var page = form.querySelector('.wizard-page[data-step="' + current + '"]');
    if (validateStep(page)) goTo(current + 1);
  });

  var bib = form.elements.bib_name;
  bib.addEventListener("input", function () { bib.value = bib.value.toUpperCase(); });
  [form.elements.whatsapp, form.elements.emergency_phone].forEach(function (tel) {
    tel.addEventListener("input", function () { tel.value = tel.value.replace(/[\s\-().]/g, ""); });
  });

  var fileInput = document.getElementById("payment-proof");
  var uploadBox = document.getElementById("upload-box");
  var uploadPreview = document.getElementById("upload-preview");
  var uploadThumb = document.getElementById("upload-thumb");
  var uploadIcon = document.getElementById("upload-icon");
  var uploadName = document.getElementById("upload-name");
  var uploadSize = document.getElementById("upload-size");
  var thumbUrl = null;

  function formatSize(bytes) {
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(2) + " MB";
    return (bytes / 1024).toFixed(0) + " KB";
  }

  function clearThumb() {
    if (thumbUrl) { URL.revokeObjectURL(thumbUrl); thumbUrl = null; }
  }

  function showFile(file) {
    clearThumb();
    uploadIcon.hidden = false;
    uploadThumb.hidden = true;
    uploadThumb.removeAttribute("src");
    if (file.type.indexOf("image/") === 0) {
      thumbUrl = URL.createObjectURL(file);
      uploadThumb.src = thumbUrl;
      uploadThumb.hidden = false;
      uploadIcon.hidden = true;
    }
    uploadName.textContent = file.name;
    uploadSize.textContent = formatSize(file.size);
    uploadPreview.hidden = false;
  }

  function handleFile(file) {
    if (!file) return;
    var okType = /^(image\/(png|jpeg|webp)|application\/pdf)$/.test(file.type);
    if (!okType) {
      fileInput.setCustomValidity("Berkas harus berupa gambar JPG/PNG/WebP atau PDF.");
      fileInput.reportValidity();
      fileInput.setCustomValidity("");
      return;
    }
    if (file.size > MAX_UPLOAD) {
      fileInput.setCustomValidity("Ukuran berkas maksimal 5 MB. Silakan kompres ulang bukti pembayaran Anda.");
      fileInput.reportValidity();
      fileInput.setCustomValidity("");
      return;
    }
    fileInput.setCustomValidity("");
    showFile(file);
  }

  fileInput.addEventListener("change", function () { handleFile(fileInput.files[0]); });
  ["dragenter", "dragover"].forEach(function (evt) {
    uploadBox.addEventListener(evt, function (event) { event.preventDefault(); uploadBox.classList.add("dragover"); });
  });
  ["dragleave", "drop"].forEach(function (evt) {
    uploadBox.addEventListener(evt, function (event) { event.preventDefault(); uploadBox.classList.remove("dragover"); });
  });
  uploadBox.addEventListener("drop", function (event) {
    if (event.dataTransfer.files.length) {
      fileInput.files = event.dataTransfer.files;
      handleFile(event.dataTransfer.files[0]);
    }
  });
  document.getElementById("upload-remove").addEventListener("click", function () {
    fileInput.value = "";
    clearThumb();
    uploadPreview.hidden = true;
  });

  var draftTimer = null;
  function saveDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(function () {
      var e = form.elements;
      var draft = {};
      ["full_name", "birth_place", "birth_date", "gender", "id_type", "id_number", "whatsapp", "email", "address", "bib_name", "jersey_size", "emergency_name", "emergency_phone"].forEach(function (name) {
        draft[name] = e[name].value;
      });
      draft.category = category;
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch (err) {}
    }, 300);
  }
  form.addEventListener("input", saveDraft);
  form.addEventListener("change", saveDraft);

  try {
    var saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
    if (saved && saved.category === category) {
      var e = form.elements;
      Object.keys(saved).forEach(function (name) {
        if (e[name] && typeof saved[name] === "string") e[name].value = saved[name];
      });
    }
  } catch (err) {}

  /* ===================== INTEGRASI SUPABASE ===================== */

  var overlay = document.getElementById("verify-overlay");
  var bar = document.getElementById("verify-bar");
  var phase = document.getElementById("verify-phase");
  var errorBox = document.getElementById("submit-error");
  var errorText = document.getElementById("submit-error-text");
  var confirmButton = document.getElementById("confirm-button");
  var beforeUnloadGuard = function (event) { event.preventDefault(); event.returnValue = ""; };

  function setProgress(percent, text) {
    bar.style.width = Math.min(100, Math.max(0, percent)) + "%";
    if (text) phase.textContent = text;
  }

  function showError(message) {
    errorText.textContent = message;
    errorBox.classList.add("show");
    errorBox.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function hideOverlay() {
    overlay.hidden = true;
    document.body.style.overflow = "";
    window.removeEventListener("beforeunload", beforeUnloadGuard);
    confirmButton.disabled = false;
  }

  function friendlyError(err) {
    var msg = (err && err.message) || String(err);
    if (err && err.status === 404) {
      return "Layanan pendaftaran belum tersedia di server (Edge Function belum diterapkan). Hubungi panitia.";
    }
    if (/Failed to fetch|NetworkError|load failed/i.test(msg)) {
      return "Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.";
    }
    return msg;
  }

  function sbConfig() {
    var cfg = (window.DITIKETIN_CONFIG && window.DITIKETIN_CONFIG.supabase) || {};
    return { url: (cfg.url || "").replace(/\/$/, ""), key: cfg.anonKey || "" };
  }

  /** Unggah bukti pembayaran langsung ke Supabase Storage dengan progress nyata. */
  function uploadProof(file, registrationId, onProgress) {
    return new Promise(function (resolve, reject) {
      var cfg = sbConfig();
      if (!cfg.url || !cfg.key) {
        reject(new Error("Konfigurasi Supabase belum diisi (config/config.js)."));
        return;
      }
      var safeName = String(file.name || "bukti")
        .replace(/[^A-Za-z0-9._-]/g, "_")
        .slice(-80) || "bukti";
      var path = encodeURIComponent(registrationId + "/" + Date.now() + "-" + safeName);
      var xhr = new XMLHttpRequest();
      xhr.open("POST", cfg.url + "/storage/v1/object/payment-proofs/" + path);
      xhr.setRequestHeader("apikey", cfg.key);
      xhr.setRequestHeader("Authorization", "Bearer " + cfg.key);
      xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
      xhr.upload.addEventListener("progress", function (e) {
        if (e.lengthComputable) onProgress(e.loaded / e.total);
      });
      xhr.addEventListener("load", function () {
        if (xhr.status >= 200 && xhr.status < 300) resolve({ ok: true });
        else {
          var detail = "";
          try { detail = (JSON.parse(xhr.responseText).message || ""); } catch (e) {}
          reject(new Error("Unggah bukti pembayaran gagal" + (detail ? ": " + detail : " (HTTP " + xhr.status + ")")));
        }
      });
      xhr.addEventListener("error", function () {
        reject(new Error("Koneksi terputus saat mengunggah berkas. Coba lagi."));
      });
      xhr.send(file);
    });
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!window.sbCall) {
      showError("Konfigurasi Supabase tidak termuat. Muat ulang halaman lalu coba lagi.");
      return;
    }

    var file = fileInput.files[0];
    if (!file) {
      fileInput.setCustomValidity("Bukti pembayaran wajib diunggah.");
      fileInput.reportValidity();
      fileInput.setCustomValidity("");
      return;
    }
    if (!validateStep(form.querySelector('.wizard-page[data-step="3"]'))) return;

    var e = form.elements;
    var payload = {
      category: category,
      full_name: e.full_name.value,
      birth_place: e.birth_place.value,
      birth_date: e.birth_date.value,
      gender: e.gender.value,
      id_type: e.id_type.value,
      id_number: e.id_number.value,
      whatsapp: e.whatsapp.value,
      email: e.email.value,
      address: e.address.value,
      bib_name: e.bib_name.value,
      jersey_size: e.jersey_size.value,
      emergency_name: e.emergency_name.value,
      emergency_phone: e.emergency_phone.value,
    };

    errorBox.classList.remove("show");
    confirmButton.disabled = true;
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    window.addEventListener("beforeunload", beforeUnloadGuard);
    setProgress(6, "Mengirim data pendaftaran Anda…");

    try {
      if (!window.sbCall) throw new Error("Konfigurasi Supabase tidak termuat.");

      var created = await window.sbCall("create-registration", payload);
      setProgress(18, "Mengunggah bukti pembayaran…");

      await uploadProof(file, created.registration_id, function (frac) {
        setProgress(18 + frac * 68, "Mengunggah bukti pembayaran… " + Math.round(frac * 100) + "%");
      });

      setProgress(92, "Memfinalisasi pendaftaran Anda…");
      await window.sbCall("attach-proof", {
        registration_id: created.registration_id,
        upload_token: created.upload_token,
      });

      setProgress(100, "Pendaftaran berhasil dikirim!");
      try { localStorage.removeItem(DRAFT_KEY); } catch (err) {}

      setTimeout(function () {
        window.removeEventListener("beforeunload", beforeUnloadGuard);
        window.location.href = "success.html?reg=" + encodeURIComponent(created.registration_id) +
          "&key=" + encodeURIComponent(created.access_token);
      }, 700);
    } catch (err) {
      hideOverlay();
      showError("Pendaftaran belum terkirim — " + friendlyError(err) +
        " Periksa kembali data Anda, lalu tekan Konfirmasi Pembayaran kembali.");
    }
  });
})();
