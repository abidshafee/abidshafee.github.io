(function () {
  "use strict";

  var root = document.documentElement;
  var body = document.body;
  root.classList.add("js-ready");
  var themeToggle = document.getElementById("themeToggle");
  var themeIcon = themeToggle.querySelector(".theme-icon");
  var themeColor = document.querySelector('meta[name="theme-color"]');

  function applyTheme(theme, persist) {
    root.setAttribute("data-theme", theme);
    themeToggle.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
    themeIcon.textContent = theme === "dark" ? "☀" : "☾";
    themeColor.setAttribute("content", theme === "dark" ? "#1b1714" : "#f8f7f3");
    if (persist) {
      try {
        window.localStorage.setItem("portfolio-theme", theme);
      } catch (error) {
        return;
      }
    }
  }

  applyTheme(root.getAttribute("data-theme") === "dark" ? "dark" : "light", false);
  themeToggle.addEventListener("click", function () {
    applyTheme(root.getAttribute("data-theme") === "dark" ? "light" : "dark", true);
  });
  window.addEventListener("storage", function (event) {
    if (event.key === "portfolio-theme" && (event.newValue === "light" || event.newValue === "dark")) {
      applyTheme(event.newValue, false);
    }
  });

  var menuToggle = document.getElementById("menuToggle");
  var primaryNav = document.getElementById("primaryNav");
  var chatWidget = document.getElementById("chatWidget");
  var chatPanel = document.getElementById("chatPanel");
  var chatToggle = document.getElementById("chatToggle");

  function closeMenu(returnFocus) {
    primaryNav.classList.remove("is-open");
    body.classList.remove("menu-open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open menu");
    if (returnFocus) {
      menuToggle.focus();
    }
  }

  function closeChat(returnFocus) {
    chatPanel.hidden = true;
    chatToggle.setAttribute("aria-expanded", "false");
    chatToggle.setAttribute("aria-label", "Open contact options");
    if (returnFocus) {
      chatToggle.focus();
    }
  }

  menuToggle.addEventListener("click", function () {
    var isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    if (isOpen) {
      closeMenu(false);
      return;
    }
    closeChat(false);
    primaryNav.classList.add("is-open");
    body.classList.add("menu-open");
    menuToggle.setAttribute("aria-expanded", "true");
    menuToggle.setAttribute("aria-label", "Close menu");
    var firstLink = primaryNav.querySelector("a");
    if (firstLink) {
      firstLink.focus();
    }
  });

  primaryNav.addEventListener("click", function (event) {
    if (event.target.closest("a")) {
      closeMenu(false);
    }
  });

  document.addEventListener("click", function (event) {
    if (menuToggle.getAttribute("aria-expanded") === "true" && !primaryNav.contains(event.target) && !menuToggle.contains(event.target)) {
      closeMenu(false);
    }
    if (!chatPanel.hidden && !chatWidget.contains(event.target)) {
      closeChat(false);
    }
  });

  chatToggle.addEventListener("click", function () {
    if (!chatPanel.hidden) {
      closeChat(false);
      return;
    }
    closeMenu(false);
    chatPanel.hidden = false;
    chatToggle.setAttribute("aria-expanded", "true");
    chatToggle.setAttribute("aria-label", "Close contact options");
    var firstChannel = chatPanel.querySelector("a");
    if (firstChannel) {
      firstChannel.focus();
    }
  });

  document.getElementById("chatClose").addEventListener("click", function () {
    closeChat(true);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") {
      return;
    }
    if (!chatPanel.hidden) {
      event.preventDefault();
      closeChat(true);
    } else if (menuToggle.getAttribute("aria-expanded") === "true") {
      event.preventDefault();
      closeMenu(true);
    }
  });

  window.addEventListener("resize", function () {
    if (window.innerWidth > 900 && menuToggle.getAttribute("aria-expanded") === "true") {
      closeMenu(false);
    }
  });

  var siteHeader = document.getElementById("siteHeader");
  var headerIsScrolled = siteHeader.classList.contains("is-scrolled");
  function updateHeader() {
    var shouldBeScrolled = window.scrollY > 12;
    if (shouldBeScrolled !== headerIsScrolled) {
      siteHeader.classList.toggle("is-scrolled", shouldBeScrolled);
      headerIsScrolled = shouldBeScrolled;
    }
  }
  window.addEventListener("scroll", updateHeader, { passive: true });
  updateHeader();

  var navLinks = Array.prototype.slice.call(primaryNav.querySelectorAll('a[href^="#"]'));
  if ("IntersectionObserver" in window) {
    var sections = navLinks.map(function (link) {
      return document.querySelector(link.getAttribute("href"));
    }).filter(Boolean);
    var navObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) {
          return;
        }
        navLinks.forEach(function (link) {
          link.classList.toggle("is-active", link.getAttribute("href") === "#" + entry.target.id);
        });
      });
    }, { rootMargin: "-38% 0px -52% 0px", threshold: 0 });
    sections.forEach(function (section) {
      navObserver.observe(section);
    });
  }

  function initSlider(slider, autoplayDelay, sliderName) {
    var track = slider.querySelector("[data-track]");
    var previous = slider.querySelector("[data-prev]");
    var next = slider.querySelector("[data-next]");
    var autoplayToggle = slider.querySelector("[data-autoplay-toggle]");
    var dots = slider.querySelector("[data-dots]");
    var controls = slider.querySelector(".slider-controls");
    var framePending = false;
    var positions = [];
    var activeAnimation = null;
    var timerId = null;
    var timerMode = "";
    var timerDue = 0;
    var cooldownUntil = 0;
    var hovered = false;
    var focused = false;
    var interacting = false;
    var sliderInView = false;
    var autoplayRequested = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function visibleSlides() {
      return Array.prototype.filter.call(track.children, function (slide) {
        return !slide.hidden;
      });
    }

    function maxScroll() {
      return Math.max(0, track.scrollWidth - track.clientWidth);
    }

    function scrollPositions() {
      var max = maxScroll();
      var padding = parseFloat(window.getComputedStyle(track).scrollPaddingInlineStart) || 0;
      var trackLeft = track.getBoundingClientRect().left + track.clientLeft;
      var candidates = visibleSlides().map(function (slide) {
        var offset = slide.getBoundingClientRect().left - trackLeft + track.scrollLeft - padding;
        return Math.min(max, Math.max(0, offset));
      }).sort(function (first, second) {
        return first - second;
      });
      var unique = [];

      candidates.forEach(function (position) {
        if (!unique.length || position - unique[unique.length - 1] > 1) {
          unique.push(position);
        }
      });
      return unique.length ? unique : [0];
    }

    function currentPage() {
      var nearest = 0;
      positions.forEach(function (position, index) {
        if (Math.abs(track.scrollLeft - position) < Math.abs(track.scrollLeft - positions[nearest])) {
          nearest = index;
        }
      });
      return nearest;
    }

    function cancelAnimation() {
      if (!activeAnimation) {
        return;
      }
      window.cancelAnimationFrame(activeAnimation.frameId);
      track.style.scrollSnapType = activeAnimation.scrollSnapType;
      track.style.opacity = activeAnimation.opacity;
      activeAnimation = null;
      update();
      reconcileAutoplay();
    }

    function animateTo(target, fadeLoop) {
      cancelAnimation();
      clearAutoplayTimer();
      var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reducedMotion || Math.abs(target - track.scrollLeft) < 1) {
        track.scrollLeft = target;
        update();
        reconcileAutoplay();
        return;
      }

      var animation = {
        frameId: 0,
        startedAt: null,
        from: track.scrollLeft,
        target: target,
        duration: fadeLoop ? 400 : 700,
        fadeLoop: fadeLoop,
        jumped: false,
        scrollSnapType: track.style.scrollSnapType,
        opacity: track.style.opacity,
      };
      activeAnimation = animation;
      track.style.scrollSnapType = "none";
      if (fadeLoop) {
        track.style.opacity = "1";
      }

      function finish() {
        track.scrollLeft = animation.target;
        track.style.scrollSnapType = animation.scrollSnapType;
        track.style.opacity = animation.opacity;
        activeAnimation = null;
        update();
        reconcileAutoplay();
      }

      function step(timestamp) {
        if (activeAnimation !== animation) {
          return;
        }
        if (animation.startedAt === null) {
          animation.startedAt = timestamp;
        }
        var progress = Math.min(1, (timestamp - animation.startedAt) / animation.duration);
        if (animation.fadeLoop) {
          if (progress < 0.5) {
            track.style.opacity = String(1 - progress * 2);
          } else {
            if (!animation.jumped) {
              track.scrollLeft = animation.target;
              animation.jumped = true;
              update();
            }
            track.style.opacity = String(Math.min(1, (progress - 0.5) * 2));
          }
        } else {
          var eased = progress < 0.5
            ? 4 * Math.pow(progress, 3)
            : 1 - Math.pow(-2 * progress + 2, 3) / 2;
          track.scrollLeft = animation.from + (animation.target - animation.from) * eased;
        }

        if (progress >= 1) {
          finish();
        } else {
          animation.frameId = window.requestAnimationFrame(step);
        }
      }

      animation.frameId = window.requestAnimationFrame(step);
    }

    function goTo(page, automatic) {
      var current = currentPage();
      var targetPage = Math.min(positions.length - 1, Math.max(0, page));
      var target = positions[targetPage] || 0;
      animateTo(target, automatic && current === positions.length - 1 && targetPage === 0);
    }

    function update() {
      var page = currentPage();
      Array.prototype.forEach.call(dots.children, function (dot, index) {
        var isCurrent = index === page;
        dot.classList.toggle("is-current", isCurrent);
        if (isCurrent) {
          dot.setAttribute("aria-current", "true");
        } else {
          dot.removeAttribute("aria-current");
        }
      });
      previous.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= maxScroll() - 2;
    }

    function clearAutoplayTimer() {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
        timerMode = "";
        timerDue = 0;
      }
    }

    function canAutoplay() {
      return autoplayRequested && sliderInView && document.visibilityState === "visible" &&
        !hovered && !focused && !interacting && !activeAnimation && positions.length > 1;
    }

    function scheduleTimer(mode, due) {
      if (timerId !== null && timerMode === mode && timerDue === due) {
        return;
      }
      clearAutoplayTimer();
      timerMode = mode;
      timerDue = due;
      timerId = window.setTimeout(function () {
        timerId = null;
        timerMode = "";
        timerDue = 0;
        if (mode === "cooldown") {
          reconcileAutoplay();
          return;
        }
        if (canAutoplay() && Date.now() >= cooldownUntil) {
          goTo((currentPage() + 1) % positions.length, true);
          return;
        }
        reconcileAutoplay();
      }, Math.max(0, due - Date.now()));
    }

    function reconcileAutoplay() {
      if (!canAutoplay()) {
        clearAutoplayTimer();
        return;
      }
      if (cooldownUntil > Date.now()) {
        scheduleTimer("cooldown", cooldownUntil);
        return;
      }
      if (timerId !== null && timerMode === "advance") {
        return;
      }
      scheduleTimer("advance", Date.now() + autoplayDelay);
    }

    function recordManualUse() {
      cooldownUntil = Date.now() + 10000;
      reconcileAutoplay();
    }

    function updateAutoplayControl() {
      autoplayToggle.setAttribute("aria-pressed", autoplayRequested ? "true" : "false");
      autoplayToggle.setAttribute(
        "aria-label",
        (autoplayRequested ? "Pause " : "Play ") + sliderName + " autoplay",
      );
      autoplayToggle.querySelector("[data-autoplay-icon]").textContent = autoplayRequested ? "Ⅱ" : "▶";
      autoplayToggle.disabled = positions.length <= 1;
    }

    function buildDots() {
      if (activeAnimation) {
        cancelAnimation();
      }
      positions = scrollPositions();
      while (dots.firstChild) {
        dots.removeChild(dots.firstChild);
      }
      var count = positions.length;
      dots.hidden = false;
      controls.hidden = false;
      for (var index = 0; index < count; index += 1) {
        (function (page) {
          var dot = document.createElement("button");
          dot.type = "button";
          dot.className = "slider-dot";
          dot.setAttribute("aria-label", "Go to carousel position " + (page + 1) + " of " + count);
          dot.addEventListener("click", function () {
            recordManualUse();
            goTo(page);
          });
          dots.appendChild(dot);
        }(index));
      }
      update();
      updateAutoplayControl();
      reconcileAutoplay();
    }

    previous.addEventListener("click", function () {
      recordManualUse();
      goTo(currentPage() - 1);
    });
    next.addEventListener("click", function () {
      recordManualUse();
      goTo(currentPage() + 1);
    });
    autoplayToggle.addEventListener("click", function () {
      autoplayRequested = !autoplayRequested;
      updateAutoplayControl();
      reconcileAutoplay();
    });
    slider.addEventListener("click", cancelAnimation, true);
    slider.addEventListener("mouseenter", function () {
      hovered = true;
      reconcileAutoplay();
    });
    slider.addEventListener("mouseleave", function () {
      hovered = false;
      reconcileAutoplay();
    });
    slider.addEventListener("focusin", function () {
      focused = true;
      reconcileAutoplay();
    });
    slider.addEventListener("focusout", function () {
      window.queueMicrotask(function () {
        focused = slider.contains(document.activeElement);
        reconcileAutoplay();
      });
    });
    track.addEventListener("pointerdown", function () {
      interacting = true;
      cancelAnimation();
      reconcileAutoplay();
    }, { passive: true });
    track.addEventListener("dragstart", function () {
      interacting = true;
      cancelAnimation();
      reconcileAutoplay();
    });
    function endPointerInteraction() {
      if (interacting) {
        interacting = false;
        recordManualUse();
      }
    }
    window.addEventListener("pointerup", endPointerInteraction, { passive: true });
    window.addEventListener("pointercancel", endPointerInteraction, { passive: true });
    window.addEventListener("dragend", endPointerInteraction);
    track.addEventListener("touchstart", function () {
      interacting = true;
      cancelAnimation();
      reconcileAutoplay();
    }, { passive: true });
    window.addEventListener("touchend", endPointerInteraction, { passive: true });
    window.addEventListener("touchcancel", endPointerInteraction, { passive: true });
    track.addEventListener("wheel", function () {
      cancelAnimation();
      recordManualUse();
    }, { passive: true });
    track.addEventListener("scroll", function () {
      if (!framePending) {
        framePending = true;
        window.requestAnimationFrame(function () {
          update();
          framePending = false;
        });
      }
    }, { passive: true });
    track.addEventListener("keydown", function (event) {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        recordManualUse();
        goTo(currentPage() + (event.key === "ArrowRight" ? 1 : -1));
      }
    });

    document.addEventListener("visibilitychange", reconcileAutoplay);
    var visibilityObserver;
    function updateViewportVisibility() {
      var rect = slider.getBoundingClientRect();
      var visibleWidth = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
      var visibleHeight = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
      sliderInView = rect.width > 0 && rect.height > 0 &&
        visibleWidth * visibleHeight / (rect.width * rect.height) >= 0.5;
      reconcileAutoplay();
    }
    if ("IntersectionObserver" in window) {
      visibilityObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.target === slider) {
            sliderInView = entry.isIntersecting && entry.intersectionRatio >= 0.5;
            reconcileAutoplay();
          }
        });
      }, { threshold: [0, 0.5, 1] });
      visibilityObserver.observe(slider);
    } else {
      window.addEventListener("scroll", updateViewportVisibility, { passive: true });
      window.addEventListener("resize", updateViewportVisibility);
      updateViewportVisibility();
    }

    var motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    motionPreference.addEventListener("change", function (event) {
      if (event.matches) {
        autoplayRequested = false;
      }
      updateAutoplayControl();
      reconcileAutoplay();
    });

    buildDots();
    return {
      refresh: buildDots,
      reset: function () {
        cancelAnimation();
        clearAutoplayTimer();
        track.scrollLeft = 0;
        buildDots();
      }
    };
  }

  var journalSlider = initSlider(document.getElementById("journalSlider"), 6000, "journal");
  var toolsSlider = initSlider(document.getElementById("toolsSlider"), 5000, "free tools");
  var filterButtons = document.querySelectorAll("#journalSlider [data-filter]");
  var journalCards = document.querySelectorAll("#journalSlider .journal-card");

  filterButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      var selected = button.getAttribute("data-filter");
      filterButtons.forEach(function (filterButton) {
        filterButton.setAttribute("aria-pressed", filterButton === button ? "true" : "false");
      });
      journalCards.forEach(function (card) {
        card.hidden = selected !== "all" && card.getAttribute("data-category") !== selected;
      });
      journalSlider.reset();
    });
  });

  var resizeTimer;
  window.addEventListener("resize", function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      journalSlider.refresh();
      toolsSlider.refresh();
    }, 140);
  });

}());
