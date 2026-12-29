(function () {
  var CANONICAL = "https://eathen.amalfimedia.xyz/";
  var params = new URLSearchParams(window.location.search);
  var utm = {
    source: params.get("utm_source"),
    medium: params.get("utm_medium"),
    campaign: params.get("utm_campaign"),
    content: params.get("utm_content"),
    term: params.get("utm_term"),
  };
  var source = utm.source || "direct";
  document.documentElement.setAttribute("data-source", source);
  window.__amalfiCard = {
    source: source,
    utm: utm,
  };

  var statusEl = document.getElementById("share-status");
  var shareBtn = document.getElementById("share-btn");

  function setStatus(message) {
    if (statusEl) statusEl.textContent = message;
  }

  function copyLink() {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(CANONICAL).then(function () {
        setStatus("Link copied");
      });
    }
    var field = document.createElement("textarea");
    field.value = CANONICAL;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.left = "-9999px";
    document.body.appendChild(field);
    field.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    document.body.removeChild(field);
    setStatus(ok ? "Link copied" : "Copy this link: " + CANONICAL);
    return Promise.resolve();
  }

  if (shareBtn) {
    shareBtn.addEventListener("click", function () {
      var payload = {
        title: "Eathen Stroupe · Amalfi Media",
        text: "Founder & Photographer, Amalfi Media",
        url: CANONICAL,
      };
      if (navigator.share) {
        navigator
          .share(payload)
          .then(function () {
            setStatus("Shared");
          })
          .catch(function (error) {
            if (error && error.name === "AbortError") return;
            copyLink();
          });
        return;
      }
      copyLink();
    });
  }

  var dialog = document.getElementById("lightbox");
  var dialogImg = document.getElementById("lightbox-image");
  var dialogCap = document.getElementById("lightbox-caption");
  var closeBtn = document.getElementById("lightbox-close");

  function openShot(button) {
    if (!dialog || !dialogImg) return;
    var img = button.querySelector("img");
    dialogImg.src = button.getAttribute("data-full") || (img && img.currentSrc) || "";
    dialogImg.alt = (img && img.alt) || "";
    if (dialogCap) dialogCap.textContent = button.getAttribute("data-caption") || "";
    if (typeof dialog.showModal === "function") dialog.showModal();
  }

  document.querySelectorAll("[data-shot]").forEach(function (button) {
    button.addEventListener("click", function () {
      openShot(button);
    });
  });

  if (closeBtn && dialog) {
    closeBtn.addEventListener("click", function () {
      dialog.close();
    });
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) dialog.close();
    });
  }
})();
