(function () {
  "use strict";

  function installProfileGlass(pill, id) {
    if (!pill || !("chrome" in window) || /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return function () {};
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.style.position = "absolute";
    pill.parentElement.appendChild(svg);
    var lastSize = "";

    function element(tag, attrs) {
      var node = document.createElementNS(ns, tag);
      Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
      return node;
    }
    function update() {
      var rect = pill.getBoundingClientRect();
      var w = rect.width, h = rect.height;
      var size = Math.round(w * 2) + "x" + Math.round(h * 2);
      if (w < 4 || h < 4 || size === lastSize) return;
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(w * 2);
      canvas.height = Math.round(h * 2);
      var ctx = canvas.getContext("2d");
      if (!ctx) return;
      var width = canvas.width, height = canvas.height;
      var image = ctx.createImageData(width, height), pixels = image.data;
      var mx = width / 2, my = height / 2, radius = my, falloff = Math.min(32, my);
      function erf(x) {
        var sign = x < 0 ? -1 : 1, t = Math.abs(x), a = 1 / (1 + .3275911 * t);
        return sign * (1 - (((((1.061405429 * a - 1.453152027) * a + 1.421413741) * a - .284496736) * a + .254829592) * a) * Math.exp(-t * t));
      }
      for (var y = 0; y < height; y++) {
        for (var x = 0; x < width; x++) {
          var dx = x + .5 - mx, dy = y + .5 - my;
          var qx = Math.abs(dx) - (mx - radius), qy = Math.abs(dy) - (my - radius);
          var distance = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
          var bend = distance <= 0 ? 1 + erf(distance / (falloff * Math.SQRT2)) : 0;
          var specular = distance < 0 ? Math.max(0, 1 + distance / 5) : 0;
          var i = (y * width + x) * 4;
          pixels[i] = Math.round(128 - 127 * dx / mx * bend);
          pixels[i + 1] = Math.round(128 - 127 * dy / my * bend);
          pixels[i + 2] = Math.round(128 + 127 * Math.min(1, .62 * specular * Math.pow(Math.abs(dy / my), 1.5)));
          pixels[i + 3] = 255;
        }
      }
      ctx.putImageData(image, 0, 0);
      var scale = Math.min(34, .82 * Math.min(w, h));
      var defs = element("defs", {});
      var filter = element("filter", { id: id, x: 0, y: 0, width: w, height: h, filterUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
      function add(tag, attrs) { filter.appendChild(element(tag, attrs)); }
      add("feImage", { href: canvas.toDataURL(), x: 0, y: 0, width: w, height: h, preserveAspectRatio: "none", result: "map" });
      add("feGaussianBlur", { in: "SourceGraphic", stdDeviation: .3, result: "soft" });
      ["R", "G", "B"].forEach(function (channel, index) {
        add("feDisplacementMap", { in: "soft", in2: "map", scale: scale * [1.04, 1.02, 1][index], xChannelSelector: "R", yChannelSelector: "G", result: "bend" + channel });
        var matrices = ["1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0", "0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0", "0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0"];
        add("feColorMatrix", { in: "bend" + channel, type: "matrix", values: matrices[index], result: "only" + channel });
      });
      add("feComposite", { in: "onlyR", in2: "onlyG", operator: "arithmetic", k2: 1, k3: 1, result: "rg" });
      add("feComposite", { in: "rg", in2: "onlyB", operator: "arithmetic", k2: 1, k3: 1, result: "lens" });
      add("feColorMatrix", { in: "map", type: "matrix", values: "0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 1 0 -0.50196", result: "shine" });
      add("feComposite", { in: "shine", in2: "lens", operator: "arithmetic", k2: .7, k3: 1 });
      defs.appendChild(filter);
      svg.replaceChildren(defs);
      pill.style.backdropFilter = 'url(#' + id + ') blur(1.2px) saturate(1.6)';
      pill.style.webkitBackdropFilter = pill.style.backdropFilter;
      pill.setAttribute("data-profile-lens", "");
      lastSize = size;
    }
    update();
    var observer = new ResizeObserver(update);
    observer.observe(pill);
    return function () {
      observer.disconnect();
      svg.remove();
      pill.removeAttribute("data-profile-lens");
      pill.style.removeProperty("backdrop-filter");
      pill.style.removeProperty("-webkit-backdrop-filter");
    };
  }

  function initializeAbout() {
    var page = document.querySelector(".about-page");
    var panel = document.querySelector("[data-about-panel]");
    if (!page || !panel) return;
    var removeProfileGlass = installProfileGlass(document.querySelector(".about-profile-name"), "about-profile-glass");
    var removeMessageGlass = installProfileGlass(document.querySelector(".about-message-link"), "about-message-glass");
    var cards = Array.prototype.slice.call(document.querySelectorAll("[data-about-card]"));
    var backdrop = document.querySelector("[data-about-backdrop]");
    var closeButton = panel.querySelector("[data-about-close]");
    var handle = panel.querySelector("[data-about-handle]");
    var title = panel.querySelector("#about-panel-title");
    var panelIcon = panel.querySelector("[data-about-panel-icon]");
    var content = panel.querySelector("[data-about-panel-content]");
    var overlay = window.matchMedia("(max-width: 1199px)");
    var sheet = window.matchMedia("(max-width: 639px)");
    var previousOverflow = null;
    var activeCard = null;
    var hideTimer = null;
    var frame = null;

    function updateModal() {
      if (!activeCard) return;
      if (sheet.matches && previousOverflow === null) {
        previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
      } else if (!sheet.matches && previousOverflow !== null) {
        document.body.style.overflow = previousOverflow;
        previousOverflow = null;
      }
      if (overlay.matches) {
        panel.setAttribute("aria-modal", "true");
        backdrop.hidden = false;
      } else {
        panel.removeAttribute("aria-modal");
        backdrop.hidden = true;
        backdrop.classList.remove("is-open");
      }
    }

    function openPanel(card) {
      var key = card.getAttribute("data-about-card");
      var template = document.querySelector('[data-about-content="' + key + '"]');
      if (!template) return;
      if (hideTimer) window.clearTimeout(hideTimer);
      if (frame) window.cancelAnimationFrame(frame);
      if (activeCard) activeCard.setAttribute("aria-expanded", "false");
      activeCard = card;
      card.setAttribute("aria-expanded", "true");
      title.textContent = template.getAttribute("data-title");
      panel.classList.toggle("is-profile-panel", key === "profile");
      var panelDetails = {
        profile: { subtitle: "Product designer", isProfile: true },
        awards: { subtitle: "awards.yuhuiqi.design" },
        exhibitions: { subtitle: "exhibitions.yuhuiqi.design" },
        press: { subtitle: "press.yuhuiqi.design" },
        jury: { subtitle: "jury.yuhuiqi.design" }
      }[key];
      panel.querySelector(".about-panel-kicker").textContent = panelDetails ? panelDetails.subtitle : "";
      panelIcon.replaceChildren();
      panelIcon.classList.toggle("is-placeholder", !(panelDetails && panelDetails.isProfile));
      if (panelDetails && panelDetails.isProfile) {
        var avatar = document.querySelector(".about-profile-avatar img");
        if (avatar) {
          var panelAvatar = avatar.cloneNode();
          panelAvatar.removeAttribute("width");
          panelAvatar.removeAttribute("height");
          panelIcon.appendChild(panelAvatar);
        }
      } else {
        panelIcon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" stroke="currentColor" stroke-width="1.5"/><circle cx="9" cy="9" r="1.4" fill="currentColor"/><path d="m5.5 18 4.3-4.2 2.7 2.2 2.6-2.7 3.4 4.7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      }
      content.replaceChildren(template.content.cloneNode(true));
      content.scrollTop = 0;
      panel.hidden = false;
      updateModal();
      frame = window.requestAnimationFrame(function () {
        frame = window.requestAnimationFrame(function () {
          page.classList.add("is-about-panel-open");
          panel.classList.add("is-open");
          if (overlay.matches) backdrop.classList.add("is-open");
          (window.matchMedia("(max-width: 639px)").matches ? handle : closeButton).focus({ preventScroll: true });
          frame = null;
        });
      });
    }

    function closePanel(restoreFocus) {
      if (!activeCard) return;
      var previous = activeCard;
      activeCard = null;
      previous.setAttribute("aria-expanded", "false");
      if (frame) window.cancelAnimationFrame(frame);
      panel.classList.remove("is-open");
      backdrop.classList.remove("is-open");
      page.classList.remove("is-about-panel-open");
      panel.removeAttribute("aria-modal");
      if (previousOverflow !== null) {
        document.body.style.overflow = previousOverflow;
        previousOverflow = null;
      }
      if (hideTimer) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(function () {
        if (!activeCard) {
          panel.hidden = true;
          backdrop.hidden = true;
        }
      }, 310);
      if (restoreFocus) previous.focus({ preventScroll: true });
    }

    function onCardClick(event) { openPanel(event.currentTarget); }
    function onCloseClick() { closePanel(true); }
    function onOutsidePointer(event) {
      if (activeCard && !panel.contains(event.target) && !event.target.closest("[data-about-card]")) closePanel(false);
    }
    var dragStart = null;
    var dragged = false;
    function onHandleDown(event) {
      if (event.button !== 0) return;
      dragStart = { y: event.clientY, time: performance.now() };
      dragged = false;
      handle.setPointerCapture(event.pointerId);
      panel.classList.add("is-dragging");
    }
    function onHandleMove(event) {
      if (!dragStart) return;
      var distance = Math.max(0, event.clientY - dragStart.y);
      if (distance > 4) dragged = true;
      panel.style.setProperty("--sheet-drag", (distance * .35) + "px");
    }
    function onHandleUp(event) {
      if (!dragStart) return;
      var distance = Math.max(0, event.clientY - dragStart.y);
      var velocity = distance / Math.max(1, performance.now() - dragStart.time) * 1000;
      dragStart = null;
      panel.classList.remove("is-dragging");
      panel.style.removeProperty("--sheet-drag");
      if (distance > 100 || velocity > 700) closePanel(true);
    }
    function onHandleClick() {
      if (!dragged) closePanel(true);
      dragged = false;
    }
    function onKeydown(event) {
      if (!activeCard) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closePanel(true);
      } else if (event.key === "Tab" && overlay.matches) {
        var focusable = Array.prototype.slice.call(panel.querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])")).filter(function (el) { return el.getClientRects().length > 0; });
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    function onResize() {
      updateModal();
      if (activeCard && overlay.matches && panel.classList.contains("is-open")) backdrop.classList.add("is-open");
    }

    cards.forEach(function (card) { card.addEventListener("click", onCardClick); });
    closeButton.addEventListener("click", onCloseClick);
    backdrop.addEventListener("click", onCloseClick);
    document.addEventListener("pointerdown", onOutsidePointer);
    handle.addEventListener("pointerdown", onHandleDown);
    handle.addEventListener("pointermove", onHandleMove);
    handle.addEventListener("pointerup", onHandleUp);
    handle.addEventListener("pointercancel", onHandleUp);
    handle.addEventListener("click", onHandleClick);
    document.addEventListener("keydown", onKeydown);
    overlay.addEventListener("change", onResize);

    return function () {
      removeProfileGlass();
      removeMessageGlass();
      if (previousOverflow !== null) document.body.style.overflow = previousOverflow;
      if (hideTimer) window.clearTimeout(hideTimer);
      if (frame) window.cancelAnimationFrame(frame);
      cards.forEach(function (card) { card.removeEventListener("click", onCardClick); });
      closeButton.removeEventListener("click", onCloseClick);
      backdrop.removeEventListener("click", onCloseClick);
      document.removeEventListener("pointerdown", onOutsidePointer);
      handle.removeEventListener("pointerdown", onHandleDown);
      handle.removeEventListener("pointermove", onHandleMove);
      handle.removeEventListener("pointerup", onHandleUp);
      handle.removeEventListener("pointercancel", onHandleUp);
      handle.removeEventListener("click", onHandleClick);
      document.removeEventListener("keydown", onKeydown);
      overlay.removeEventListener("change", onResize);
      page.classList.remove("is-about-panel-open");
    };
  }

  var cleanup = initializeAbout();
  window.__portfolioPageHooks = window.__portfolioPageHooks || {};
  window.__portfolioPageHooks.active = {
    cleanup: function () {
      if (cleanup) cleanup();
      cleanup = null;
    }
  };
}());
