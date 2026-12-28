(function () {
  "use strict";

  /**
   * js/admin/admin-core.js — fondasi bersama seluruh halaman dashboard admin.
   *
   * Keamanan berlapis:
   *   1. Guard di sisi klien (di bawah) hanya UX — pengalihan cepat bila
   *      tidak ada sesi / bukan admin.
   *   2. Keamanan SEBENARNYA ada di server: RLS memblokir seluruh query data
   *      untuk non-admin, dan setiap aksi (konfirmasi/tolak/kirim) diverifikasi
   *      ulang di Edge Function melalui requireAdmin().
   */

  var AdminCore = {
    rupiah: new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }),

    esc: function (s) {
      return String(s ?? "").replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    },

    fmtDateTime: function (iso) {
      if (!iso) return "-";
      var d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "-";
      return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) +
        " " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    },

    statusBadge: function (status) {
      var label = { pending: "Pending", confirmed: "Confirmed", rejected: "Rejected",
                    queued: "Queued", sent: "Terkirim", failed: "Gagal" }[status] || status;
      var cls = ["pending", "confirmed", "rejected", "queued", "sent", "failed"].includes(status)
        ? status : "queued";
      return '<span class="badge ' + cls + '">' + AdminCore.esc(label) + "</span>";
    },

    toast: function (message, type) {
      var stack = document.querySelector(".toast-stack");
      if (!stack) {
        stack = document.createElement("div");
        stack.className = "toast-stack";
        document.body.appendChild(stack);
      }
      var el = document.createElement("div");
      el.className = "toast " + (type || "");
      el.textContent = message;
      stack.appendChild(el);
      setTimeout(function () { el.remove(); }, 5200);
    },

    /** Pastikan halaman hanya dipakai admin — redirect ke login bila tidak. */
    guard: async function () {
      if (!window.SB) {
        window.location.replace("login.html");
        throw new Error("no-client");
      }
      var session = await window.SB.auth.getSession();
      if (!session || !session.data || !session.data.session) {
        window.location.replace("login.html");
        throw new Error("no-session");
      }
      var isAdmin = await AdminCore.checkAdmin();
      if (!isAdmin) {
        await window.SB.auth.signOut();
        window.location.replace("login.html?err=forbidden");
        throw new Error("not-admin");
      }
      return session.data.session.user;
    },

    /** Panggil RPC is_admin() — fungsi security definer di database. */
    checkAdmin: async function () {
      try {
        var res = await window.SB.rpc("is_admin");
        return res === true || res === "true";
      } catch (e) {
        return false;
      }
    },

    /** Panggil Edge Function admin (JWT disertakan otomatis oleh sbCall). */
    callAdmin: async function (name, body) {
      return window.sbCall(name, body);
    },

    /** URL bertanda tangan sementara untuk berkas storage privat. */
    signedUrl: async function (bucket, path, seconds) {
      var res = await window.SB.storage.from(bucket).createSignedUrl(path, seconds || 3600);
      if (res && res.data && res.data.signedUrl) return res.data.signedUrl;
      throw new Error((res && res.error && res.error.message) || "Gagal membuat tautan berkas.");
    },

    logout: async function () {
      if (window.SB) await window.SB.auth.signOut();
      window.location.href = "login.html";
    },

    /** Kerangka sidebar + toast yang dipakai semua halaman admin. */
    renderChrome: function (active, userEmail) {
      var shell = document.querySelector(".admin-shell");
      if (!shell) return;
      var nav = [
        ["dashboard.html", "Dashboard", '<path d="M11 53V29l23-19 23 19v24H11Z"/><path d="M25 53V36h14v17"/>'],
        ["registrations.html", "Pendaftar", '<circle cx="32" cy="23" r="8"/><path d="M15 53v-5c0-9 7-15 17-15s17 6 17 15v5H15Z"/>'],
        ["verify.html", "Verifikasi Bayar", '<rect x="8" y="16" width="48" height="32" rx="4"/><path d="M8 26h48M39 31v5l3 2"/><circle cx="39" cy="36" r="8"/>'],
        ["tickets.html", "E-Ticket", '<path d="M8 19h47v9a4 4 0 0 0 0 8v9H8v-9a4 4 0 0 0 0-8v-9Z"/><path d="M22 28h13"/>'],
        ["settings.html", "Pengaturan", '<circle cx="32" cy="32" r="9"/><path d="M28 9h8l2 6 5 2 6-3 6 6-3 6 2 5 6 2v8l-6 2-2 5 3 6-6 6-6-3-5 2-2 6h-8l-2-6-5-2-6 3-6-6 3-6-2-5-6-2v-8l6-2 2-5-3-6 6-6 6 3 5-2 2-6Z"/>'],
      ];
      var navHtml = nav.map(function (item) {
        return '<a href="' + item[0] + '"' + (item[0] === active ? ' class="active"' : "") + ">" +
          '<svg class="nav-icon" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + item[2] + '"/></svg>' +
          item[1] + "</a>";
      }).join("");
      var sidebar =
        '<aside class="admin-sidebar">' +
        '<div class="admin-brand"><img src="../assets/images/logo-putih.png" alt="DitiketinAja"><span>Panel Panitia</span></div>' +
        '<nav class="admin-nav" aria-label="Navigasi admin">' + navHtml + "</nav>" +
        '<div class="admin-sidebar-foot">' +
        '<div class="admin-user"><span class="dot" aria-hidden="true"></span><span class="admin-email">' + AdminCore.esc(userEmail || "admin") + "</span></div>" +
        '<button type="button" class="small-button secondary" id="btn-logout">Keluar</button>' +
        "</div></aside>";
      shell.insertAdjacentHTML("afterbegin", sidebar);
      document.getElementById("btn-logout").addEventListener("click", AdminCore.logout);
    },
  };

  window.AdminCore = AdminCore;
})();
