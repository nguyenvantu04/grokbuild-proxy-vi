/* grokbuild Admin SPA — localStorage admin key, textContent-only DOM */
(function () {
  "use strict";

  var API_BASE = "";
  // localStorage: giữ đăng nhập qua reload + đóng trình duyệt; chỉ xóa khi Đăng xuất.
  var ADMIN_KEY_STORAGE = "grokbuild_admin_key";

  var state = {
    key: "",
    route: "login",
    system: null,
    settings: null,
    busy: false,
  };

  function loadStoredKey() {
    try {
      var fromLocal = (localStorage.getItem(ADMIN_KEY_STORAGE) || "").trim();
      if (fromLocal) return fromLocal;
      // migrate từ bản sessionStorage cũ (nếu có)
      var fromSession = (sessionStorage.getItem(ADMIN_KEY_STORAGE) || "").trim();
      if (fromSession) {
        localStorage.setItem(ADMIN_KEY_STORAGE, fromSession);
        sessionStorage.removeItem(ADMIN_KEY_STORAGE);
        return fromSession;
      }
      return "";
    } catch (_) {
      return "";
    }
  }

  function saveStoredKey(key) {
    try {
      if (key) {
        localStorage.setItem(ADMIN_KEY_STORAGE, key);
        try {
          sessionStorage.removeItem(ADMIN_KEY_STORAGE);
        } catch (_) {}
      } else {
        localStorage.removeItem(ADMIN_KEY_STORAGE);
        try {
          sessionStorage.removeItem(ADMIN_KEY_STORAGE);
        } catch (_) {}
      }
    } catch (_) {
      /* private mode / blocked storage */
    }
  }

  function clearStoredKey() {
    saveStoredKey("");
  }

  // ---------- DOM helpers (no innerHTML for untrusted data) ----------

  function $(id) {
    return document.getElementById(id);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null && text !== "") node.textContent = String(text);
    return node;
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function show(node, on) {
    if (!node) return;
    node.classList.toggle("hidden", !on);
  }

  function setText(node, text) {
    if (node) node.textContent = text == null ? "" : String(text);
  }

  // ---------- Toast ----------

  function toast(message, kind) {
    var host = $("toast-host");
    if (!host) return;
    var t = el("div", "toast " + (kind || ""));
    t.textContent = message;
    host.appendChild(t);
    setTimeout(function () {
      if (t.parentNode) t.parentNode.removeChild(t);
    }, 3200);
  }

  // ---------- Modal ----------

  function openModal(title, bodyNode, footNodes) {
    var modal = $("modal");
    setText($("modal-title"), title || "Hộp thoại");
    var body = $("modal-body");
    clear(body);
    if (bodyNode) body.appendChild(bodyNode);
    var foot = $("modal-foot");
    clear(foot);
    (footNodes || []).forEach(function (n) {
      foot.appendChild(n);
    });
    show(modal, true);
  }

  function closeModal() {
    show($("modal"), false);
    clear($("modal-body"));
    clear($("modal-foot"));
  }

  // ---------- API ----------

  function apiErrorMessage(data, status) {
    if (data && data.error) {
      if (typeof data.error === "string") return data.error;
      if (data.error.message) return data.error.message;
    }
    if (data && data.message) return data.message;
    return "Yêu cầu thất bại HTTP " + status;
  }

  function api(method, path, body) {
    var headers = {
      Accept: "application/json",
    };
    if (state.key) {
      headers.Authorization = "Bearer " + state.key;
    }
    var opts = { method: method, headers: headers };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      opts.body = typeof body === "string" ? body : JSON.stringify(body);
    }
    return fetch(API_BASE + path, opts).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        if (text) {
          try {
            data = JSON.parse(text);
          } catch (_) {
            data = { raw: text };
          }
        }
        if (res.status === 401) {
          logout(true);
          var err401 = new Error(apiErrorMessage(data, res.status) || "Chưa xác thực");
          err401.status = 401;
          throw err401;
        }
        if (!res.ok) {
          var err = new Error(apiErrorMessage(data, res.status));
          err.status = res.status;
          err.data = data;
          throw err;
        }
        return data;
      });
    });
  }

  function apiForm(method, path, form) {
    var headers = { Accept: "application/json" };
    if (state.key) headers.Authorization = "Bearer " + state.key;
    return fetch(API_BASE + path, { method: method, headers: headers, body: form }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        if (text) {
          try {
            data = JSON.parse(text);
          } catch (_) {
            data = { raw: text };
          }
        }
        if (res.status === 401) {
          logout(true);
          throw new Error(apiErrorMessage(data, res.status) || "Chưa xác thực");
        }
        if (!res.ok) {
          var err = new Error(apiErrorMessage(data, res.status));
          err.status = res.status;
          err.data = data;
          throw err;
        }
        return data;
      });
    });
  }

  // ---------- Routing ----------

  function parseRoute() {
    var hash = (location.hash || "").replace(/^#\/?/, "");
    var name = (hash.split("?")[0] || "").split("/")[0] || "";
    if (!name) name = state.key ? "credentials" : "login";
    return name;
  }

  function navigate(route) {
    if (!route) route = "credentials";
    location.hash = "#/" + route;
  }

  function requireAuth(route) {
    if (route === "login") return "login";
    if (!state.key) return "login";
    return route;
  }

  function setActiveNav(route) {
    var links = document.querySelectorAll("#main-nav a");
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      a.classList.toggle("active", a.getAttribute("data-route") === route);
    }
  }

  function render() {
    var route = requireAuth(parseRoute());
    state.route = route;

    show($("view-login"), route === "login");
    show($("view-shell"), route !== "login");

    if (route === "login") {
      if (state.key) {
        navigate("credentials");
      }
      return;
    }

    setActiveNav(route);
    show($("page-credentials"), route === "credentials");
    show($("page-clients"), route === "clients");
    show($("page-settings"), route === "settings");
    show($("page-system"), route === "system");
    show($("page-integration"), route === "integration");

    if (route === "credentials") loadCredentials();
    else if (route === "clients") loadClients();
    else if (route === "settings") loadSettings();
    else if (route === "system") loadSystem();
    else if (route === "integration") renderIntegration();
  }

  // ---------- Auth ----------

  function logout(silent) {
    state.key = "";
    state.system = null;
    clearStoredKey();
    if (!silent) toast("Đã đăng xuất", "ok");
    navigate("login");
    render();
  }

  function login(key) {
    key = (key || "").trim();
    if (!key) {
      setText($("login-error"), "Vui lòng nhập admin key");
      show($("login-error"), true);
      return Promise.resolve();
    }
    var btn = $("login-submit");
    if (btn) btn.disabled = true;
    show($("login-error"), false);
    var prev = state.key;
    state.key = key;
    return api("GET", "/admin/system")
      .then(function (sys) {
        state.system = sys;
        saveStoredKey(key);
        setText($("shell-version"), (sys && sys.version) || "Quản trị");
        toast("Đăng nhập thành công", "ok");
        navigate("credentials");
        render();
      })
      .catch(function (err) {
        state.key = prev;
        if (!prev) clearStoredKey();
        setText($("login-error"), err.message || "Đăng nhập thất bại");
        show($("login-error"), true);
      })
      .finally(function () {
        if (btn) btn.disabled = false;
      });
  }

  // ---------- Format helpers ----------

  function fmtTime(v) {
    if (!v) return "—";
    try {
      var d = new Date(v);
      if (isNaN(d.getTime())) return String(v);
      return d.toLocaleString("vi-VN");
    } catch (_) {
      return String(v);
    }
  }

  function shortId(id) {
    if (!id) return "—";
    if (id.length <= 12) return id;
    return id.slice(0, 6) + "…" + id.slice(-4);
  }

  function inspectionStatusText(status) {
    var labels = {
      healthy: "Khỏe mạnh",
      unauthorized: "Xác thực hết hạn",
      unauthorized_unconfirmed: "Lỗi xác thực (chờ xác nhận)",
      rate_limited: "Bị giới hạn tốc độ",
      mass_failure_guard: "Bảo vệ lỗi hàng loạt",
      state_changed: "Credential đã đổi, kết quả chưa áp dụng",
      settings_changed: "Cài đặt kiểm tra đã đổi, kết quả chưa áp dụng",
    };
    return labels[status] || status || "Chưa ghi nhận";
  }

  // ---------- Credentials ----------

  function loadCredentials() {
    var list = $("cred-list");
    var empty = $("cred-empty");
    if (!list) return;
    clear(list);
    show(empty, false);
    api("GET", "/admin/credentials")
      .then(function (data) {
        var creds = (data && data.credentials) || [];
        if (!creds.length) {
          show(empty, true);
          return;
        }
        creds.forEach(function (c) {
          list.appendChild(renderCredentialCard(c));
        });
      })
      .catch(function (err) {
        toast("Tải tài khoản thất bại: " + err.message, "err");
      });
  }

  function renderCredentialCard(c) {
    var card = el("article", "card cred-card");
    card.dataset.id = c.id || "";

    var top = el("div", "cred-top");
    var left = el("div");
    var title = el("h3", "cred-title", c.name || c.email || c.id || "(chưa đặt tên)");
    left.appendChild(title);
    if (c.email && c.email !== c.name) {
      left.appendChild(el("div", "muted", c.email));
    }
    top.appendChild(left);

    var quarantined = c.lifecycle_state === "quarantined";
    var badge = el(
      "span",
      "badge " + (c.enabled ? "badge-ok" : quarantined ? "badge-danger" : "badge-off"),
      c.enabled ? "Đang bật" : quarantined ? "Đã cách ly" : "Đã tắt"
    );
    top.appendChild(badge);
    card.appendChild(top);

    var meta = el("div", "cred-meta");
    meta.appendChild(lineMeta("ID", shortId(c.id)));
    meta.appendChild(lineMeta("Ưu tiên", String(c.priority != null ? c.priority : 0)));
    meta.appendChild(lineMeta("Hết hạn", fmtTime(c.expires_at)));
    meta.appendChild(
      lineMeta(
        "Proxy outbound",
        c.proxy_mode === "url" ? c.proxy_url || "Đã cấu hình" : c.proxy_mode === "direct" ? "Kết nối trực tiếp" : "Theo global"
      )
    );
    if (c.disable_reason) meta.appendChild(lineMeta("Lý do tắt", c.disable_reason));
    if (c.quarantined_at) meta.appendChild(lineMeta("Cách ly lúc", fmtTime(c.quarantined_at)));
    meta.appendChild(
      lineMeta(
        "Token",
        (c.has_access_token ? "access" : "—") +
          " / " +
          (c.has_refresh_token ? "refresh" : "—")
      )
    );
    if (c.failure_count) {
      meta.appendChild(lineMeta("Số lần lỗi", String(c.failure_count)));
    }
    if (c.last_error) {
      var errLine = el("div");
      errLine.appendChild(el("span", "badge badge-danger", "Lỗi"));
      errLine.appendChild(document.createTextNode(" "));
      errLine.appendChild(el("span", "", c.last_error));
      meta.appendChild(errLine);
    }
    if (c.cooldown_until) {
      meta.appendChild(lineMeta("Cooldown đến", fmtTime(c.cooldown_until)));
    }
    if (c.last_inspection_at || c.last_inspection_status || c.last_inspection_error) {
      meta.appendChild(lineMeta("Kiểm tra gần nhất", fmtTime(c.last_inspection_at)));
      meta.appendChild(lineMeta("Kết quả kiểm tra", inspectionStatusText(c.last_inspection_status)));
      if (c.last_inspection_error) {
        meta.appendChild(lineMeta("Chi tiết kiểm tra", c.last_inspection_error));
      }
    }
    if (c.access_token) {
      meta.appendChild(lineMeta("Access token (đã che)", c.access_token));
    }
    var usageBox = el("div", "usage-box");
    usageBox.appendChild(el("div", "muted", "Đang tải hạn mức…"));
    meta.appendChild(usageBox);
    card.appendChild(meta);
    fillCredentialUsage(usageBox, c.id);

    var prioRow = el("div", "priority-row");
    prioRow.appendChild(el("span", "label", "Ưu tiên"));
    var prioInput = el("input");
    prioInput.type = "number";
    prioInput.value = String(c.priority != null ? c.priority : 0);
    prioInput.setAttribute("aria-label", "Ưu tiên");
    var prioBtn = el("button", "btn btn-sm", "Lưu");
    prioBtn.type = "button";
    prioBtn.addEventListener("click", function () {
      var n = parseInt(prioInput.value, 10);
      if (isNaN(n)) {
        toast("Ưu tiên phải là số", "err");
        return;
      }
      prioBtn.disabled = true;
      api("PUT", "/admin/credentials/" + encodeURIComponent(c.id) + "/priority", {
        priority: n,
      })
        .then(function () {
          toast("Đã cập nhật ưu tiên", "ok");
          loadCredentials();
        })
        .catch(function (err) {
          toast("Cập nhật thất bại: " + err.message, "err");
        })
        .finally(function () {
          prioBtn.disabled = false;
        });
    });
    prioRow.appendChild(prioInput);
    prioRow.appendChild(prioBtn);
    card.appendChild(prioRow);

    var actions = el("div", "cred-actions");

    var toggle = el("button", "btn btn-sm", c.enabled ? "Tắt" : "Bật");
    toggle.type = "button";
    toggle.addEventListener("click", function () {
      toggle.disabled = true;
      api("POST", "/admin/credentials/" + encodeURIComponent(c.id) + "/disable", {
        enabled: !c.enabled,
      })
        .then(function () {
          toast(c.enabled ? "Đã tắt" : "Đã bật", "ok");
          loadCredentials();
        })
        .catch(function (err) {
          toast("Chuyển trạng thái thất bại: " + err.message, "err");
        })
        .finally(function () {
          toggle.disabled = false;
        });
    });
    actions.appendChild(toggle);

    var refresh = el("button", "btn btn-sm", "Làm mới token");
    refresh.type = "button";
    refresh.addEventListener("click", function () {
      refresh.disabled = true;
      api("POST", "/admin/credentials/" + encodeURIComponent(c.id) + "/refresh")
        .then(function () {
          toast("Đã làm mới token", "ok");
          loadCredentials();
        })
        .catch(function (err) {
          toast("Làm mới token thất bại: " + err.message, "err");
        })
        .finally(function () {
          refresh.disabled = false;
        });
    });
    actions.appendChild(refresh);

    var proxyBtn = el("button", "btn btn-sm", "Proxy");
    proxyBtn.type = "button";
    proxyBtn.addEventListener("click", function () {
      showCredentialProxy(c);
    });
    actions.appendChild(proxyBtn);

    var billing = el("button", "btn btn-sm", "Hóa đơn");
    billing.type = "button";
    billing.addEventListener("click", function () {
      showBilling(c);
    });
    actions.appendChild(billing);

    var del = el("button", "btn btn-sm btn-danger", "Xóa");
    del.type = "button";
    del.addEventListener("click", function () {
      if (!confirm("Xác nhận xóa tài khoản " + (c.name || c.id) + " ?")) return;
      del.disabled = true;
      api("DELETE", "/admin/credentials/" + encodeURIComponent(c.id))
        .then(function () {
          toast("Đã xóa", "ok");
          loadCredentials();
        })
        .catch(function (err) {
          toast("Xóa thất bại: " + err.message, "err");
        })
        .finally(function () {
          del.disabled = false;
        });
    });
    actions.appendChild(del);

    card.appendChild(actions);
    return card;
  }

  function showCredentialProxy(c) {
    var body = el("div", "stack");
    var modeField = el("label", "field");
    modeField.appendChild(el("span", "label", "Chế độ proxy"));
    var mode = el("select");
    [
      ["inherit", "Theo global"],
      ["direct", "Bắt buộc kết nối trực tiếp"],
      ["url", "URL proxy tùy chỉnh"],
    ].forEach(function (value) {
      var option = el("option", "", value[1]);
      option.value = value[0];
      option.selected = (c.proxy_mode || "inherit") === value[0];
      mode.appendChild(option);
    });
    modeField.appendChild(mode);
    body.appendChild(modeField);
    var urlField = el("label", "field");
    urlField.appendChild(el("span", "label", "Proxy URL"));
    var proxyURL = el("input");
    proxyURL.type = "password";
    proxyURL.placeholder = "http://user:pass@host:port hoặc socks5h://host:port";
    urlField.appendChild(proxyURL);
    body.appendChild(urlField);
    body.appendChild(el("p", "muted", "Mật khẩu proxy hiện tại không hiển thị lại; khi chọn URL tùy chỉnh cần nhập đủ lần nữa."));
    function sync() {
      proxyURL.disabled = mode.value !== "url";
    }
    mode.addEventListener("change", sync);
    sync();

    var cancel = el("button", "btn", "Hủy");
    cancel.type = "button";
    cancel.addEventListener("click", closeModal);
    var save = el("button", "btn btn-primary", "Lưu");
    save.type = "button";
    save.addEventListener("click", function () {
      if (mode.value === "url" && !(proxyURL.value || "").trim()) {
        toast("Nhập đầy đủ proxy URL", "err");
        return;
      }
      save.disabled = true;
      api("PUT", "/admin/credentials/" + encodeURIComponent(c.id) + "/proxy", {
        mode: mode.value,
        url: (proxyURL.value || "").trim(),
      })
        .then(function () {
          proxyURL.value = "";
          toast("Đã cập nhật proxy tài khoản", "ok");
          closeModal();
          loadCredentials();
        })
        .catch(function (err) {
          toast("Cài proxy thất bại: " + err.message, "err");
        })
        .finally(function () {
          save.disabled = false;
        });
    });
    openModal("Proxy tài khoản · " + (c.name || c.email || shortId(c.id)), body, [cancel, save]);
  }

  function lineMeta(label, value) {
    var row = el("div");
    row.appendChild(el("strong", "", label + ": "));
    row.appendChild(el("code", "", value));
    return row;
  }

  function showBilling(c) {
    var body = el("div", "stack");
    body.appendChild(el("p", "muted", "Đang tải hóa đơn…"));
    var closeBtn = el("button", "btn", "Đóng");
    closeBtn.type = "button";
    closeBtn.addEventListener("click", closeModal);
    var reloadBtn = el("button", "btn btn-primary", "Làm mới");
    reloadBtn.type = "button";
    openModal("Hóa đơn · " + (c.name || c.email || shortId(c.id)), body, [
      reloadBtn,
      closeBtn,
    ]);

    function load() {
      clear(body);
      body.appendChild(el("p", "muted", "Đang tải hóa đơn…"));
      reloadBtn.disabled = true;
      api("GET", "/admin/credentials/" + encodeURIComponent(c.id) + "/billing")
        .then(function (snap) {
          clear(body);
          body.appendChild(renderBillingDashboard(snap));
          var details = el("details", "raw-details");
          var summary = el("summary", "", "Debug: JSON gốc (mặc định thu gọn)");
          details.appendChild(summary);
          var pre = el("pre", "code");
          pre.textContent = JSON.stringify(snap, null, 2);
          details.appendChild(pre);
          body.appendChild(details);
        })
        .catch(function (err) {
          clear(body);
          body.appendChild(el("p", "error", err.message || "Tải hóa đơn thất bại"));
        })
        .finally(function () {
          reloadBtn.disabled = false;
        });
    }
    reloadBtn.addEventListener("click", load);
    load();
  }

  function fillCredentialUsage(box, credId) {
    if (!box || !credId) return;
    api("GET", "/admin/credentials/" + encodeURIComponent(credId) + "/billing")
      .then(function (snap) {
        clear(box);
        var build = (snap && snap.grok_build) || {};
        if (!build.reported || build.shared_weekly_usage_percent == null) {
          box.appendChild(usageBar("Grok Build", 0, "Chưa báo cáo", "neutral"));
          return;
        }
        var pct = num(build.shared_weekly_usage_percent);
        var label = "Đã dùng hạn tuần dùng chung " + pct.toFixed(1) + "%";
        if (build.grok_build_contribution_percent != null) {
          label += " · đóng góp Build " + num(build.grok_build_contribution_percent).toFixed(1) + "%";
        }
        box.appendChild(usageBar("Grok Build", pct, label, toneFromPct(pct)));
      })
      .catch(function (err) {
        clear(box);
        box.appendChild(el("div", "error", "Hạn mức: " + (err.message || "thất bại")));
      });
  }

  function parseUsage(snap) {
    var m = (snap && snap.monthly) || {};
    var w = (snap && snap.weekly) || {};
    var limit = optionalNum(m.monthlyLimit);
    var used = optionalNum(m.used);
    var rem = limit != null && used != null ? Math.max(0, limit - used) : null;
    var monthPct = limit != null && limit > 0 && used != null ? (used / limit) * 100 : null;
    var weekPct = optionalNum(w.creditUsagePercent);
    return {
      limit: limit,
      used: used,
      rem: rem,
      monthPct: monthPct,
      weekPct: weekPct,
      monthLabel:
        limit != null && limit > 0 && used != null
          ? fmtNum(used) + " / " + fmtNum(limit) + " (còn " + fmtNum(rem) + ")"
          : used != null
            ? "Đã dùng " + fmtNum(used) + " (không có trường hạn mức)"
            : "Chưa báo cáo",
      weekLabel: weekPct != null ? weekPct.toFixed(1) + "%" : "Chưa báo cáo",
      monthTone: monthPct != null ? toneFromPct(monthPct) : "neutral",
      weekTone: weekPct != null ? toneFromPct(weekPct) : "neutral",
      period:
        (m.billingPeriodStart || "") && (m.billingPeriodEnd || "")
          ? fmtDay(m.billingPeriodStart) + " → " + fmtDay(m.billingPeriodEnd)
          : m.billingPeriodEnd
            ? "đến " + fmtDay(m.billingPeriodEnd)
            : "",
      weekEnd: w.billingPeriodEnd ? fmtDay(w.billingPeriodEnd) : "",
      products: parseProductUsage(w.productUsage),
    };
  }

  function parseProductUsage(raw) {
    if (!raw) return [];
    try {
      var arr = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (!Array.isArray(arr)) return [];
      return arr
        .map(function (p) {
          return {
            name: p.product || p.name || "?",
            pct: optionalNum(p.usagePercent != null ? p.usagePercent : p.usage_percent),
          };
        })
        .filter(function (p) {
          return p.name;
        });
    } catch (_) {
      return [];
    }
  }

  function renderBillingDashboard(snap) {
    var u = parseUsage(snap);
    var build = (snap && snap.grok_build) || {};
    var wrap = el("div", "stack billing-dash");

    var hero = el("div", "billing-hero");
    hero.appendChild(el("div", "billing-hero-title", "Hạn mức Grok Build"));
    hero.appendChild(
      el(
        "div",
        "billing-hero-value",
        build.reported && build.shared_weekly_usage_percent != null
          ? "Đã dùng " + num(build.shared_weekly_usage_percent).toFixed(1) + "%"
          : "Chưa báo cáo"
      )
    );
    hero.appendChild(
      el(
        "div",
        "muted",
        build.grok_build_contribution_percent != null
          ? "Grok Build đóng góp " + num(build.grok_build_contribution_percent).toFixed(1) + "% vào pool hạn tuần dùng chung (không phải trần riêng)"
          : "Hạn tuần dùng chung; upstream chưa báo đóng góp Grok Build riêng"
      )
    );
    wrap.appendChild(hero);

    if (build.reported && build.shared_weekly_usage_percent != null) {
      wrap.appendChild(usageBar("Hạn tuần dùng chung", num(build.shared_weekly_usage_percent), num(build.shared_weekly_usage_percent).toFixed(1) + "%", toneFromPct(num(build.shared_weekly_usage_percent))));
    }

    var diagnostics = el("details", "raw-details");
    diagnostics.appendChild(el("summary", "", "Chẩn đoán: tháng/API và chi tiết sản phẩm"));
    var grid = el("div", "billing-grid");
    grid.appendChild(statCard("Đã dùng tháng", u.used != null ? fmtNum(u.used) : "Chưa báo cáo"));
    grid.appendChild(statCard("Trần tháng", u.limit != null ? fmtNum(u.limit) : "Chưa báo cáo"));
    grid.appendChild(statCard("Còn lại tháng", u.rem != null ? fmtNum(u.rem) : "Chưa báo cáo"));
    grid.appendChild(statCard("Dùng tuần", u.weekPct != null ? u.weekPct.toFixed(1) + "%" : "Chưa báo cáo"));
    diagnostics.appendChild(grid);

    if (u.period) {
      diagnostics.appendChild(lineMeta("Kỳ tháng", u.period));
    }
    if (u.weekEnd) {
      diagnostics.appendChild(lineMeta("Kết thúc kỳ tuần", u.weekEnd));
    }

    if (u.products.length) {
      diagnostics.appendChild(el("div", "section-label", "Mức dùng theo sản phẩm"));
      u.products.forEach(function (p) {
        diagnostics.appendChild(
          usageBar(
            p.name,
            p.pct != null ? p.pct : 0,
            p.pct != null ? p.pct.toFixed(1) + "%" : "Chưa báo cáo",
            p.pct != null ? toneFromPct(p.pct) : "neutral"
          )
        );
      });
    }
    if (snap && snap.monthly_error) diagnostics.appendChild(el("p", "error", "API tháng: " + snap.monthly_error));
    if (snap && snap.weekly_error) diagnostics.appendChild(el("p", "error", "API tuần: " + snap.weekly_error));
    wrap.appendChild(diagnostics);

    if (!build.reported) {
      wrap.appendChild(
        el("p", "muted", "Hạn tuần dùng chung Grok Build: chưa báo cáo. Dữ liệu tháng/API vẫn xem được ở phần chẩn đoán.")
      );
    } else if (num(build.shared_weekly_usage_percent) >= 100) {
      wrap.appendChild(
        el("p", "error", "Hạn tuần đã hết (upstream có thể trả 402 billing).")
      );
    } else if (u.monthPct != null && u.monthPct >= 95) {
      wrap.appendChild(el("p", "error", "Hạn tháng sắp hết — cân nhắc chuyển tài khoản."));
    }

    return wrap;
  }

  function usageBar(label, pct, detail, tone) {
    var box = el("div", "usage-bar-wrap");
    var head = el("div", "usage-bar-head");
    head.appendChild(el("span", "", label));
    head.appendChild(el("span", "muted", detail || ""));
    box.appendChild(head);
    var track = el("div", "usage-track");
    var fill = el("div", "usage-fill " + (tone || "tone-ok"));
    var width = Math.max(0, Math.min(100, Number(pct) || 0));
    fill.style.width = width.toFixed(1) + "%";
    track.appendChild(fill);
    box.appendChild(track);
    return box;
  }

  function statCard(label, value) {
    var card = el("div", "stat-card");
    card.appendChild(el("div", "muted", label));
    card.appendChild(el("div", "stat-value", value));
    return card;
  }

  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }

  function optionalNum(v) {
    if (v == null || v === "") return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  function fmtNum(n) {
    n = num(n);
    try {
      return n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
    } catch (_) {
      return String(n);
    }
  }

  function fmtDay(iso) {
    if (!iso) return "";
    var s = String(iso);
    if (s.length >= 10) return s.slice(0, 10);
    return s;
  }

  function toneFromPct(pct) {
    pct = num(pct);
    if (pct >= 95) return "tone-danger";
    if (pct >= 70) return "tone-warn";
    return "tone-ok";
  }

  function importDefaultGrok() {
    api("POST", "/admin/credentials/import-grok", {})
      .then(function (data) {
        var n = (data && data.imported) || 0;
        toast("Đã import " + n + " tài khoản", "ok");
        loadCredentials();
      })
      .catch(function (err) {
        toast("Import thất bại: " + err.message, "err");
      });
  }

  function startDeviceLogin() {
    api("POST", "/admin/oauth/device/start", {})
      .then(function (data) {
        var body = el("div", "stack");
        body.appendChild(el("p", "muted", "Hoàn tất ủy quyền trên trang xAI — cửa sổ này sẽ tự kiểm tra kết quả."));
        var code = el("code", "code-block", data.user_code || "");
        body.appendChild(code);
        var link = el("a", "btn btn-primary", "Mở trang ủy quyền");
        link.href = data.verification_uri_complete || data.verification_uri || "#";
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        body.appendChild(link);
        var status = el("p", "muted", "Đang chờ ủy quyền…");
        status.id = "device-login-status";
        body.appendChild(status);
        var cancel = el("button", "btn", "Hủy");
        cancel.type = "button";
        cancel.addEventListener("click", closeModal);
        openModal("Đăng nhập trình duyệt", body, [cancel]);

        var interval = Math.max(1, Number(data.interval) || 5) * 1000;
        function poll() {
          if (!$("device-login-status")) return;
          api("POST", "/admin/oauth/device/poll", { session_id: data.session_id })
            .then(function (result) {
              if (result && result.status === "authorized") {
                toast("Ủy quyền tài khoản thành công", "ok");
                closeModal();
                loadCredentials();
                return;
              }
              setText($("device-login-status"), "Đang chờ ủy quyền…");
              var delay = Math.max(1, Number(result && result.retry_after) || interval / 1000) * 1000;
              setTimeout(poll, delay);
            })
            .catch(function (err) {
              if (err.status === 429) {
                var retry = Number(err.data && err.data.retry_after) || interval / 1000;
                setTimeout(poll, Math.max(1, retry) * 1000);
                return;
              }
              setText($("device-login-status"), "Ủy quyền thất bại: " + err.message);
            });
        }
        setTimeout(poll, interval);
      })
      .catch(function (err) {
        toast("Không khởi động được đăng nhập trình duyệt: " + err.message, "err");
      });
  }

  function openImportRawModal() {
    var body = el("div", "stack");
    body.appendChild(
      el(
        "p",
        "muted",
        "Tải nhiều file Grok / CPA JSON hoặc SSO, hoặc dán nội dung. Văn bản gửi thẳng lên server — tên field JSON trùng lặp không bị ghi đè trên trình duyệt."
      )
    );
    var formatField = el("label", "field");
    formatField.appendChild(el("span", "label", "Loại nội dung"));
    var format = el("select");
    [
      ["auto", "Tự nhận diện"],
      ["json", "Grok / CPA JSON"],
      ["sso", "SSO text / JSON"],
    ].forEach(function (option) {
      var node = el("option", "", option[1]);
      node.value = option[0];
      format.appendChild(node);
    });
    formatField.appendChild(format);
    body.appendChild(formatField);

    var fileField = el("label", "field");
    fileField.appendChild(el("span", "label", "Chọn file (nhiều file được)"));
    var fileInput = el("input");
    fileInput.type = "file";
    fileInput.multiple = true;
    fileInput.accept = ".json,.txt,.sso,application/json,text/plain";
    fileField.appendChild(fileInput);
    body.appendChild(fileField);

    body.appendChild(el("div", "muted", "Hoặc dán nội dung"));
    var ta = el("textarea");
    ta.placeholder = "auth.json / CPA xAI JSON / mỗi dòng một SSO";
    body.appendChild(ta);
    var status = el("div", "muted");
    body.appendChild(status);
    var importDetails = el("pre", "code");
    importDetails.style.display = "none";
    body.appendChild(importDetails);

    var cancel = el("button", "btn", "Hủy");
    cancel.type = "button";
    cancel.addEventListener("click", closeModal);

    var ok = el("button", "btn btn-primary", "Import");
    ok.type = "button";
    ok.addEventListener("click", function () {
      var rawText = (ta.value || "").trim();
      var selected = fileInput.files || [];
      if (!rawText && !selected.length) {
        toast("Chọn file hoặc dán nội dung", "err");
        return;
      }
      ok.disabled = true;
      setText(status, "Đang tạo job import…");
      var request;
      if (selected.length) {
        var form = new FormData();
        form.append("format", format.value || "auto");
        for (var i = 0; i < selected.length; i++) form.append("files", selected[i], selected[i].name);
        if (rawText) {
          form.append("files", new Blob([rawText], { type: "text/plain" }), "pasted.txt");
        }
        request = apiForm("POST", "/admin/import-jobs", form);
      } else {
        request = api("POST", "/admin/import-jobs", {
          name: format.value === "json" ? "pasted.json" : "pasted.txt",
          format: format.value || "auto",
          text: rawText,
        });
      }
      request
        .then(function (job) {
          setText(status, "Đã tạo job, đang parse và ghi…");
          return pollImportJob(job.id, status, importDetails);
        })
        .then(function (job) {
          var imported = num(job.created) + num(job.updated);
          var message =
            "Import xong: " + imported + " mục (mới " + num(job.created) + ", cập nhật " + num(job.updated) +
            ", bỏ qua " + num(job.skipped) + ")";
          if (job.failed) message += ", lỗi " + job.failed;
          if (job.warning_count) message += ", cảnh báo " + job.warning_count;
          toast(message, job.failed ? "err" : "ok");
          ta.value = "";
          fileInput.value = "";
          loadCredentials();
        })
        .catch(function (err) {
          toast("Import thất bại: " + err.message, "err");
          setText(status, "Import thất bại: " + err.message);
        })
        .finally(function () {
          ok.disabled = false;
        });
    });

    openModal("Import hàng loạt", body, [cancel, ok]);
  }

  function pollImportJob(id, statusNode, detailsNode) {
    return new Promise(function (resolve, reject) {
      function poll() {
        api("GET", "/admin/import-jobs/" + encodeURIComponent(id))
          .then(function (job) {
            setText(
              statusNode,
              "Trạng thái: " + (job.status || "unknown") +
                " · file " + num(job.files_processed) + "/" + num(job.files_total) +
                " · mục " + num(job.processed) + "/" + num(job.total) +
                " · mới " + num(job.created) +
                " · cập nhật " + num(job.updated) +
                " · bỏ qua " + num(job.skipped) +
                " · lỗi " + num(job.failed)
            );
            renderImportJobDetails(job, detailsNode);
            if (job.status === "completed" || job.status === "partial" || job.status === "failed") {
              if (job.status === "failed" && !job.created && !job.updated) {
                var detail = job.error || ((job.results || [])[0] || {}).error || "Job import thất bại";
                reject(new Error(detail));
                return;
              }
              resolve(job);
              return;
            }
            setTimeout(poll, 500);
          })
          .catch(reject);
      }
      poll();
    });
  }

  function renderImportJobDetails(job, node) {
    if (!node) return;
    var lines = [];
    (job.files || []).forEach(function (file) {
      lines.push(
        (file.source || "file") + " · " + (file.name || "chưa đặt tên") + " · " + (file.status || "unknown") +
          " · " + num(file.processed) + "/" + num(file.total)
      );
      (file.warnings || []).forEach(function (warning) {
        lines.push("  Cảnh báo [" + (warning.field || "unknown") + "] " + (warning.message || ""));
      });
      (file.results || []).forEach(function (result) {
        var line = "  " + (result.source || "entry") + " · " + (result.status || "unknown");
        if (result.error) line += " · " + result.error;
        lines.push(line);
        (result.warnings || []).forEach(function (warning) {
          lines.push("    Cảnh báo [" + (warning.field || "unknown") + "] " + (warning.message || ""));
        });
      });
    });
    node.style.display = lines.length ? "block" : "none";
    setText(node, lines.join("\n"));
  }

  // ---------- Clients ----------

  function loadClients() {
    var wrap = $("client-list");
    var empty = $("client-empty");
    if (!wrap) return;
    clear(wrap);
    show(empty, false);
    show(wrap, true);
    api("GET", "/admin/clients")
      .then(function (data) {
        var clients = (data && data.clients) || [];
        if (!clients.length) {
          show(empty, true);
          show(wrap, false);
          return;
        }
        wrap.appendChild(renderClientTable(clients));
      })
      .catch(function (err) {
        toast("Tải client thất bại: " + err.message, "err");
      });
  }

  function renderClientTable(clients) {
    var table = el("table");
    var thead = el("thead");
    var hr = el("tr");
    ["Tên", "ID", "Prefix", "Tạo lúc", "Trạng thái", ""].forEach(function (h) {
      hr.appendChild(el("th", "", h));
    });
    thead.appendChild(hr);
    table.appendChild(thead);

    var tbody = el("tbody");
    clients.forEach(function (c) {
      var tr = el("tr");
      tr.appendChild(el("td", "", c.name || "—"));
      var idTd = el("td");
      idTd.appendChild(el("code", "", shortId(c.id)));
      tr.appendChild(idTd);
      var prefTd = el("td");
      prefTd.appendChild(el("code", "", c.prefix || "—"));
      tr.appendChild(prefTd);
      tr.appendChild(el("td", "", fmtTime(c.created_at)));
      var st = el("td");
      st.appendChild(
        el(
          "span",
          "badge " + (c.disabled ? "badge-off" : "badge-ok"),
          c.disabled ? "Đã tắt" : "Đang dùng"
        )
      );
      tr.appendChild(st);

      var act = el("td");
      var del = el("button", "btn btn-sm btn-danger", "Xóa");
      del.type = "button";
      del.addEventListener("click", function () {
        if (!confirm("Xác nhận thu hồi client key " + (c.name || c.id) + " ?")) return;
        del.disabled = true;
        api("DELETE", "/admin/clients/" + encodeURIComponent(c.id))
          .then(function () {
            toast("Đã xóa client key", "ok");
            loadClients();
          })
          .catch(function (err) {
            toast("Xóa thất bại: " + err.message, "err");
          })
          .finally(function () {
            del.disabled = false;
          });
      });
      act.appendChild(del);
      tr.appendChild(act);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    return table;
  }

  function openCreateClientModal() {
    var body = el("div", "stack");
    var field = el("label", "field");
    field.appendChild(el("span", "label", "Tên (tuỳ chọn)"));
    var input = el("input");
    input.type = "text";
    input.placeholder = "vd: claude-code-local";
    field.appendChild(input);
    body.appendChild(field);

    var cancel = el("button", "btn", "Hủy");
    cancel.type = "button";
    cancel.addEventListener("click", closeModal);

    var ok = el("button", "btn btn-primary", "Tạo");
    ok.type = "button";
    ok.addEventListener("click", function () {
      ok.disabled = true;
      api("POST", "/admin/clients", { name: (input.value || "").trim() })
        .then(function (data) {
          var plain = (data && (data.plaintext || data.api_key)) || "";
          showOncePlaintext(plain, data && data.client);
          loadClients();
        })
        .catch(function (err) {
          toast("Tạo thất bại: " + err.message, "err");
        })
        .finally(function () {
          ok.disabled = false;
        });
    });

    openModal("Tạo client key", body, [cancel, ok]);
  }

  function showOncePlaintext(plain, client) {
    var body = el("div", "stack");
    body.appendChild(
      el(
        "div",
        "warn-note",
        "API key plaintext chỉ hiện lần này — đóng dialog là không xem lại được. Hãy copy ngay."
      )
    );
    if (client && client.name) {
      body.appendChild(el("div", "muted", "Tên: " + client.name));
    }
    body.appendChild(el("div", "plaintext-box", plain || "(trống)"));

    var copy = el("button", "btn btn-primary", "Sao chép");
    copy.type = "button";
    copy.addEventListener("click", function () {
      copyText(plain).then(
        function () {
          toast("Đã sao chép", "ok");
        },
        function () {
          toast("Sao chép thất bại, hãy chọn thủ công", "err");
        }
      );
    });
    var close = el("button", "btn", "Tôi đã lưu");
    close.type = "button";
    close.addEventListener("click", closeModal);
    openModal("Client key", body, [copy, close]);
  }

  // ---------- Runtime settings ----------

  function loadSettings() {
    var host = $("settings-body");
    if (!host) return;
    clear(host);
    host.appendChild(el("p", "muted", "Đang tải cài đặt…"));
    api("GET", "/admin/settings")
      .then(function (settings) {
        state.settings = settings;
        clear(host);
        host.appendChild(renderSettings(settings || {}));
      })
      .catch(function (err) {
        clear(host);
        host.appendChild(el("p", "error", "Tải cài đặt thất bại: " + err.message));
      });
  }

  function renderSettings(settings) {
    var wrap = el("div", "stack");
    var globalProxy = settings.global_proxy || {};
    var converter = settings.sso_converter || {};
    var inspection = settings.inspection || {};

    wrap.appendChild(el("h3", "", "Proxy outbound toàn cục"));
    var proxyMode = settingSelect(
      "Chế độ proxy",
      [
        ["environment", "Đọc biến môi trường HTTP(S)_PROXY"],
        ["direct", "Bắt buộc kết nối trực tiếp"],
        ["url", "URL proxy cố định"],
      ],
      globalProxy.mode || "environment"
    );
    wrap.appendChild(proxyMode.field);
    if (globalProxy.url) wrap.appendChild(el("p", "muted", "Hiện tại: " + globalProxy.url));
    var proxyURL = settingInput(
      "URL proxy mới",
      "password",
      "http://user:pass@host:port hoặc socks5h://host:port"
    );
    wrap.appendChild(proxyURL.field);

    wrap.appendChild(el("h3", "", "Dịch vụ chuyển SSO"));
    var converterEnabled = settingCheckbox("Bật chuyển file SSO", !!converter.enabled);
    var converterEndpoint = settingInput("Endpoint", "url", "https://converter.example");
    converterEndpoint.input.value = converter.endpoint || "";
    var converterKey = settingInput("API Key (để trống = giữ nguyên)", "password", "API Key dịch vụ chuyển");
    var converterClear = settingCheckbox("Xóa API Key đã lưu", false);
    var converterInsecure = settingCheckbox(
      "Cho phép HTTP plaintext (chỉ mạng container tin cậy)",
      !!converter.allow_insecure_http
    );
    var converterTimeout = settingInput("Timeout chuyển (giây)", "number");
    converterTimeout.input.value = converter.timeout_sec || 600;
    var converterBatch = settingInput("Số SSO tối đa mỗi batch", "number");
    converterBatch.input.value = converter.max_batch || 50;
    [
      converterEnabled,
      converterEndpoint,
      converterKey,
      converterClear,
      converterInsecure,
      converterTimeout,
      converterBatch,
    ].forEach(function (item) {
      wrap.appendChild(item.field);
    });
    wrap.appendChild(
      el(
        "p",
        "muted",
        converter.api_key_configured ? "API Key đã cấu hình (không hiển thị lại)" : "Chưa cấu hình API Key"
      )
    );

    wrap.appendChild(el("h3", "", "Tự kiểm tra tài khoản"));
    var inspectEnabled = settingCheckbox("Bật kiểm tra định kỳ", !!inspection.enabled);
    var inspectInterval = settingInput("Khoảng cách kiểm tra (giây)", "number");
    inspectInterval.input.value = inspection.interval_sec || 3600;
    var inspectTimeout = settingInput("Timeout mỗi tài khoản (giây)", "number");
    inspectTimeout.input.value = inspection.timeout_sec || 30;
    var inspectConcurrency = settingInput("Số luồng song song", "number");
    inspectConcurrency.input.value = inspection.concurrency || 2;
    var inspectConfirm = settingInput("Số lần 401 liên tiếp để xác nhận", "number");
    inspectConfirm.input.value = inspection.confirm_unauthorized || 2;
    var inspectPurge = settingInput("Tự xóa sau cách ly (giây, 0 = không xóa)", "number");
    inspectPurge.input.value = inspection.purge_after_sec || 0;
    [
      inspectEnabled,
      inspectInterval,
      inspectTimeout,
      inspectConcurrency,
      inspectConfirm,
      inspectPurge,
    ].forEach(function (item) {
      wrap.appendChild(item.field);
    });
    wrap.appendChild(el("p", "muted", "401 sau khi refresh xác nhận sẽ bị cách ly; 429 chỉ cooldown, không coi là hỏng."));
    var inspectionStatus = el("p", "muted", "Đang tải trạng thái kiểm tra…");
    wrap.appendChild(inspectionStatus);
    api("GET", "/admin/inspection")
      .then(function (data) {
        if (data.running) {
          setText(inspectionStatus, "Đang chạy kiểm tra");
        } else if (data.has_run && data.last) {
          setText(
            inspectionStatus,
            "Lần kiểm tra trước: " + fmtTime(data.last.finished_at) +
              " · ổn " + num(data.last.healthy) +
              " · cách ly " + num(data.last.quarantined) +
              " · 429 " + num(data.last.rate_limited)
          );
        } else {
          setText(inspectionStatus, "Chưa chạy kiểm tra");
        }
      })
      .catch(function () {
        setText(inspectionStatus, "Không lấy được trạng thái kiểm tra");
      });
    var runInspection = el("button", "btn", "Kiểm tra ngay");
    runInspection.type = "button";
    runInspection.addEventListener("click", function () {
      runInspection.disabled = true;
      setText(inspectionStatus, "Đang kiểm tra, vui lòng chờ…");
      api("POST", "/admin/inspection/run")
        .then(function (summary) {
          setText(
            inspectionStatus,
            "Xong: ổn " + num(summary.healthy) +
              " · cách ly " + num(summary.quarantined) +
              " · 429 " + num(summary.rate_limited) +
              (summary.mass_failure_guard ? " · đã kích hoạt bảo vệ lỗi hàng loạt" : "")
          );
          loadCredentials();
        })
        .catch(function (err) {
          setText(inspectionStatus, "Kiểm tra thất bại: " + err.message);
        })
        .finally(function () {
          runInspection.disabled = false;
        });
    });
    wrap.appendChild(runInspection);

    var save = el("button", "btn btn-primary", "Lưu cài đặt");
    save.type = "button";
    save.addEventListener("click", function () {
      var payload = {};
      var nextMode = proxyMode.input.value;
      var nextURL = (proxyURL.input.value || "").trim();
      if (nextMode !== (globalProxy.mode || "environment") || nextURL) {
        if (nextMode === "url" && !nextURL) {
          toast("Khi chọn proxy cố định phải nhập đủ URL", "err");
          return;
        }
        payload.global_proxy = { mode: nextMode, url: nextURL };
      }
      payload.sso_converter = {
        enabled: converterEnabled.input.checked,
        allow_insecure_http: converterInsecure.input.checked,
        timeout_sec: parseInt(converterTimeout.input.value, 10),
        max_batch: parseInt(converterBatch.input.value, 10),
        clear_api_key: converterClear.input.checked,
      };
      if ((converterEndpoint.input.value || "").trim()) {
        payload.sso_converter.endpoint = converterEndpoint.input.value.trim();
      }
      if ((converterKey.input.value || "").trim()) {
        payload.sso_converter.api_key = converterKey.input.value.trim();
      }
      payload.inspection = Object.assign({}, inspection, {
        enabled: inspectEnabled.input.checked,
        interval_sec: parseInt(inspectInterval.input.value, 10),
        timeout_sec: parseInt(inspectTimeout.input.value, 10),
        concurrency: parseInt(inspectConcurrency.input.value, 10),
        confirm_unauthorized: parseInt(inspectConfirm.input.value, 10),
        purge_after_sec: parseInt(inspectPurge.input.value, 10),
      });
      save.disabled = true;
      api("PUT", "/admin/settings", payload)
        .then(function () {
          proxyURL.input.value = "";
          converterKey.input.value = "";
          toast("Đã lưu cài đặt", "ok");
          loadSettings();
        })
        .catch(function (err) {
          toast("Lưu cài đặt thất bại: " + err.message, "err");
        })
        .finally(function () {
          save.disabled = false;
        });
    });
    wrap.appendChild(save);
    return wrap;
  }

  function settingInput(label, type, placeholder) {
    var field = el("label", "field");
    field.appendChild(el("span", "label", label));
    var input = el("input");
    input.type = type || "text";
    if (placeholder) input.placeholder = placeholder;
    field.appendChild(input);
    return { field: field, input: input };
  }

  function settingCheckbox(label, checked) {
    var field = el("label", "row gap");
    var input = el("input");
    input.type = "checkbox";
    input.checked = checked;
    field.appendChild(input);
    field.appendChild(el("span", "", label));
    return { field: field, input: input };
  }

  function settingSelect(label, options, selected) {
    var field = el("label", "field");
    field.appendChild(el("span", "label", label));
    var input = el("select");
    options.forEach(function (value) {
      var option = el("option", "", value[1]);
      option.value = value[0];
      option.selected = value[0] === selected;
      input.appendChild(option);
    });
    field.appendChild(input);
    return { field: field, input: input };
  }

  // ---------- System ----------

  function loadSystem() {
    var host = $("system-body");
    if (!host) return;
    clear(host);
    host.appendChild(el("p", "muted", "Đang tải…"));
    api("GET", "/admin/system")
      .then(function (sys) {
        state.system = sys;
        setText($("shell-version"), (sys && sys.version) || "Quản trị");
        clear(host);
        host.appendChild(renderSystem(sys));
      })
      .catch(function (err) {
        clear(host);
        host.appendChild(el("p", "error", err.message || "Tải thất bại"));
      });
  }

  function renderSystem(sys) {
    var wrap = el("div", "stack");
    var dl = el("dl", "kv");
    addKV(dl, "Phiên bản", sys.version);
    addKV(dl, "Địa chỉ lắng nghe", sys.listen);
    addKV(dl, "Thư mục data", sys.data_dir);
    addKV(dl, "Chat backend", sys.chat_backend);
    if (sys.upstream) {
      addKV(dl, "Upstream", sys.upstream.base_url);
      addKV(dl, "Client version", sys.upstream.client_version);
      addKV(dl, "Client identifier", sys.upstream.client_identifier);
      addKV(dl, "User-Agent", sys.upstream.user_agent);
      addKV(dl, "Token auth header", String(!!sys.upstream.token_auth));
    }
    if (sys.anthropic) {
      addKV(dl, "Cổng Anthropic", sys.anthropic.enabled ? "Đang bật" : "Đã tắt");
    }
    if (sys.pool) {
      var pool = sys.pool;
      addKV(dl, "Pool sẵn sàng", String(pool.available || 0) + " / " + String(pool.total || 0));
      addKV(dl, "Đang cooldown", pool.cooling || 0);
      addKV(dl, "Đã tắt", pool.disabled || 0);
      addKV(dl, "Token hết hạn", pool.expired || 0);
      addKV(dl, "Khôi phục tiếp theo", pool.next_recovery_at ? fmtTime(pool.next_recovery_at) : "—");
      addKV(dl, "Thành công gần nhất", pool.last_success_at ? fmtTime(pool.last_success_at) : "—");
    }
    if (sys.limits) {
      var lim = sys.limits;
      addKV(dl, "Body tối đa", String(lim.MaxBodyBytes != null ? lim.MaxBodyBytes : lim.max_body_bytes || "—"));
      addKV(dl, "Timeout request (giây)", String(lim.RequestTimeoutSec != null ? lim.RequestTimeoutSec : lim.request_timeout_sec || "—"));
      addKV(dl, "Đồng thời tối đa", String(lim.MaxConcurrent != null ? lim.MaxConcurrent : lim.max_concurrent || "—"));
    }
    wrap.appendChild(dl);

    var raw = el("details");
    raw.appendChild(el("summary", "", "Debug: JSON gốc"));
    var pre = el("pre", "code");
    pre.textContent = JSON.stringify(sys, null, 2);
    raw.appendChild(pre);
    wrap.appendChild(raw);
    return wrap;
  }

  function addKV(dl, k, v) {
    dl.appendChild(el("dt", "", k));
    dl.appendChild(el("dd", "", v == null || v === "" ? "—" : String(v)));
  }

  // ---------- Integration ----------

  function renderIntegration() {
    var origin = location.origin || "http://127.0.0.1:3012";
    var anthropic =
      'export ANTHROPIC_BASE_URL="' +
      origin +
      '"\n' +
      'export ANTHROPIC_AUTH_TOKEN="<client-key>"';
    var openai =
      'export OPENAI_BASE_URL="' +
      origin +
      '/v1"\n' +
      'export OPENAI_API_KEY="<client-key>"';
    setText($("snippet-anthropic"), anthropic);
    setText($("snippet-openai"), openai);
  }

  function copyIntegration() {
    var a = ($("snippet-anthropic") && $("snippet-anthropic").textContent) || "";
    var o = ($("snippet-openai") && $("snippet-openai").textContent) || "";
    var all = a + "\n\n" + o;
    copyText(all).then(
      function () {
        toast("Đã sao chép hướng dẫn kết nối", "ok");
      },
      function () {
        toast("Sao chép thất bại", "err");
      }
    );
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error("Sao chép thất bại"));
      } catch (e) {
        reject(e);
      }
    });
  }

  // ---------- Wire events ----------

  function bind() {
    var loginForm = $("login-form");
    if (loginForm) {
      loginForm.addEventListener("submit", function (e) {
        e.preventDefault();
        login(($("login-key") && $("login-key").value) || "");
      });
    }

    var logoutBtn = $("btn-logout");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        logout(false);
      });
    }

    var credRefresh = $("btn-cred-refresh-list");
    if (credRefresh) credRefresh.addEventListener("click", loadCredentials);

    var impDef = $("btn-import-default");
    if (impDef) impDef.addEventListener("click", importDefaultGrok);

    var deviceLogin = $("btn-device-login");
    if (deviceLogin) deviceLogin.addEventListener("click", startDeviceLogin);

    var impRaw = $("btn-import-raw");
    if (impRaw) impRaw.addEventListener("click", openImportRawModal);

    var clientRefresh = $("btn-client-refresh");
    if (clientRefresh) clientRefresh.addEventListener("click", loadClients);

    var clientCreate = $("btn-client-create");
    if (clientCreate) clientCreate.addEventListener("click", openCreateClientModal);

    var sysRefresh = $("btn-system-refresh");
    if (sysRefresh) sysRefresh.addEventListener("click", loadSystem);

    var settingsRefresh = $("btn-settings-refresh");
    if (settingsRefresh) settingsRefresh.addEventListener("click", loadSettings);

    var copyInt = $("btn-copy-integration");
    if (copyInt) copyInt.addEventListener("click", copyIntegration);

    var modalClose = $("modal-close");
    if (modalClose) modalClose.addEventListener("click", closeModal);

    var modal = $("modal");
    if (modal) {
      modal.addEventListener("click", function (e) {
        if (e.target && e.target.getAttribute("data-close") === "1") closeModal();
      });
    }

    window.addEventListener("hashchange", render);
  }

  function boot() {
    bind();
    // Giữ admin key trong localStorage: không phải đăng nhập lại cho đến khi bấm Đăng xuất.
    state.key = loadStoredKey();
    if (state.key) {
      api("GET", "/admin/system")
        .then(function (sys) {
          state.system = sys;
          setText($("shell-version"), (sys && sys.version) || "Quản trị");
          if (!location.hash || location.hash === "#" || location.hash === "#/" || location.hash === "#/login") {
            navigate("credentials");
          }
          render();
        })
        .catch(function () {
          state.key = "";
          clearStoredKey();
          navigate("login");
          render();
        });
    } else {
      if (!location.hash || location.hash === "#" || location.hash === "#/credentials") {
        navigate("login");
      }
      render();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
