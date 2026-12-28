(function () {
  "use strict";

  var rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
  var loadingBox = document.getElementById("loading-box");
  var orderBox = document.getElementById("order-box");
  var rows = document.getElementById("order-rows");
  var emailEl = document.getElementById("participant-email");
  var badge = document.getElementById("status-badge");
  var heading = document.getElementById("main-heading");
  var subtitle = document.getElementById("main-subtitle");
  var pendingWarning = document.getElementById("pending-warning");
  var emailBox = document.getElementById("email-box");
  var rejectionBox = document.getElementById("rejection-box");

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function formatDate(iso) {
    var d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) +
      " · " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) + " WIB";
  }

  function birthText(iso) {
    if (!iso) return "-";
    var d = new Date(iso + "T00:00:00");
    return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  }

  function showErrorState(message) {
    loadingBox.hidden = true;
    orderBox.hidden = true;
    heading.textContent = "DATA TIDAK DITEMUKAN";
    subtitle.textContent = message;
    badge.textContent = "TAUTAN TIDAK VALID";
    badge.classList.add("rejected");
    pendingWarning.style.display = "none";
    emailBox.style.display = "none";
  }

  function render(reg) {
    loadingBox.hidden = true;

    if (reg.status === "confirmed") {
      heading.textContent = "PENDAFTARAN TERVERIFIKASI!";
      subtitle.textContent = "Pembayaran Anda telah diverifikasi panitia dan E-Ticket Anda telah diterbitkan. Selamat berlomba di MAJALENGKA HALF MARATHON 21.1!";
      badge.textContent = "CONFIRMED — Pembayaran Terverifikasi";
      badge.classList.add("confirmed");
      pendingWarning.style.display = "none";
    } else if (reg.status === "rejected") {
      heading.textContent = "PENDAFTARAN DITOLAK";
      subtitle.textContent = "Mohon maaf, bukti pembayaran Anda tidak dapat diverifikasi panitia. Silakan hubungi CS untuk informasi lebih lanjut.";
      badge.textContent = "REJECTED — Pembayaran Ditolak";
      badge.classList.add("rejected");
      pendingWarning.style.display = "none";
      emailBox.style.display = "none";
      if (reg.rejection_reason) {
        document.getElementById("rejection-reason").textContent = reg.rejection_reason;
        rejectionBox.classList.add("show");
      }
    }

    var data = [
      ["No. Registrasi", '<span class="mono">' + escapeHtml(reg.registration_number) + "</span>"],
      ["Nama Peserta", escapeHtml(reg.full_name)],
      ["Kategori", escapeHtml(reg.category_name)],
      ["Nama BIB", escapeHtml(reg.bib_name)],
      ["Ukuran Jersey", escapeHtml(reg.jersey_size)],
      ["Tempat, Tanggal Lahir", escapeHtml(reg.birth_place) + ", " + birthText(reg.birth_date)],
      ["Jenis Kelamin", escapeHtml(reg.gender)],
      ["Identitas", escapeHtml(reg.id_type) + " — " + escapeHtml(reg.id_number)],
      ["No. WhatsApp", escapeHtml(reg.whatsapp)],
      ["Kontak Darurat", escapeHtml(reg.emergency_name) + " (" + escapeHtml(reg.emergency_phone) + ")"],
    ];
    if (reg.ticket_number) {
      data.push(["No. E-Ticket", '<span class="mono">' + escapeHtml(reg.ticket_number) + "</span>"]);
    }
    data.push(["Tanggal Pendaftaran", formatDate(reg.created_at)]);

    rows.innerHTML = data.map(function (item) {
      return '<div class="order-row"><dt>' + item[0] + "</dt><dd>" + item[1] + "</dd></div>";
    }).join("") +
      '<div class="order-row total"><dt>Nominal Pembayaran</dt><dd>' + rupiah.format(reg.price_idr || 0) + "</dd></div>";

    orderBox.hidden = false;
    if (reg.email) emailEl.textContent = reg.email;
  }

  var params = new URLSearchParams(window.location.search);
  var regId = params.get("reg") || "";
  var key = params.get("key") || "";

  if (!/^[0-9a-f-]{36}$/i.test(regId) || key.length < 32) {
    showErrorState(
      "Tautan konfirmasi pendaftaran tidak valid atau sudah kedaluwarsa. " +
      "Silakan buka kembali halaman pendaftaran atau hubungi panitia."
    );
    return;
  }

  if (!window.sbCall) {
    showErrorState("Konfigurasi Supabase tidak termuat. Muat ulang halaman.");
    return;
  }

  window.sbCall("get-registration", { registration_id: regId, access_token: key })
    .then(function (res) { render(res.registration); })
    .catch(function (err) {
      var msg = (err && err.message) || "Data tidak ditemukan.";
      showErrorState(
        "Data pendaftaran tidak dapat dimuat dari server (" + msg + "). " +
        "Simpan tautan ini dan coba beberapa saat lagi, atau hubungi panitia dengan menunjukkan bukti pembayaran Anda."
      );
    });
})();
