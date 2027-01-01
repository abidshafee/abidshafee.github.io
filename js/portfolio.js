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
    updateChatPosition();
  }

  function closeChat(returnFocus) {
    chatPanel.hidden = true;
    chatToggle.setAttribute("aria-expanded", "false");
    chatToggle.setAttribute("aria-label", "Open contact options");
    if (returnFocus) {
      chatToggle.focus();
    }
    updateChatPosition();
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
    updateChatPosition();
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
    updateChatPosition();
  });

  var siteHeader = document.getElementById("siteHeader");
  function updateHeader() {
    siteHeader.classList.toggle("is-scrolled", window.scrollY > 12);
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

  function initSlider(slider) {
    var track = slider.querySelector("[data-track]");
    var previous = slider.querySelector("[data-prev]");
    var next = slider.querySelector("[data-next]");
    var dots = slider.querySelector("[data-dots]");
    var framePending = false;

    function visibleSlides() {
      return Array.prototype.filter.call(track.children, function (slide) {
        return !slide.hidden;
      });
    }

    function stepSize() {
      var first = visibleSlides()[0];
      var gap = parseFloat(window.getComputedStyle(track).columnGap) || 0;
      return first ? first.getBoundingClientRect().width + gap : track.clientWidth;
    }

    function maxScroll() {
      return Math.max(0, track.scrollWidth - track.clientWidth);
    }

    function pageCount() {
      var max = maxScroll();
      var step = stepSize();
      return max <= 2 || step <= 0 ? 1 : Math.ceil(max / step) + 1;
    }

    function currentPage() {
      var step = stepSize();
      return step <= 0 ? 0 : Math.min(pageCount() - 1, Math.max(0, Math.round(track.scrollLeft / step)));
    }

    function goTo(page) {
      var step = stepSize();
      var target = Math.min(maxScroll(), Math.max(0, page * step));
      track.scrollTo({ left: target, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }

    function update() {
      var page = currentPage();
      Array.prototype.forEach.call(dots.children, function (dot, index) {
        if (index === page) {
          dot.setAttribute("aria-current", "true");
        } else {
          dot.removeAttribute("aria-current");
        }
      });
      previous.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= maxScroll() - 2;
    }

    function buildDots() {
      while (dots.firstChild) {
        dots.removeChild(dots.firstChild);
      }
      var count = pageCount();
      for (var index = 0; index < count; index += 1) {
        (function (page) {
          var dot = document.createElement("button");
          dot.type = "button";
          dot.className = "slider-dot";
          dot.setAttribute("aria-label", "Go to carousel position " + (page + 1) + " of " + count);
          dot.addEventListener("click", function () {
            goTo(page);
          });
          dots.appendChild(dot);
        }(index));
      }
      update();
    }

    previous.addEventListener("click", function () {
      goTo(currentPage() - 1);
    });
    next.addEventListener("click", function () {
      goTo(currentPage() + 1);
    });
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
        goTo(currentPage() + (event.key === "ArrowRight" ? 1 : -1));
      }
    });

    buildDots();
    return {
      refresh: buildDots,
      reset: function () {
        track.scrollLeft = 0;
        buildDots();
      }
    };
  }

  var journalSlider = initSlider(document.getElementById("journalSlider"));
  var toolsSlider = initSlider(document.getElementById("toolsSlider"));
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

  var chatObstacles = document.querySelectorAll("footer, .slider-controls");
  function updateChatPosition() {
    if (body.classList.contains("menu-open")) {
      body.removeAttribute("data-chat-lift");
      return;
    }
    var widgetRect = chatWidget.getBoundingClientRect();
    var currentLift = (Number(body.getAttribute("data-chat-lift")) || 0) * 32;
    var baseTop = widgetRect.top + currentLift;
    var baseBottom = widgetRect.bottom + currentLift;
    var needed = 0;
    chatObstacles.forEach(function (obstacle) {
      var rect = obstacle.getBoundingClientRect();
      var intersects = rect.width > 0 && rect.height > 0 && widgetRect.left < rect.right && widgetRect.right > rect.left && baseTop < rect.bottom && baseBottom > rect.top;
      if (intersects) {
        needed = Math.max(needed, baseBottom - rect.top + 16);
      }
    });
    var steps = Math.min(16, Math.max(0, Math.ceil(needed / 32)));
    if (steps) {
      body.setAttribute("data-chat-lift", String(steps));
    } else {
      body.removeAttribute("data-chat-lift");
    }
  }

  document.addEventListener("scroll", updateChatPosition, { capture: true, passive: true });
  window.addEventListener("resize", updateChatPosition, { passive: true });
  if ("IntersectionObserver" in window) {
    var obstructionObserver = new IntersectionObserver(updateChatPosition, { threshold: 0 });
    chatObstacles.forEach(function (obstacle) {
      obstructionObserver.observe(obstacle);
    });
  }
  updateChatPosition();
}());
