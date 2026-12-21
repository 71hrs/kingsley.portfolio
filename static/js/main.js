(function () {
  "use strict";

  var SHARED_TAB_TITLE = "Yuhui Qi";
  // Keep navigational clicks alive for the same full duration as the
  // visible click-ray animation. The previous 420ms delay cut the 700ms ray
  // off halfway through only on links that triggered a page navigation.
  var CLICK_EFFECT_DURATION = 700;
  var CLICK_EFFECT_NAVIGATION_DELAY = CLICK_EFFECT_DURATION;
  var clickEffectController = null;

  var PORTFOLIO_FONT_TIMEOUT = 1200;

  function hasFreshNavigationIntent() {
    try {
      var target = new URL(window.location.href);
      var currentKey = target.pathname + target.search + target.hash;
      return window.sessionStorage.getItem("portfolio-navigation-intent") === currentKey;
    } catch (error) {
      return false;
    }
  }

  var isInternalNavigation = hasFreshNavigationIntent();
  var localSectionNavCleanup = null;

  function setupSharedTabTitle() {
    document.title = SHARED_TAB_TITLE;
  }

  function waitForPortfolioFonts() {
    var fonts = document.fonts;
    if (!fonts || !fonts.ready) return Promise.resolve();
    var timeout = new Promise(function (resolve) {
      window.setTimeout(resolve, PORTFOLIO_FONT_TIMEOUT);
    });

    return Promise.race([fonts.ready, timeout]);
  }

  function pageKeyFromUrl(url) {
    var pathname = new URL(url, window.location.href).pathname.replace(/\/+$/, "") || "/";
    if (pathname === "/" || /\/index(?:\.html)?$/.test(pathname)) return "index";
    if (/\/works(?:\.html)?$/.test(pathname)) return "works";
    if (/\/digital-design(?:\.html)?$/.test(pathname)) return "digital-design";
    if (/\/industrial-design(?:\.html)?$/.test(pathname)) return "industrial-design";
    if (/\/art-practice(?:\.html)?$/.test(pathname)) return "art-practice";
    if (/\/experimental-design(?:\.html)?$/.test(pathname)) return "art-practice";
    if (/\/about(?:\.html)?$/.test(pathname)) return "about";
    if (/\/manifesto(?:\.html)?$/.test(pathname)) return "manifesto";
    if (/\/work\/[^/]+\.html$/.test(pathname)) return "project";
    return null;
  }

  function primaryNavKeyFromUrl(url) {
    var target = new URL(url, window.location.href);
    var page = pageKeyFromUrl(target.href);
    var pathname = target.pathname;

    if (page === "works") return "product-design";
    if (page === "project") {
      if (/\/work\/valentino-beauty\.html$/.test(pathname)) return "digital-design";
      if (/\/work\/(?:chem-guard|glamhub)\.html$/.test(pathname)) return "industrial-design";
      if (/\/work\/(?:organisms-utopia|the-living-archive|the-underground-palace|wave)\.html$/.test(pathname)) return "art-practice";
      return "product-design";
    }
    return page;
  }

  function isWorkCategoryNavKey(key) {
    return key === "product-design"
      || key === "digital-design"
      || key === "industrial-design"
      || key === "art-practice";
  }

  var initialNavigationEntry = window.performance && window.performance.getEntriesByType
    ? window.performance.getEntriesByType("navigation")[0]
    : null;
  var skipPageEntry = pageKeyFromUrl(window.location.href) === "works"
    || isInternalNavigation
    || (initialNavigationEntry && initialNavigationEntry.type === "back_forward");

  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && !skipPageEntry) {
    document.documentElement.dataset.pageEntry = "pending";
  }

  function setupPageEntry() {
    var entry = document.querySelector("[data-page-entry]");
    var navigationEntry = window.performance && window.performance.getEntriesByType
      ? window.performance.getEntriesByType("navigation")[0]
      : null;
    var isHistoryTraversal = navigationEntry && navigationEntry.type === "back_forward";
    var isWorksPage = pageKeyFromUrl(window.location.href) === "works";
    if (!entry || window.matchMedia("(prefers-reduced-motion: reduce)").matches || isHistoryTraversal || isWorksPage) {
      document.documentElement.dataset.pageEntry = "ready";
      return;
    }

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        document.documentElement.dataset.pageEntry = "ready";
      });
    });
  }

  function setupShellNavigation() {
    // A file:// document cannot fetch its sibling HTML pages from the
    // browser without crossing the local-file security boundary. Let those
    // links use the browser's native navigation; the persistent shell route
    // is intentionally enabled only for HTTP(S), including localhost and
    // the hosted site.
    if (window.__portfolioShellNavigation || window.location.protocol === "file:") return;

    var activeRequest = null;
    var shellPages = ["index", "works", "digital-design", "industrial-design", "art-practice", "about", "manifesto"];

    function isShellPage(url) {
      return shellPages.indexOf(pageKeyFromUrl(url)) !== -1;
    }

    function getPageStyles(nextDocument, target) {
      var styles = Array.prototype.map.call(nextDocument.querySelectorAll('link[rel="stylesheet"]'), function (link) {
        return new URL(link.getAttribute("href"), target.href).href;
      });
      var loaded = Array.prototype.map.call(document.querySelectorAll('link[rel="stylesheet"]'), function (link) {
        return new URL(link.href, window.location.href).href;
      });
      return styles.filter(function (href, index) {
        return styles.indexOf(href) === index && loaded.indexOf(href) === -1;
      });
    }

    function loadStyles(nextDocument, target) {
      var styles = getPageStyles(nextDocument, target);
      return Promise.all(styles.map(function (href) {
        return new Promise(function (resolve) {
          var link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = href;
          link.onload = resolve;
          link.onerror = resolve;
          document.head.appendChild(link);
        });
      }));
    }

    function loadPageScripts(nextDocument, target) {
      var sources = Array.prototype.map.call(nextDocument.querySelectorAll("script[src]"), function (script) {
        return script.getAttribute("src");
      }).map(function (src) {
        return new URL(src, target.href).href;
      }).filter(function (src, index, allSources) {
        return allSources.indexOf(src) === index && /\/static\/js\/pages\/[^/]+\.js(?:\?|$)/.test(src);
      });
      return sources.reduce(function (loading, source) {
        return loading.then(function () {
          return new Promise(function (resolve) {
            var script = document.createElement("script");
            script.src = source;
            script.async = false;
            script.onload = resolve;
            script.onerror = resolve;
            document.body.appendChild(script);
          });
        });
      }, Promise.resolve());
    }

    function scrollToTarget(target) {
      window.requestAnimationFrame(function () {
        if (target.hash) {
          var destination = document.getElementById(decodeURIComponent(target.hash.slice(1)));
          if (destination) {
            destination.scrollIntoView({ behavior: "auto", block: "start" });
            return;
          }
        }
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      });
    }

    function renderPage(nextDocument, target, pushHistory) {
      var currentContent = document.querySelector(".portfolio-content");
      var nextContent = nextDocument.querySelector(".portfolio-content");
      if (!currentContent || !nextContent) {
        window.location.assign(target.href);
        return Promise.resolve();
      }

      var currentHook = window.__portfolioPageHooks && window.__portfolioPageHooks.active;
      if (currentHook && typeof currentHook.cleanup === "function") currentHook.cleanup();
      if (window.__portfolioPageHooks) window.__portfolioPageHooks.active = null;
      if (localSectionNavCleanup) {
        localSectionNavCleanup();
        localSectionNavCleanup = null;
      }

      function updateShell() {
        if (pushHistory) window.history.pushState({}, "", target.href);
        document.body.className = nextDocument.body.className || "";
        document.title = nextDocument.title || SHARED_TAB_TITLE;
        currentContent.replaceWith(document.importNode(nextContent, true));
        if (pageKeyFromUrl(target.href) === "manifesto") {
          var journalScene = document.querySelector(".manifesto-book-scene");
          var journalBook = document.querySelector(".manifesto-book");
          if (journalScene && journalBook) {
            journalBook.style.setProperty("--book-scale", journalScene.getBoundingClientRect().width / 1024);
          }
        }
        document.documentElement.dataset.pageEntry = "ready";
        document.documentElement.dataset.fonts = "ready";
        if (window.__portfolioRailSelection) window.__portfolioRailSelection.syncForUrl(target.href, false);
        setupPlaceholders();
        localSectionNavCleanup = setupLocalSectionNav() || null;
        scrollToTarget(target);
      }

      if (typeof document.startViewTransition === "function") {
        return document.startViewTransition(updateShell).finished.catch(function () {
          // A browser can reject a transition when the document is resized
          // or interrupted mid-navigation. The shell update already happened,
          // so keep the same-document route instead of falling back to a full
          // reload that would flash the persistent rail again.
        }).then(function () {
          return loadPageScripts(nextDocument, target);
        });
      }

      updateShell();
      return loadPageScripts(nextDocument, target);
    }

    function navigate(target, pushHistory) {
      if (activeRequest && typeof activeRequest.abort === "function") activeRequest.abort();
      activeRequest = typeof AbortController === "function" ? new AbortController() : null;
      var requestOptions = { headers: { Accept: "text/html" } };
      if (activeRequest) requestOptions.signal = activeRequest.signal;

      return fetch(target.href, requestOptions)
        .then(function (response) {
          if (!response.ok) throw new Error("Navigation request failed");
          return response.text();
        })
        .then(function (html) {
          var nextDocument = new DOMParser().parseFromString(html, "text/html");
          return loadStyles(nextDocument, target).then(function () {
            return renderPage(nextDocument, target, pushHistory);
          });
        })
        .catch(function (error) {
          if (error && error.name === "AbortError") return;
          window.location.assign(target.href);
        });
    }

    var navigationRequestId = 0;
    function handleClick(event) {
      if ((event.button != null && event.button !== 0) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      if (!link.closest(".rail-primary-nav") && !link.closest(".mobile-site-menu")) return;

      var target;
      try {
        target = new URL(link.href, window.location.href);
      } catch (error) {
        return;
      }
      if (target.origin !== window.location.origin || !isShellPage(target) || target.href === window.location.href) return;
      if (target.pathname === window.location.pathname && target.search === window.location.search) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      if (link.closest(".rail-primary-nav")
        && window.__portfolioRailSelection
        && typeof window.__portfolioRailSelection.select === "function") {
        window.__portfolioRailSelection.select(link, true, false);
      }
      var requestId = ++navigationRequestId;
      var startNavigation = function () {
        if (requestId !== navigationRequestId) return;
        navigate(target, true);
      };
      if (clickEffectController && typeof clickEffectController.waitForCompletion === "function") {
        clickEffectController.waitForCompletion().then(startNavigation);
      } else {
        startNavigation();
      }
    }

    document.addEventListener("click", handleClick, true);
    window.addEventListener("popstate", function () {
      var target = new URL(window.location.href);
      if (isShellPage(target)) navigate(target, false);
    });
    window.__portfolioShellNavigation = true;
  }

  function setupClickSound() {
    if (window.__portfolioClickSoundReady) return;
    window.__portfolioClickSoundReady = true;

    // Match the synthesis and gesture handling used by sasi.codes.
    var clickable = 'a, button, [role="button"], [role="link"], summary';
    var AudioContextClass = window.AudioContext || window.webkitAudioContext;
    var context = null;
    var tone = null;

    function getContext() {
      if (!AudioContextClass) return null;
      if (!context) context = new AudioContextClass();
      return context;
    }

    function getTone(ctx) {
      if (tone) return tone;
      var rate = ctx.sampleRate;
      tone = ctx.createBuffer(1, Math.floor(0.012 * rate), rate);
      var samples = tone.getChannelData(0);
      for (var i = 0; i < samples.length; i++) {
        var t = i / rate;
        samples[i] = Math.sin(2 * Math.PI * 1250 * t) * Math.exp(-1800 * t);
      }
      return tone;
    }

    function playTone(ctx) {
      var source = ctx.createBufferSource();
      source.buffer = getTone(ctx);
      var filterOne = ctx.createBiquadFilter();
      var filterTwo = ctx.createBiquadFilter();
      filterOne.type = filterTwo.type = "lowpass";
      filterOne.frequency.value = filterTwo.frequency.value = 1900;
      var gain = ctx.createGain();
      gain.gain.value = 0.25;
      source.connect(filterOne);
      filterOne.connect(filterTwo);
      filterTwo.connect(gain);
      gain.connect(ctx.destination);
      source.onended = function () {
        source.disconnect(); filterOne.disconnect(); filterTwo.disconnect(); gain.disconnect();
      };
      source.start();
    }

    function unlock() {
      try {
        var ctx = getContext();
        if (!ctx) return;
        getTone(ctx);
        if (ctx.state !== "running") ctx.resume().catch(function () {});
      } catch (error) {}
    }

    function play() {
      try {
        var ctx = getContext();
        if (!ctx) return;
        if (ctx.state !== "running") {
          ctx.resume().then(function () { playTone(ctx); }).catch(function () {});
        } else {
          playTone(ctx);
        }
      } catch (error) {}
    }

    document.addEventListener("click", function (event) {
      if (event.target && event.target.closest && event.target.closest(clickable)) play();
    }, true);
    var gestureOptions = { capture: true, passive: true };
    document.addEventListener("pointerdown", function (event) {
      if (event.pointerType === "mouse") unlock();
    }, gestureOptions);
    document.addEventListener("pointerup", function (event) {
      if (event.pointerType !== "mouse") unlock();
    }, gestureOptions);
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") unlock();
    }, gestureOptions);
  }

  function setupClickRays() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // This follows the downloaded Jackie Zhang / Framer Click Effects source:
    // wavy mode, 85px effect size, 3px stroke, 0.7s draw-and-fade timing.
    var duration = CLICK_EFFECT_DURATION / 1000;
    var effectSize = 42.5;
    var strokeWidth = 3;
    var rayAngles = [45, 90, 135, 180];
    var svgNamespace = "http://www.w3.org/2000/svg";
    var pendingNativeNavigation = 0;
    var lastClickTime = -Infinity;

    function createWavyPath(angle) {
      var radians = angle * Math.PI / 180;
      var center = effectSize / 2;
      var innerDistance = effectSize * 0.1;
      var outerDistance = effectSize * 0.5;
      var innerX = center + innerDistance * Math.cos(radians);
      var innerY = center - innerDistance * Math.sin(radians);
      var outerX = center + outerDistance * Math.cos(radians);
      var outerY = center - outerDistance * Math.sin(radians);
      var midpointX = (innerX + outerX) / 2;
      var midpointY = (innerY + outerY) / 2;
      var curveOffset = effectSize * 0.05;
      var controlX = midpointX + curveOffset * Math.cos(radians + Math.PI / 2);
      var controlY = midpointY - curveOffset * Math.sin(radians + Math.PI / 2);

      return "M " + innerX + " " + innerY + " Q " + controlX + " " + controlY + " " + midpointX + " " + midpointY + " T " + outerX + " " + outerY;
    }

    function showAt(clientX, clientY) {
      if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;

      var host = document.createElement("div");
      host.className = "portfolio-click-rays-host";
      host.setAttribute("aria-hidden", "true");
      host.style.left = clientX + "px";
      host.style.top = clientY + "px";

      var svg = document.createElementNS(svgNamespace, "svg");
      svg.classList.add("portfolio-click-rays");
      svg.setAttribute("aria-hidden", "true");

      rayAngles.forEach(function (angle) {
        var path = document.createElementNS(svgNamespace, "path");
        path.setAttribute("d", createWavyPath(angle));
        path.setAttribute("stroke", "#007aff");
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("fill", "none");
        path.classList.add("portfolio-click-ray");
        svg.appendChild(path);

        var pathLength = path.getTotalLength();
        path.style.setProperty("--portfolio-click-ray-length", pathLength + "px");
        path.style.strokeDasharray = "1px, " + pathLength + "px";
        path.style.strokeDashoffset = "0px";
        path.style.strokeWidth = strokeWidth + "px";
      });

      host.appendChild(svg);
      document.body.appendChild(host);
      window.setTimeout(function () { host.remove(); }, duration * 1000);
    }

    function handleClick(event) {
      if ((event.button != null && event.button !== 0) || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      lastClickTime = window.performance && typeof window.performance.now === "function"
        ? window.performance.now()
        : Date.now();
      showAt(event.clientX, event.clientY);
    }

    function now() {
      return window.performance && typeof window.performance.now === "function"
        ? window.performance.now()
        : Date.now();
    }

    clickEffectController = {
      getRemainingDuration: function () {
        return Math.max(0, CLICK_EFFECT_DURATION - (now() - lastClickTime));
      },
      waitForCompletion: function () {
        var remaining = this.getRemainingDuration();
        return remaining > 0
          ? new Promise(function (resolve) { window.setTimeout(resolve, remaining); })
          : Promise.resolve();
      }
    };

    var pendingCardNavigation = 0;
    function handleCaptureClick(event) {
      if (event.target && event.target.closest &&
          event.target.closest(".about-profile [data-about-card], .is-profile-panel [data-about-close], .is-profile-panel [data-about-handle]")) return;
      // Run the click feedback in the capture phase, before navigation owns
      // the event. Every physical click gets exactly one visual response;
      // navigation no longer stores it for a second replay on the next page.
      handleClick(event);
    }

    function handleDocumentClick(event) {
      var navigationLink = event.target && event.target.closest ? event.target.closest("a[href]") : null;
      var link = event.target && event.target.closest ? event.target.closest("a.works-card[href]") : null;
      var isModifiedClick = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
      var isCardNavigation = link
        && link.getAttribute("aria-disabled") !== "true"
        && link.target !== "_blank"
        && !link.hasAttribute("download")
        && !isModifiedClick;

      if (isCardNavigation) {
        var target = new URL(link.href, window.location.href);
        if (target.origin === window.location.origin && target.href !== window.location.href && target.hash === "") {
          event.preventDefault();
          if (pendingCardNavigation) window.clearTimeout(pendingCardNavigation);
          pendingCardNavigation = window.setTimeout(function () {
            pendingCardNavigation = 0;
            window.location.assign(target.href);
          }, clickEffectController.getRemainingDuration());
          return;
        }
      }

      if (!navigationLink || isModifiedClick || navigationLink.target === "_blank" || navigationLink.hasAttribute("download")) return;

      var navigationTarget;
      try {
        navigationTarget = new URL(navigationLink.href, window.location.href);
      } catch (error) {
        return;
      }

      var isFullPageNavigation = navigationTarget.origin === window.location.origin
        && (navigationTarget.pathname !== window.location.pathname
          || navigationTarget.search !== window.location.search);
      var isDesktopRailNavigation = navigationLink.closest(".rail-primary-nav");
      var isShellNavigation = window.__portfolioShellNavigation
        && (navigationLink.closest(".rail-primary-nav") || navigationLink.closest(".mobile-site-menu"));

      // Desktop rail links are owned by setupRailSelection, and HTTP(S) shell
      // links are owned by setupShellNavigation. All other same-origin page
      // links still need the same full-duration delay when native navigation
      // is unavoidable (for example file:// previews and the rail brand).
      if (isFullPageNavigation && !isDesktopRailNavigation && !isShellNavigation) {
        event.preventDefault();
        if (pendingNativeNavigation) window.clearTimeout(pendingNativeNavigation);
        pendingNativeNavigation = window.setTimeout(function () {
          pendingNativeNavigation = 0;
          window.location.assign(navigationTarget.href);
        }, clickEffectController.getRemainingDuration());
      }
    }

    document.addEventListener("click", handleCaptureClick, true);
    document.addEventListener("click", handleDocumentClick);
  }

  function setupMobileNavigation() {
    var rail = document.querySelector(".portfolio-rail");
    var railLinks = rail ? Array.prototype.slice.call(rail.querySelectorAll("[data-primary-nav-link]")) : [];
    var brand = rail ? rail.querySelector(".rail-brand") : null;
    if (!rail || !railLinks.length || !brand || document.querySelector(".mobile-site-header")) return;

    var header = document.createElement("header");
    header.className = "mobile-site-header";
    header.innerHTML = '<div class="mobile-site-header-inner"><a class="mobile-site-brand" href="' + brand.getAttribute("href") + '" aria-label="Yuhui Qi home"><img src="' + brand.querySelector("img").getAttribute("src") + '" alt=""></a><button class="mobile-menu-toggle" type="button" aria-expanded="false" aria-controls="mobile-site-menu" aria-label="Open navigation"><span></span><span></span></button></div><nav class="mobile-site-menu" id="mobile-site-menu" aria-label="Primary navigation"></nav>';
    var menu = header.querySelector(".mobile-site-menu");
    var toggle = header.querySelector(".mobile-menu-toggle");

    railLinks.forEach(function (link) {
      var item = document.createElement("a");
      item.className = "mobile-site-menu-link";
      if (link.getAttribute("data-primary-nav-level") === "secondary") {
        item.classList.add("mobile-site-menu-link--secondary");
      }
      item.setAttribute("data-primary-nav-key", link.getAttribute("data-primary-nav-key"));
      item.href = link.getAttribute("href");
      item.textContent = link.querySelector(".rail-project-name").textContent.trim();
      if (link.getAttribute("aria-current") === "page") item.setAttribute("aria-current", "page");
      menu.appendChild(item);
    });

    function closeMenu() {
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open navigation");
      menu.setAttribute("aria-hidden", "true");
      menu.inert = true;
      menu.classList.remove("is-open");
    }

    window.__portfolioCloseMobileNavigation = closeMenu;

    toggle.addEventListener("click", function () {
      var open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
      menu.setAttribute("aria-hidden", String(!open));
      menu.inert = !open;
      menu.classList.toggle("is-open", open);
    });

    menu.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeMenu);
    });

    document.addEventListener("click", function (event) {
      if (!header.contains(event.target)) closeMenu();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeMenu();
    });

    closeMenu();
    document.body.prepend(header);
  }

  function setupPrimaryNavigation() {
    var nav = document.querySelector(".rail-primary-nav");
    if (!nav) return;

    var pathname = window.location.pathname;
    var activePage = primaryNavKeyFromUrl(window.location.href);
    var isProjectPage = /\/work\/[^/]+\.html$/.test(pathname);

    var prefix = isProjectPage ? "../" : "";
    var worksFamily = ["product-design", "digital-design", "industrial-design", "art-practice"].indexOf(activePage) !== -1;
    function arrowMarkup() {
      return '<span class="rail-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg></span>';
    }

    function linkMarkup(item, level, extraClass, forceCurrent) {
      var current = forceCurrent || item.key === activePage ? ' aria-current="page"' : "";
      var levelAttribute = level ? ' data-primary-nav-level="' + level + '"' : "";
      return '<a class="rail-project-link ' + (extraClass || "") + '" data-primary-nav-link data-primary-nav-key="' + item.key + '"' + levelAttribute + ' href="' + item.href + '"' + current + '><span class="rail-project-name">' + item.label + '</span>' + arrowMarkup() + '</a>';
    }

    var overview = { key: "index", label: "Overview", href: prefix + "index.html" };
    var works = { key: "works", label: "Works", href: prefix + "works.html" };
    var categories = [
      // Product Design opens at the page top. Keeping #featured on this
      // cross-page link lets the browser perform a native fragment jump
      // before our fresh-navigation reset, which creates a visible second
      // vertical adjustment. The local section nav still owns #featured.
      { key: "product-design", label: "Product Design", href: prefix + "works.html" },
      { key: "digital-design", label: "Digital Design", href: prefix + "digital-design.html#all-works" },
      { key: "industrial-design", label: "Industrial Design", href: prefix + "industrial-design.html#all-works" },
      { key: "art-practice", label: "Art Practice", href: prefix + "art-practice.html#all-works" }
    ];
    var about = { key: "about", label: "About", href: prefix + "about.html" };
    var manifesto = { key: "manifesto", label: "Playground", href: prefix + "manifesto.html" };

    nav.innerHTML = '<li>' + linkMarkup(overview, "primary") + '</li>'
      + '<li class="rail-nav-group">'
      + '<div class="rail-nav-group-row">' + linkMarkup(works, "primary", "rail-group-link", worksFamily)
      + '</div>'
      + '<ul class="rail-subnav" id="rail-works-subnav">'
      + categories.map(function (item) { return '<li>' + linkMarkup(item, "secondary", "rail-subnav-link") + '</li>'; }).join("")
      + '</ul></li>'
      + '<li>' + linkMarkup(manifesto, "primary") + '</li>'
      + '<li>' + linkMarkup(about, "primary") + '</li>';
  }

  function setupRailFooter() {
    var railBottom = document.querySelector(".rail-bottom");
    if (!railBottom) return;

    railBottom.innerHTML = '<div class="rail-footer-divider" aria-hidden="true"></div><div class="rail-footer-meta"><p class="rail-copyright">© 2026 Yuhui Qi</p></div>';
  }

  function setupPlaceholders() {
    document.querySelectorAll("[data-placeholder]").forEach(function (link) {
      link.addEventListener("click", function (event) {
        var destination = document.querySelector(link.getAttribute("href"));
        if (!destination) return;
        event.preventDefault();
        destination.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  function setupLocalSectionNav() {
    var nav = document.querySelector("[data-local-nav]");
    var candidates = nav ? Array.prototype.slice.call(nav.querySelectorAll("a[href^='#']")) : [];
    var items = candidates.map(function (link) {
      var id = link.getAttribute("href").slice(1);
      return { link: link, section: id ? document.getElementById(id) : null };
    }).filter(function (item) { return item.section; });
    if (!nav || !items.length) return;

    var links = items.map(function (item) { return item.link; });
    var sections = items.map(function (item) { return item.section; });
    var pageEntry = document.querySelector("main[data-page-entry], article[data-page-entry]");
    var basePageEntryPaddingBottom = pageEntry ? parseFloat(window.getComputedStyle(pageEntry).paddingBottom) || 0 : 0;

    var indicator = nav.querySelector(".page-local-nav-indicator");
    if (!indicator) {
      indicator = document.createElement("span");
      indicator.className = "page-local-nav-indicator";
      indicator.setAttribute("aria-hidden", "true");
      nav.appendChild(indicator);
    }

    var activeLink = links.find(function (link) {
      return link.getAttribute("href") === window.location.hash;
    }) || links.find(function (link) {
      return link.classList.contains("is-active");
    }) || links[0];
    var pendingNavigation = null;
    var pendingReleaseTimer = 0;
    var scrollFrameRequested = false;
    var destroyed = false;

    function positionIndicator(link, animate) {
      if (!link) return;
      var navRect = nav.getBoundingClientRect();
      var linkRect = link.getBoundingClientRect();
      var left = linkRect.left - navRect.left - nav.clientLeft + nav.scrollLeft;
      var top = linkRect.top - navRect.top - nav.clientTop + nav.scrollTop;
      if (!animate) indicator.classList.add("is-prepared");
      indicator.style.width = linkRect.width + "px";
      indicator.style.height = linkRect.height + "px";
      indicator.style.transform = "translate3d(" + left + "px, " + top + "px, 0)";
      if (!animate) {
        requestAnimationFrame(function () { indicator.classList.remove("is-prepared"); });
      }
    }

    function setActive(link, animate, force) {
      if (!link) return;
      var changed = activeLink !== link;
      if (!changed && !force) return;
      activeLink = link;
      links.forEach(function (item) {
        item.classList.toggle("is-active", item === link);
      });
      positionIndicator(link, animate && changed);
    }

    setActive(activeLink, false, true);

    function getLocalNavTitleGap() {
      var rootStyles = window.getComputedStyle(document.documentElement);
      var gapValue = rootStyles.getPropertyValue("--local-nav-title-gap").trim();
      var rootFontSize = parseFloat(rootStyles.fontSize) || 16;
      var titleGap = parseFloat(gapValue) || 40;
      if (gapValue.indexOf("rem") !== -1) titleGap *= rootFontSize;
      return titleGap;
    }

    function getSectionAnchor(section) {
      return section.querySelector("[data-local-section-title]") || section;
    }

    function getSectionActivationLine() {
      return nav.getBoundingClientRect().bottom + getLocalNavTitleGap();
    }

    function findActiveLink() {
      var activationLine = getSectionActivationLine();
      var current = links[0];
      sections.forEach(function (section, index) {
        if (getSectionAnchor(section).getBoundingClientRect().top <= activationLine) {
          current = links[index];
        }
      });

      return current;
    }

    function updateFromScroll() {
      if (scrollFrameRequested) return;
      scrollFrameRequested = true;
      requestAnimationFrame(function () {
        if (destroyed) return;
        scrollFrameRequested = false;
        if (pendingNavigation) {
          setActive(pendingNavigation.link, false);
          return;
        }
        setActive(findActiveLink(), true);
      });
    }

    function clearPendingNavigation() {
      pendingNavigation = null;
      window.clearTimeout(pendingReleaseTimer);
      pendingReleaseTimer = 0;
    }

    function getSectionTargetY(section) {
      var title = getSectionAnchor(section);
      var targetTop = getSectionActivationLine();
      var targetY = window.scrollY + title.getBoundingClientRect().top - targetTop;
      // Scroll to the next pixel so sub-pixel layout rounding cannot leave
      // the title just below the active threshold after a navigation click.
      return Math.max(0, Math.ceil(targetY));
    }

    function ensureLastSectionReachable() {
      if (!pageEntry) return;

      // The final section must be able to reach the same activation line as
      // every other section. Without enough document height, the browser
      // clamps the scroll position first and the previous section remains
      // active even though the final link was clicked.
      if (!nav.getClientRects().length) {
        pageEntry.style.paddingBottom = basePageEntryPaddingBottom + "px";
        return;
      }

      pageEntry.style.paddingBottom = basePageEntryPaddingBottom + "px";
      var targetY = getSectionTargetY(sections[sections.length - 1]);
      var maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      var shortfall = targetY - maxScrollY;
      if (shortfall > 0) {
        pageEntry.style.paddingBottom = (basePageEntryPaddingBottom + Math.ceil(shortfall) + 1) + "px";
      }
    }

    function finishPendingNavigation(force) {
      if (!pendingNavigation) return;
      var distance = Math.abs(window.scrollY - pendingNavigation.targetY);
      var destination = getSectionAnchor(sections[pendingNavigation.index]);
      var targetReached = distance <= 0.5 && destination.getBoundingClientRect().top <= getSectionActivationLine();
      // Keep the requested item locked until the smooth scroll is actually
      // at its target. Releasing it 16px early lets scroll detection briefly
      // promote the previous section, which creates a visible bounce.
      if (!force && !targetReached) return;
      var completedLink = pendingNavigation.link;
      clearPendingNavigation();
      setActive(completedLink, false, true);
      updateFromScroll();
    }

    function startNavigation(index, updateHistory) {
      var section = sections[index];
      var link = links[index];
      if (!section || !link) return;

      clearPendingNavigation();
      pendingNavigation = {
        index: index,
        link: link,
        targetY: getSectionTargetY(section)
      };
      setActive(link, true, true);
      if (updateHistory) window.history.pushState(null, "", link.getAttribute("href"));

      window.scrollTo({
        top: pendingNavigation.targetY,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
      });

      pendingReleaseTimer = window.setTimeout(function () {
        finishPendingNavigation(true);
      }, 2400);
    }

    var clickHandlers = [];
    links.forEach(function (link, index) {
      var handleClick = function (event) {
        if ((event.button != null && event.button !== 0) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        startNavigation(index, true);
      };
      clickHandlers.push({ link: link, handler: handleClick });
      link.addEventListener("click", handleClick);
    });

    var handleScroll = function () {
      if (pendingNavigation) finishPendingNavigation(false);
      updateFromScroll();
    };
    var handleResize = function () {
      ensureLastSectionReachable();
      if (pendingNavigation) pendingNavigation.targetY = getSectionTargetY(sections[pendingNavigation.index]);
      positionIndicator(activeLink, false);
      updateFromScroll();
    };
    var handleScrollEnd = function () { finishPendingNavigation(false); };
    var handleHashChange = function () {
      var index = links.findIndex(function (link) { return link.getAttribute("href") === window.location.hash; });
      if (index === -1) return;
      startNavigation(index, false);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleResize, { passive: true });
    window.addEventListener("scrollend", handleScrollEnd, { passive: true });
    window.addEventListener("hashchange", handleHashChange, { passive: true });
    ensureLastSectionReachable();
    window.addEventListener("load", ensureLastSectionReachable, { passive: true });
    updateFromScroll();

    return function () {
      destroyed = true;
      clearPendingNavigation();
      clickHandlers.forEach(function (item) { item.link.removeEventListener("click", item.handler); });
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scrollend", handleScrollEnd);
      window.removeEventListener("hashchange", handleHashChange);
      window.removeEventListener("load", ensureLastSectionReachable);
    };
  }

  function setupRailSelection() {
    var nav = document.querySelector(".rail-primary-nav");
    var links = nav ? Array.prototype.slice.call(nav.querySelectorAll("[data-primary-nav-link]")) : [];
    if (!nav || !links.length) return;

    var indicator = nav.querySelector(".rail-project-indicator");
    if (!indicator) {
      indicator = document.createElement("span");
      indicator.className = "rail-project-indicator";
      indicator.setAttribute("aria-hidden", "true");
      nav.appendChild(indicator);
    }

    var selectedLink = links.find(function (link) {
      return link.classList.contains("rail-group-link") && link.getAttribute("aria-current") === "page";
    }) || links.find(function (link) {
      return link.getAttribute("aria-current") === "page";
    }) || links[0];
    var pendingNavigationTimer = 0;

    function positionIndicator(link, animate) {
      if (!link) return;
      var navRect = nav.getBoundingClientRect();
      var linkRect = link.getBoundingClientRect();
      var left = linkRect.left - navRect.left - nav.clientLeft + nav.scrollLeft;
      var top = linkRect.top - navRect.top - nav.clientTop + nav.scrollTop;
      if (!animate) indicator.classList.add("is-prepared");
      indicator.style.width = linkRect.width + "px";
      indicator.style.height = linkRect.height + "px";
      indicator.style.transform = "translate3d(" + left + "px, " + top + "px, 0)";
      if (!animate) {
        requestAnimationFrame(function () { indicator.classList.remove("is-prepared"); });
      }
    }

    function selectLink(link, animate, updateSecondarySelection) {
      if (!link) return;
      var isSecondary = link.getAttribute("data-primary-nav-level") === "secondary";
      var visualLink = isSecondary ? nav.querySelector(".rail-group-link") : link;
      var indicatorTargetChanged = selectedLink !== visualLink;
      var shouldUpdateSecondarySelection = updateSecondarySelection !== false;
      links.forEach(function (item) {
        if (item === visualLink || (isSecondary && shouldUpdateSecondarySelection && item === link)) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
      });
      selectedLink = visualLink;
      if (indicatorTargetChanged || animate !== false) positionIndicator(selectedLink, animate !== false);
    }

    function drawCategoryUnderline(link) {
      if (!link || !link.classList.contains("rail-subnav-link")) return;
      var name = link.querySelector(".rail-project-name");
      if (!name) return;

      // Selection and drawing are separate states: aria-current describes
      // which category is active, while this class starts the visual stroke.
      if (link._underlineDrawingTimer) window.clearTimeout(link._underlineDrawingTimer);
      link.classList.remove("is-underline-drawing");
      void name.offsetWidth;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      link.classList.add("is-underline-drawing");
      link._underlineDrawingTimer = window.setTimeout(function () {
        link._underlineDrawingTimer = 0;
        link.classList.remove("is-underline-drawing");
      }, 1000);
    }

    function syncForUrl(url, animate) {
      var page = primaryNavKeyFromUrl(url);
      var link = links.find(function (item) { return item.getAttribute("data-primary-nav-key") === page; });
      if (link) {
        selectLink(link, animate !== false);
        if (isWorkCategoryNavKey(page)) drawCategoryUnderline(link);
      }
      document.querySelectorAll(".mobile-site-menu a").forEach(function (item) {
        item.toggleAttribute("aria-current", item.getAttribute("data-primary-nav-key") === page);
      });
    }

    function handleRailNavigation(event) {
      if ((event.button != null && event.button !== 0) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var link = event.currentTarget;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;

      var target;
      try {
        target = new URL(link.href, window.location.href);
      } catch (error) {
        return;
      }
      if (target.origin !== window.location.origin || target.href === window.location.href) return;
      if (target.pathname === window.location.pathname && target.search === window.location.search) return;

      event.preventDefault();
      if (pendingNavigationTimer) window.clearTimeout(pendingNavigationTimer);
      var previousSelectedLink = selectedLink;
      // Keep the source page's primary indicator moving, but let the
      // destination page be the only place where the secondary underline
      // is drawn. This prevents a source+destination double animation.
      var targetVisualLink = link.getAttribute("data-primary-nav-level") === "secondary"
        ? nav.querySelector(".rail-group-link")
        : link;
      var indicatorNeedsToMove = previousSelectedLink !== targetVisualLink;
      selectLink(link, indicatorNeedsToMove, false);

      try {
        window.sessionStorage.setItem("portfolio-rail-source-animated", "1");
      } catch (error) {
        // The destination page keeps its existing fallback animation.
      }

      var delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : Math.max(
          parseFloat(getComputedStyle(indicator).transitionDuration) * 1000 || 320,
          clickEffectController && typeof clickEffectController.getRemainingDuration === "function"
            ? clickEffectController.getRemainingDuration()
            : CLICK_EFFECT_NAVIGATION_DELAY
        );
      pendingNavigationTimer = window.setTimeout(function () {
        pendingNavigationTimer = 0;
        window.location.assign(target.href);
      }, delay);
    }

    links.forEach(function (link) {
      link.addEventListener("click", handleRailNavigation);
    });

    window.__portfolioRailSelection = {
      select: selectLink,
      syncForUrl: syncForUrl
    };

    var railTransition = null;
    var sourceAnimationCompleted = false;
    var underlinePersistPage = null;
    try {
      railTransition = window.sessionStorage.getItem("portfolio-rail-transition");
      if (railTransition) window.sessionStorage.removeItem("portfolio-rail-transition");
      sourceAnimationCompleted = window.sessionStorage.getItem("portfolio-rail-source-animated") === "1";
      if (sourceAnimationCompleted) window.sessionStorage.removeItem("portfolio-rail-source-animated");
      underlinePersistPage = window.sessionStorage.getItem("portfolio-rail-underline-persist");
      if (underlinePersistPage) window.sessionStorage.removeItem("portfolio-rail-underline-persist");
    } catch (error) {
      railTransition = null;
      sourceAnimationCompleted = false;
      underlinePersistPage = null;
    }

    var currentPage = primaryNavKeyFromUrl(window.location.href);
    var shouldDrawInitialUnderline = underlinePersistPage !== currentPage
      && isWorkCategoryNavKey(currentPage);
    var transitionParts = railTransition ? railTransition.split(">") : [];
    var originPage = transitionParts[0];
    var transitionTarget = transitionParts[1];
    var originLink = originPage && transitionTarget === currentPage
      ? links.find(function (link) {
        var page = link.getAttribute("data-primary-nav-key");
        return page === originPage;
      })
      : null;

    if (originLink && originLink !== selectedLink && !sourceAnimationCompleted) {
      positionIndicator(originLink, false);
      requestAnimationFrame(function () {
        positionIndicator(selectedLink, true);
      });
    } else {
      positionIndicator(selectedLink, false);
    }

    if (shouldDrawInitialUnderline) {
      var activeCategoryLink = links.find(function (link) {
        return link.classList.contains("rail-subnav-link")
          && link.getAttribute("data-primary-nav-key") === currentPage;
      });
      drawCategoryUnderline(activeCategoryLink);
    }

    // Primary rail links use native document navigation. The destination page
    // receives the source-animation marker so it does not replay the same
    // indicator movement after the document has loaded.
    window.addEventListener("resize", function () { positionIndicator(selectedLink, false); }, { passive: true });
  }


  function setupInternalNavigation() {
    if ("scrollRestoration" in window.history) {
      // Let the browser restore Back/Forward positions, including BFCache
      // entries. The custom logic below is only a fallback for a document
      // navigation where the browser has not restored a saved position.
      window.history.scrollRestoration = "auto";
    }

    var scrollStateKey = "portfolioScrollY";
    var scrollMemoryPrefix = "portfolio-scroll:";

    function getScrollMemoryKey() {
      return scrollMemoryPrefix + window.location.pathname + window.location.search + window.location.hash;
    }

    function getUrlKey(url) {
      var target = new URL(url, window.location.href);
      return target.pathname + target.search + target.hash;
    }

    function saveScrollPosition() {
      var top = Math.max(0, Math.round(window.scrollY));

      try {
        window.sessionStorage.setItem(getScrollMemoryKey(), String(top));
      } catch (error) {
        // The history entry below still provides restoration when storage is unavailable.
      }

      try {
        var currentState = window.history.state;
        var nextState = currentState && typeof currentState === "object"
          ? Object.assign({}, currentState)
          : {};
        if (nextState[scrollStateKey] === top) return;
        nextState[scrollStateKey] = top;
        window.history.replaceState(nextState, "", window.location.href);
      } catch (error) {
        // Scroll restoration remains best-effort when history is unavailable.
      }
    }

    function readScrollPosition() {
      // A history entry is more precise than a URL key when the same page is
      // opened more than once in a session.
      try {
        var state = window.history.state;
        var historyValue = state && typeof state === "object"
          ? Number(state[scrollStateKey])
          : NaN;
        if (Number.isFinite(historyValue)) return Math.max(0, historyValue);
      } catch (error) {
        // Fall through to the session memory below.
      }

      try {
        var stored = Number(window.sessionStorage.getItem(getScrollMemoryKey()));
        if (Number.isFinite(stored)) return Math.max(0, stored);
      } catch (error) {
        // Fall through to the history entry below.
      }

      return null;
    }

    function clearScrollMemory() {
      try {
        window.sessionStorage.removeItem(getScrollMemoryKey());
      } catch (error) {
        // A new navigation still starts at the top when storage is unavailable.
      }
    }

    function markFreshNavigation(event) {
      if ((event.button != null && event.button !== 0) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;

      var target;
      try {
        target = new URL(link.href, window.location.href);
      } catch (error) {
        return;
      }
      if (target.origin !== window.location.origin || getUrlKey(target.href) === getUrlKey(window.location.href)) return;

      var originPage = pageKeyFromUrl(window.location.href);
      var targetPage = pageKeyFromUrl(target.href);
      var originNavPage = primaryNavKeyFromUrl(window.location.href);
      var targetNavPage = primaryNavKeyFromUrl(target.href);
      if (originPage === "project" && targetPage === "works") {
        // Works is the semantic return destination for every project page.
        // Preserve the gallery's saved position instead of treating it as a
        // fresh visit to Works. This is intentionally route-based rather than
        // project- or device-specific.
        try {
          window.sessionStorage.removeItem("portfolio-navigation-intent");
        } catch (error) {
          // Native navigation still proceeds when storage is unavailable.
        }
        return;
      }

      try {
        window.sessionStorage.setItem("portfolio-navigation-intent", getUrlKey(target.href));
        window.sessionStorage.removeItem(scrollMemoryPrefix + getUrlKey(target.href));
        if (targetPage === "project"
          && originPage !== "project"
          && isWorkCategoryNavKey(originNavPage)
          && originNavPage === targetNavPage) {
          window.sessionStorage.setItem("portfolio-rail-underline-persist", targetNavPage);
        } else {
          window.sessionStorage.removeItem("portfolio-rail-underline-persist");
        }
        if (originPage === "project") originPage = "works";
        if (targetPage === "project") targetPage = "works";
        if (originNavPage && targetNavPage && originNavPage !== targetNavPage) {
          window.sessionStorage.setItem("portfolio-rail-transition", originNavPage + ">" + targetNavPage);
        }
      } catch (error) {
        // Native navigation still proceeds when storage is unavailable.
      }
    }

    function consumeFreshNavigationIntent() {
      try {
        var intent = window.sessionStorage.getItem("portfolio-navigation-intent");
        if (intent !== getUrlKey(window.location.href)) return false;
        window.sessionStorage.removeItem("portfolio-navigation-intent");
        clearScrollMemory();
        return true;
      } catch (error) {
        return false;
      }
    }

    var freshNavigation = consumeFreshNavigationIntent();
    var navigationEntry = window.performance && window.performance.getEntriesByType
      ? window.performance.getEntriesByType("navigation")[0]
      : null;
    var isHistoryTraversal = navigationEntry && navigationEntry.type === "back_forward";
    var scrollSavingReady = false;
    var pageShowHandled = false;
    var userScrollIntent = false;

    function restoreScrollPosition(top) {
      var maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      var target = Math.min(Math.max(0, top), maxScroll);
      var previousBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo({ top: target, left: 0, behavior: "auto" });
      document.documentElement.style.scrollBehavior = previousBehavior;
    }

    function waitForStableLayout(onStable) {
      var imageReady = Array.prototype.map.call(document.images, function (image) {
        if (image.complete) {
          return image.decode ? image.decode().catch(function () {}) : Promise.resolve();
        }
        if (image.loading === "lazy") return Promise.resolve();
        return new Promise(function (resolve) {
          image.addEventListener("load", resolve, { once: true });
          image.addEventListener("error", resolve, { once: true });
          window.setTimeout(resolve, 1200);
        });
      });
      var fontReady = document.fonts && document.fonts.ready
        ? document.fonts.ready
        : Promise.resolve();

      Promise.race([
        Promise.all([Promise.all(imageReady), fontReady]),
        new Promise(function (resolve) { window.setTimeout(resolve, 1200); })
      ]).then(function () {
        var lastHeight = -1;
        var stableFrames = 0;
        var startedAt = window.performance && window.performance.now
          ? window.performance.now()
          : Date.now();

        function checkHeight() {
          var height = document.documentElement.scrollHeight;
          stableFrames = height === lastHeight ? stableFrames + 1 : 0;
          lastHeight = height;
          var now = window.performance && window.performance.now
            ? window.performance.now()
            : Date.now();
          if (stableFrames >= 4 || now - startedAt >= 1600) {
            onStable();
            return;
          }
          window.requestAnimationFrame(checkHeight);
        }

        window.requestAnimationFrame(checkHeight);
      });
    }

    function handlePageShow(event) {
      if (pageShowHandled) return;
      pageShowHandled = true;

      // A persisted page already contains the browser's exact scroll state.
      // Do not overwrite it with a URL-based fallback.
      if (event && event.persisted) {
        scrollSavingReady = true;
        return;
      }

      var remembered = readScrollPosition();
      waitForStableLayout(function () {
        // Never take control back from someone who started scrolling while
        // images, fonts, or embeds were still settling.
        if (userScrollIntent) {
          scrollSavingReady = true;
          return;
        }
        if (freshNavigation) {
          restoreScrollPosition(0);
        } else if (!isHistoryTraversal && remembered != null) {
          restoreScrollPosition(remembered);
        } else if (isHistoryTraversal && remembered != null && window.scrollY <= 1) {
          // Native restoration is preferred. This only runs when a full
          // document traversal returned at the top despite saved state.
          restoreScrollPosition(remembered);
        }
        scrollSavingReady = true;
      });
    }

    function markUserScrollIntent(event) {
      if (event.type === "keydown") {
        var scrollKeys = ["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "];
        if (scrollKeys.indexOf(event.key) === -1) return;
      }
      userScrollIntent = true;
    }

    if (freshNavigation) {
      clearScrollMemory();
      saveScrollPosition();
    }

    var saveFrame = 0;
    function queueScrollSave() {
      if (!scrollSavingReady) return;
      if (saveFrame) return;
      saveFrame = window.requestAnimationFrame(function () {
        saveFrame = 0;
        saveScrollPosition();
      });
    }

    window.addEventListener("scroll", queueScrollSave, { passive: true });
    window.addEventListener("wheel", markUserScrollIntent, { passive: true, capture: true });
    window.addEventListener("touchstart", markUserScrollIntent, { passive: true, capture: true });
    window.addEventListener("pointerdown", markUserScrollIntent, { passive: true, capture: true });
    document.addEventListener("keydown", markUserScrollIntent, true);
    document.addEventListener("click", markFreshNavigation, true);
    window.addEventListener("pagehide", saveScrollPosition, { passive: true });
    window.addEventListener("beforeunload", saveScrollPosition);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") saveScrollPosition();
    });
    window.addEventListener("pageshow", handlePageShow, { passive: true });
    if (document.readyState === "complete") {
      handlePageShow();
    }
  }

  function initializeSharedRuntime() {
    setupSharedTabTitle();
    setupClickSound();
    setupClickRays();
    setupRailFooter();
    setupPrimaryNavigation();
    setupShellNavigation();
    setupMobileNavigation();
    setupPlaceholders();
    localSectionNavCleanup = setupLocalSectionNav() || null;
    setupRailSelection();
    setupInternalNavigation();

    waitForPortfolioFonts().then(function () {
      document.documentElement.dataset.fonts = "ready";
      setupPageEntry();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeSharedRuntime, { once: true });
  } else {
    initializeSharedRuntime();
  }
}());
