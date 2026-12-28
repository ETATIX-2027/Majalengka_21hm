(function () {
  "use strict";

  /**
   * js/supabase-client.js — inisialisasi klien Supabase untuk seluruh situs.
   * Dieksekusi setelah config/config.js dan js/vendor/supabase.js (UMD).
   *
   * window.SB          → klien supabase-js (null bila konfigurasi kosong)
   * window.sbEdgeUrl() → URL dasar Edge Functions
   */
  var cfg = (window.DITIKETIN_CONFIG && window.DITIKETIN_CONFIG.supabase) || {};
  var url = (cfg.url || "").replace(/\/$/, "");
  var anonKey = cfg.anonKey || "";

  window.SB = null;

  if (url && anonKey && window.supabase) {
    window.SB = window.supabase.createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        storageKey: "mhm27-auth",
      },
    });
  }

  window.sbEdgeUrl = function (name) {
    return url + "/functions/v1/" + name;
  };

  /**
   * Memanggil Edge Function dengan JSON + membawa JWT sesi bila ada
   * (diperlukan oleh seluruh fungsi admin).
   */
  window.sbCall = async function (name, body) {
    if (!url) throw new Error("Supabase belum dikonfigurasi (config/config.js).");
    var headers = {
      "apikey": anonKey,
      "Content-Type": "application/json",
    };
    if (window.SB) {
      var session = await window.SB.auth.getSession();
      if (session && session.data && session.data.session) {
        headers["Authorization"] = "Bearer " + session.data.session.access_token;
      } else {
        headers["Authorization"] = "Bearer " + anonKey;
      }
    }
    var res = await fetch(window.sbEdgeUrl(name), {
      method: "POST",
      headers: headers,
      body: JSON.stringify(body || {}),
    });
    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) {
      var msg = (data && data.error) || ("HTTP " + res.status);
      var err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  };
})();
