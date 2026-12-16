(function () {
  "use strict";

  function initializeAbout() {
    var page = document.querySelector(".about-page");
    var panel = document.querySelector("[data-about-panel]");
    if (!page || !panel) return;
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
      panel.classList.toggle("is-category-panel", key !== "profile");
      var panelDetails = {
        profile: { subtitle: "Product designer", isProfile: true },
        awards: { subtitle: "awards.yuhuiqi.design" },
        exhibitions: { subtitle: "exhibitions.yuhuiqi.design" },
        press: { subtitle: "press.yuhuiqi.design" },
        jury: { subtitle: "jury.yuhuiqi.design" }
      }[key];
      panel.querySelector(".about-panel-kicker").textContent = panelDetails ? panelDetails.subtitle : "";
      panelIcon.replaceChildren();
      panelIcon.classList.remove("is-placeholder");
      if (panelDetails && panelDetails.isProfile) {
        var avatar = document.querySelector(".about-profile-avatar img");
        if (avatar) {
          var panelAvatar = avatar.cloneNode();
          panelAvatar.removeAttribute("width");
          panelAvatar.removeAttribute("height");
          panelIcon.appendChild(panelAvatar);
        }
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
