import assert from "node:assert/strict";
import axeCore from "axe-core";
import { launch as launchChrome } from "chrome-launcher";
import lighthouse from "lighthouse";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const auditDirectory = dirname(fileURLToPath(import.meta.url));
if (!process.env.PLAYWRIGHT_BROWSERS_PATH) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = resolve(auditDirectory, ".cache", "ms-playwright");
}
const { chromium } = await import("playwright");

const target = process.env.PORTFOLIO_URL || "http://127.0.0.1:8765/";
const widths = [360, 390, 768, 1024, 1440];
const profileUrls = [
  "https://github.com/abidshafee",
  "https://www.linkedin.com/in/shafekul-abid-7a0bba36b/",
  "https://medium.com/@abidshafee",
  "https://leetcode.com/Shafekul/",
  "https://www.buymeacoffee.com/shafekulabid",
];
const expectedSections = ["#about", "#experience", "#skills", "#projects", "#journal", "#tools", "#education", "#contact"];
const consoleErrors = [];
const failedRequests = [];
const layoutResults = [];

const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
  headless: true,
  ignoreDefaultArgs: ["--hide-scrollbars"],
  args: ["--no-sandbox"],
});

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const localOrigin = new URL(target).origin;
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  page.on("requestfailed", (request) => failedRequests.push(request.url()));
  page.on("response", (response) => {
    if (new URL(response.url()).origin === localOrigin && response.status() >= 400) {
      failedRequests.push(`${response.status()} ${response.url()}`);
    }
  });
  await page.goto(target, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);

  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await page.waitForTimeout(200);
      await page.waitForFunction(() => {
        const tracks = Array.from(document.querySelectorAll(".slider-track"));
        return tracks.length === 2 && tracks.every((track) => {
          const shell = track.closest(".slider-shell");
          const buttons = Array.from(shell.querySelectorAll(".slider-dot"));
          const active = buttons.find((button) => button.getAttribute("aria-current") === "true");
          const inactive = buttons.find((button) => button !== active);
          if (!active || !inactive) return false;
          const activeStyle = getComputedStyle(active, "::before");
          const inactiveStyle = getComputedStyle(inactive, "::before");
          return activeStyle.width === "30px" && activeStyle.height === "9px" &&
            inactiveStyle.width === "9px" && inactiveStyle.height === "9px";
        });
      }, null, { timeout: 3000 });
      const result = await page.evaluate((value) => {
        const tracks = Array.from(document.querySelectorAll(".slider-track")).map((track) => {
          const shell = track.closest(".slider-shell");
          const buttons = Array.from(shell.querySelectorAll(".slider-dot"));
          const active = shell.querySelector('.slider-dot[aria-current="true"]');
          const bounds = buttons.map((button) => {
            const rect = button.getBoundingClientRect();
            return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
          });
          const activeStyle = getComputedStyle(active, "::before");
          const inactive = buttons.find((button) => button !== active);
          const inactiveStyle = getComputedStyle(inactive, "::before");
          return {
            id: shell.id,
            scrollbarDelta: track.offsetHeight - track.clientHeight,
            scrollbarWidth: getComputedStyle(track).scrollbarWidth,
            webkitScrollbar: getComputedStyle(track, "::-webkit-scrollbar").display,
            activeDot: [parseFloat(activeStyle.width), parseFloat(activeStyle.height)],
            inactiveDot: [parseFloat(inactiveStyle.width), parseFloat(inactiveStyle.height)],
            hitBounds: bounds,
          };
        });
        const contact = document.querySelector(".contact-card");
        const stats = document.querySelector(".stats");
        const statBoxes = Array.from(stats.children).map((element) => {
          const rect = element.getBoundingClientRect();
          return { x: rect.x, y: rect.y, width: rect.width };
        });
        const cards = Array.from(document.querySelectorAll(".journal-card:not([hidden])")).map((element) => element.getBoundingClientRect().height);
        const root = document.documentElement;
        const textTargets = Array.from(document.querySelectorAll(
          ".hero h1, .section-heading h2, .contact-copy h3, .contact-copy p, .contact-lines strong, .journal-body h3, .journal-body p, .tool-card h3, .tool-card p, .footer-inner nav a",
        ));
        return {
          width: innerWidth,
          theme: value,
          documentWidth: root.scrollWidth,
          clientWidth: root.clientWidth,
          tracks,
          contactColumns: getComputedStyle(contact).gridTemplateColumns.split(" ").length,
          statCount: statBoxes.length,
          statBoxes,
          cardHeights: cards,
          clippedText: textTargets
            .filter((element) => element.scrollWidth > element.clientWidth + 1)
            .map((element) => (element.innerText || element.textContent).trim()),
        };
      }, theme);

      assert.ok(result.documentWidth <= result.clientWidth, `Page overflow at ${width}px (${theme})`);
      assert.equal(result.tracks.length, 2, "Both carousels must be present");
      for (const track of result.tracks) {
        assert.equal(track.scrollbarDelta, 0, `${track.id} has a visible horizontal scrollbar`);
        assert.equal(track.scrollbarWidth, "none", `${track.id} must hide its scrollbar`);
        assert.equal(track.webkitScrollbar, "none", `${track.id} must hide its WebKit scrollbar`);
        assert.deepEqual(track.activeDot, [30, 9], `${track.id} active dot must be 30x9px: ${JSON.stringify(track)}`);
        assert.deepEqual(track.inactiveDot, [9, 9], `${track.id} inactive dot must be 9x9px`);
        assert.ok(track.hitBounds.every((rect) => rect.width >= 24 && rect.height >= 24), `${track.id} hit areas are too small`);
        for (let first = 0; first < track.hitBounds.length; first += 1) {
          for (let second = first + 1; second < track.hitBounds.length; second += 1) {
            const a = track.hitBounds[first];
            const b = track.hitBounds[second];
            assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `${track.id} dot hit areas overlap`);
          }
        }
      }
      assert.equal(result.contactColumns, width > 900 ? 2 : 1, `Contact layout columns at ${width}px`);
      assert.equal(result.statCount, 3, "The stats strip must contain three tiles");
      const statWidths = result.statBoxes.map((rect) => rect.width);
      assert.ok(Math.max(...statWidths) - Math.min(...statWidths) <= 1, `Stats tiles are uneven at ${width}px`);
      assert.ok(Math.max(...result.cardHeights) - Math.min(...result.cardHeights) <= 1, `Journal cards are uneven at ${width}px`);
      assert.deepEqual(result.clippedText, [], `Text is clipped at ${width}px (${theme})`);
      layoutResults.push({ width, theme, documentWidth: result.documentWidth, clientWidth: result.clientWidth, trackHeights: result.tracks.map((track) => track.scrollbarDelta) });
    }
  }

  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await page.waitForTimeout(200);
      if (width <= 900) {
        await page.locator("#menuToggle").click();
        assert.equal(await page.locator("#menuToggle").getAttribute("aria-expanded"), "true", `Menu did not open at ${width}px (${theme})`);
        await page.keyboard.press("Escape");
        assert.equal(await page.locator("#menuToggle").getAttribute("aria-expanded"), "false", `Menu did not close at ${width}px (${theme})`);
        assert.equal(await page.evaluate(() => document.activeElement.id), "menuToggle", "Escape must return focus to the menu button");
      } else {
        assert.equal(await page.locator("#primaryNav").isVisible(), true, `Desktop navigation is hidden at ${width}px`);
      }

      await page.locator('#journalSlider [data-filter="kitchen"]').click();
      assert.equal(await page.locator("#journalSlider .journal-card:not([hidden])").count(), 2, `Kitchen filter failed at ${width}px (${theme})`);
      await page.locator('#journalSlider [data-filter="all"]').click();
      assert.equal(await page.locator("#journalSlider .journal-card:not([hidden])").count(), 10, `All filter failed at ${width}px (${theme})`);
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
  await page.locator("#themeToggle").click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark", "Theme toggle did not enable dark mode");
  await page.locator("#themeToggle").click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "light", "Theme toggle did not restore light mode");

  const structure = await page.evaluate(({ urls, sections }) => {
    const headerLinks = Array.from(document.querySelectorAll("#primaryNav a")).map((link) => link.getAttribute("href"));
    const footerLinks = Array.from(document.querySelectorAll(".footer-inner nav a")).map((link) => link.getAttribute("href"));
    const profileCounts = urls.map((url) => Array.from(document.querySelectorAll("a")).filter((link) => link.href === url && link.getClientRects().length).length);
    const brokenAnchors = Array.from(document.querySelectorAll('a[href^="#"]'))
      .map((link) => link.getAttribute("href").slice(1))
      .filter((id) => id && !document.getElementById(decodeURIComponent(id)));
    return {
      headerLinks,
      footerLinks,
      expectedSections: sections,
      profileCounts,
      toolIcons: document.querySelectorAll(".tool-icon svg").length,
      profileIcons: document.querySelectorAll(".social-links svg").length,
      profileLinks: document.querySelectorAll(".social-links a").length,
      footerProfiles: document.querySelectorAll(".footer-social a").length,
      brokenAnchors,
    };
  }, { urls: profileUrls, sections: expectedSections });
  assert.deepEqual(structure.headerLinks, structure.expectedSections, "Header sections changed unexpectedly");
  assert.deepEqual(structure.footerLinks, structure.headerLinks, "Footer navigation must match the header");
  assert.deepEqual(structure.profileCounts, [1, 1, 1, 1, 1], "Each profile URL must appear once visibly");
  assert.equal(structure.profileIcons, 5, "Each contact profile must have an inline SVG icon");
  assert.equal(structure.profileLinks, 5, "The contact card must contain five profiles");
  assert.equal(structure.footerProfiles, 0, "Footer must not duplicate profile links");
  assert.equal(structure.toolIcons, 5, "Each tool card must have an inline SVG icon");
  assert.deepEqual(structure.brokenAnchors, [], "Broken internal anchors were found");

  const internalPaths = await page.evaluate(() => Array.from(new Set(
    Array.from(document.querySelectorAll("a[href]"))
      .map((link) => new URL(link.href, location.href))
      .filter((url) => url.origin === location.origin && !url.hash)
      .map((url) => url.pathname),
  )));
  const internalResponses = await Promise.all(internalPaths.map(async (path) => {
    const response = await fetch(new URL(path, target), { method: "HEAD", signal: AbortSignal.timeout(10000) });
    return { path, status: response.status };
  }));
  assert.ok(internalResponses.every((response) => response.status >= 200 && response.status < 400), `Broken internal links: ${JSON.stringify(internalResponses)}`);

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  assert.equal(await page.locator("#chatPanel").isHidden(), true, "Chat panel must stay closed during navigation tests");

  const journalTrack = page.locator("#journalSlider [data-track]");
  await journalTrack.evaluate((track) => track.scrollTo({ left: 0, behavior: "instant" }));
  await page.locator("#journalSlider [data-next]").click();
  await page.waitForTimeout(450);
  assert.ok(await journalTrack.evaluate((track) => track.scrollLeft > 0), "Next arrow did not scroll");
  await journalTrack.focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(450);
  assert.ok(await journalTrack.evaluate((track) => track.scrollLeft > 0), "Arrow key did not scroll");
  await page.locator("#journalSlider .slider-dot").last().click();
  await page.waitForTimeout(450);
  assert.ok(await journalTrack.evaluate((track) => track.scrollLeft > 0), "Dot navigation did not scroll");
  await journalTrack.evaluate((track) => track.scrollTo({ left: 0, behavior: "instant" }));
  const swipeStyle = await journalTrack.evaluate((track) => ({
    overflowX: getComputedStyle(track).overflowX,
    touchAction: getComputedStyle(track).touchAction,
    scrollRange: track.scrollWidth - track.clientWidth,
  }));
  assert.equal(swipeStyle.overflowX, "auto", "Native touch scrolling must remain enabled");
  assert.notEqual(swipeStyle.touchAction, "none", "Touch gestures must not be disabled");
  assert.ok(swipeStyle.scrollRange > 0, "The slider must remain horizontally scrollable");
  await journalTrack.evaluate((track) => track.scrollTo({ left: 0, behavior: "instant" }));
  await journalTrack.hover();
  await page.mouse.wheel(240, 0);
  await page.waitForTimeout(250);
  assert.ok(await journalTrack.evaluate((track) => track.scrollLeft > 0), "Horizontal trackpad/wheel input did not scroll");

  const focusResults = [];
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => {
      document.documentElement.setAttribute("data-theme", value);
      document.activeElement.blur();
      document.body.focus();
    }, theme);
    const seen = new Set();
    for (let step = 0; step < 100; step += 1) {
      await page.keyboard.press("Tab");
      const state = await page.evaluate(() => {
        const element = document.activeElement;
        const controls = Array.from(document.querySelectorAll("a[href], button, [tabindex]:not([tabindex='-1'])"));
        const style = getComputedStyle(element);
        return { index: controls.indexOf(element), outlineStyle: style.outlineStyle, outlineWidth: parseFloat(style.outlineWidth) };
      });
      if (state.index < 0 || seen.has(state.index)) break;
      seen.add(state.index);
      assert.ok(state.outlineStyle !== "none" && state.outlineWidth >= 2, `Focus indicator missing at control ${state.index} (${theme})`);
    }
    assert.ok(seen.size > 0, `No keyboard-focusable controls found in ${theme} theme`);
    focusResults.push({ theme, controlsChecked: seen.size });
  }

  const chatMotion = await page.evaluate(async () => {
    const widget = document.querySelector("#chatWidget");
    const body = document.body;
    const max = document.documentElement.scrollHeight - innerHeight;
    const samples = [];
    const mutations = [];
    const observer = new MutationObserver((records) => mutations.push(...records.map((record) => record.attributeName)));
    observer.observe(widget, { attributes: true, attributeFilter: ["class", "style"] });
    observer.observe(body, { attributes: true, attributeFilter: ["class", "style", "data-chat-lift"] });
    for (let step = 0; step < 20; step += 1) {
      window.scrollTo({ top: Math.round(max * step / 19), behavior: "instant" });
      await new Promise((resolve) => setTimeout(resolve, 50));
      const rect = widget.getBoundingClientRect();
      samples.push({ y: rect.y, bottom: getComputedStyle(widget).bottom, className: widget.className, style: widget.getAttribute("style"), lift: body.getAttribute("data-chat-lift") });
    }
    window.scrollTo({ top: max, behavior: "instant" });
    await new Promise((resolve) => setTimeout(resolve, 100));
    const widgetRect = widget.getBoundingClientRect();
    const overlaps = Array.from(document.querySelectorAll("a, button"))
      .filter((element) => element.id !== "chatToggle" && !element.closest("#chatPanel"))
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden" &&
          widgetRect.left < rect.right && widgetRect.right > rect.left && widgetRect.top < rect.bottom && widgetRect.bottom > rect.top;
      })
      .map((element) => (element.innerText || element.getAttribute("aria-label") || element.tagName).trim());
    observer.disconnect();
    return { samples, mutations, overlaps };
  });
  assert.equal(new Set(chatMotion.samples.map((sample) => sample.y)).size, 1, "Chat button moved while scrolling");
  assert.equal(new Set(chatMotion.samples.map((sample) => sample.bottom)).size, 1, "Chat bottom offset changed while scrolling");
  assert.equal(new Set(chatMotion.samples.map((sample) => sample.className)).size, 1, "Chat classes changed while scrolling");
  assert.equal(new Set(chatMotion.samples.map((sample) => sample.style)).size, 1, "Chat styles changed while scrolling");
  assert.ok(chatMotion.samples.every((sample) => sample.lift === null), "Chat lift attributes changed while scrolling");
  assert.deepEqual(chatMotion.mutations, [], "Chat/body class or style mutations occurred while scrolling");
  assert.deepEqual(chatMotion.overlaps, [], "Chat overlaps a link or button at maximum scroll");

  const axePage = await browser.newPage({ viewport: { width: 390, height: 844 }, bypassCSP: true });
  await axePage.goto(target, { waitUntil: "networkidle" });
  await axePage.addScriptTag({ content: axeCore.source });
  const axeResults = [];
  for (const theme of ["light", "dark"]) {
    await axePage.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
    await axePage.waitForTimeout(450);
    const violations = await axePage.evaluate(async () => {
      const result = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
      return result.violations.map(({ id, impact, description, nodes }) => ({ id, impact, description, count: nodes.length }));
    });
    axeResults.push(...violations.map((issue) => ({ ...issue, theme })));
  }
  const seriousAxeResults = axeResults.filter((issue) => issue.impact === "serious" || issue.impact === "critical");
  const contrastAxeResults = axeResults.filter((issue) => issue.id === "color-contrast");

  assert.deepEqual(seriousAxeResults, [], "Axe found serious or critical accessibility issues");
  assert.deepEqual(contrastAxeResults, [], "Axe found text contrast issues");
  assert.deepEqual(consoleErrors, [], "Browser console/CSP errors were found");
  assert.deepEqual(failedRequests, [], "Browser requests failed");

  console.log(JSON.stringify({ passed: true, target, layouts: layoutResults, structure, internalResponses, swipeStyle, focusResults, chatMotion: { positions: chatMotion.samples.length, distinctY: [...new Set(chatMotion.samples.map((sample) => sample.y))], overlaps: chatMotion.overlaps }, axeViolations: axeResults, consoleErrors, failedRequests }, null, 2));
} finally {
  await browser.close();
}

const lighthouseScores = [];
const lighthouseFailures = [];
for (let run = 0; run < 3; run += 1) {
  const chrome = await launchChrome({
    chromePath: chromium.executablePath(),
    chromeFlags: ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    const report = await lighthouse(target, {
      port: chrome.port,
      logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      formFactor: "mobile",
      throttlingMethod: "simulate",
    });
    lighthouseScores.push(Object.fromEntries(
      Object.entries(report.lhr.categories).map(([name, category]) => [name, Math.round(category.score * 100)]),
    ));
    lighthouseFailures.push(Object.values(report.lhr.categories).flatMap((category) =>
      category.auditRefs
        .filter((reference) => reference.weight > 0 && report.lhr.audits[reference.id].score !== null && report.lhr.audits[reference.id].score !== 1)
        .map((reference) => {
          const audit = report.lhr.audits[reference.id];
          return { run: run + 1, id: audit.id, title: audit.title, score: audit.score, displayValue: audit.displayValue, explanation: audit.explanation };
        }),
    ));
  } finally {
    await chrome.kill();
  }
}

const medians = Object.fromEntries(
  Object.keys(lighthouseScores[0]).map((category) => {
    const values = lighthouseScores.map((run) => run[category]).sort((a, b) => a - b);
    return [category, values[1]];
  }),
);
console.log(JSON.stringify({ lighthouseRuns: lighthouseScores, lighthouseMedian: medians, lighthouseFailures }, null, 2));
assert.ok(Object.values(medians).every((score) => score >= 95), `Lighthouse median scores below 95: ${JSON.stringify(medians)}`);
