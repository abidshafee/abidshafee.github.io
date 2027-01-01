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

function relativeLuminance(color) {
  const channels = color.match(/[\d.]+/g);
  assert.ok(channels && channels.length >= 3, `Unexpected computed color: ${color}`);
  const values = channels.slice(0, 3).map(Number);
  if (color.startsWith("color(srgb")) values.splice(0, 3, ...values.map((channel) => channel * 255));
  const [red, green, blue] = values.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(first, second) {
  const luminances = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => b - a);
  return (luminances[0] + 0.05) / (luminances[1] + 0.05);
}

const target = process.env.PORTFOLIO_URL || "http://127.0.0.1:8765/";
const widths = [360, 390, 768, 1024, 1440];
const profileUrls = [
  "https://github.com/abidshafee",
  "https://www.linkedin.com/in/shafekul-abid-7a0bba36b/",
  "https://medium.com/@abidshafee",
  "https://leetcode.com/Shafekul/",
  "https://www.buymeacoffee.com/shafekulabid",
];
const expectedTools = [
  { title: "Image Compressor", description: "Make image files smaller.", url: "https://yusraah.com/image-compressor/", category: "Image" },
  { title: "Image Resizer", description: "Resize and crop to exact dimensions.", url: "https://yusraah.com/image-resizer/", category: "Image" },
  { title: "QR & Barcode Generator", description: "Create QR codes and barcodes.", url: "https://yusraah.com/qr-barcode-generator/", category: "Codes" },
  { title: "PDF Tools", description: "Everyday PDF tasks in one place.", url: "https://yusraah.com/pdf-tools/", category: "PDF" },
  { title: "PDF to Word", description: "Turn a PDF into a Word document.", url: "https://yusraah.com/pdf-to-word/", category: "PDF" },
  { title: "PDF to Excel", description: "Move PDF data into a spreadsheet.", url: "https://yusraah.com/pdf-to-excel/", category: "PDF" },
  { title: "PDF to PowerPoint", description: "Turn PDF pages into slides.", url: "https://yusraah.com/pdf-to-powerpoint/", category: "PDF" },
  { title: "PDF Table Extractor", description: "Pull tables out of a PDF.", url: "https://yusraah.com/pdf-table-extractor/", category: "PDF" },
  { title: "Text & Developer Tools", description: "Quick text and developer utilities.", url: "https://yusraah.com/text-developer-tools/", category: "Text & developer" },
  { title: "ANSI and Unicode converters", description: "Convert Bangla text between encodings.", url: null, category: "Text & developer" },
];
const expectedSections = ["#about", "#experience", "#skills", "#projects", "#journal", "#tools", "#education", "#contact"];
const consoleErrors = [];
const failedRequests = [];
const layoutResults = [];
const toolThemeColors = new Map();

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
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => window.scrollTo({ top: 64, behavior: "instant" }));
  await page.waitForFunction(() => document.querySelector("#siteHeader").classList.contains("is-scrolled"));
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForFunction(() => !document.querySelector("#siteHeader").classList.contains("is-scrolled"));

  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await page.waitForTimeout(200);
      await page.waitForFunction(() => {
        const card = document.querySelector("#toolsSlider .tool-card-link");
        return card && getComputedStyle(card).color === getComputedStyle(card.querySelector("h3")).color;
      }, null, { timeout: 1000 });
      await page.waitForFunction(() => {
        const tracks = Array.from(document.querySelectorAll(".slider-track"));
        return tracks.length === 2 && tracks.every((track) => {
          const shell = track.closest(".slider-shell");
          const buttons = Array.from(shell.querySelectorAll(".slider-dot"));
          const active = buttons.find((button) => button.getAttribute("aria-current") === "true");
          const inactive = buttons.find((button) => button !== active);
          if (!active || !inactive) return false;
          const activeButton = getComputedStyle(active);
          const inactiveButton = getComputedStyle(inactive);
          const activeStyle = getComputedStyle(active, "::before");
          const inactiveStyle = getComputedStyle(inactive, "::before");
          const activeRect = active.getBoundingClientRect();
          const inactiveRect = inactive.getBoundingClientRect();
          return activeButton.width === "32px" && activeButton.height === "24px" &&
            inactiveButton.width === "24px" && inactiveButton.height === "24px" &&
            activeRect.width === 32 && activeRect.height === 24 &&
            inactiveRect.width === 24 && inactiveRect.height === 24 &&
            activeStyle.width === "22px" && activeStyle.height === "8px" &&
            inactiveStyle.width === "8px" && inactiveStyle.height === "8px";
        });
      }, null, { timeout: 3000 });
      const result = await page.evaluate((value) => {
        const tracks = Array.from(document.querySelectorAll(".slider-track")).map((track) => {
          const shell = track.closest(".slider-shell");
          const buttons = Array.from(shell.querySelectorAll(".slider-dot"));
          const trackRect = track.getBoundingClientRect();
          const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
          const scrollPadding = parseFloat(getComputedStyle(track).scrollPaddingInlineStart) || 0;
          const positions = Array.from(track.querySelectorAll(".slide:not([hidden])"))
            .map((slide) => Math.min(maxScroll, Math.max(0,
              slide.getBoundingClientRect().left - trackRect.left - track.clientLeft + track.scrollLeft - scrollPadding,
            )))
            .sort((first, second) => first - second)
            .filter((position, index, values) => index === 0 || position - values[index - 1] > 1);
          const bounds = buttons.map((button) => {
            const rect = button.getBoundingClientRect();
            const style = getComputedStyle(button);
            const mark = getComputedStyle(button, "::before");
            return {
              left: rect.left,
              right: rect.right,
              top: rect.top,
              bottom: rect.bottom,
              width: rect.width,
              height: rect.height,
              minWidth: style.minWidth,
              minHeight: style.minHeight,
              padding: style.padding,
              borderWidth: style.borderWidth,
              background: style.backgroundColor,
              shadow: style.boxShadow,
              flex: style.flex,
              mark: [parseFloat(mark.width), parseFloat(mark.height)],
              markBackground: mark.backgroundColor,
              markShadow: mark.boxShadow,
              active: button.getAttribute("aria-current") === "true",
            };
          });
          return {
            id: shell.id,
            scrollbarDelta: track.offsetHeight - track.clientHeight,
            scrollbarWidth: getComputedStyle(track).scrollbarWidth,
            webkitScrollbar: getComputedStyle(track, "::-webkit-scrollbar").display,
            expectedPositions: positions,
            dotMeasurements: bounds,
            activeDotCount: bounds.filter((dot) => dot.active).length,
            dotGap: getComputedStyle(shell.querySelector("[data-dots]")).gap,
            dotsHidden: shell.querySelector("[data-dots]").hidden,
            controlsHidden: shell.querySelector(".slider-controls").hidden,
          };
        });
        const contact = document.querySelector(".contact-card");
        const stats = document.querySelector(".stats");
        const statBoxes = Array.from(stats.children).map((element) => {
          const rect = element.getBoundingClientRect();
          return { x: rect.x, y: rect.y, width: rect.width };
        });
        const cards = Array.from(document.querySelectorAll(".journal-card:not([hidden])")).map((element) => element.getBoundingClientRect().height);
        const toolCards = Array.from(document.querySelectorAll(".tool-card")).map((element) => element.getBoundingClientRect().height);
        const root = document.documentElement;
        const footerBaseElement = document.querySelector(".footer-base");
        const footerBase = footerBaseElement.getBoundingClientRect();
        const footerBaseStyle = getComputedStyle(footerBaseElement);
        const footerCopyright = footerBaseElement.querySelector("span").getBoundingClientRect();
        const footerBackToTop = footerBaseElement.querySelector("a").getBoundingClientRect();
        const footerTextBounds = (element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return range.getBoundingClientRect();
        };
        const copyrightText = footerTextBounds(footerBaseElement.querySelector("span"));
        const backToTopText = footerTextBounds(footerBaseElement.querySelector("a"));
        const toolCard = document.querySelector("#toolsSlider .tool-card-link");
        const toolPanel = document.querySelector(".tools-panel");
        const toolDots = document.querySelector('#toolsSlider .slider-dot:not([aria-current="true"])');
        const activeToolDot = document.querySelector('#toolsSlider .slider-dot[aria-current="true"]');
        const textTargets = Array.from(document.querySelectorAll(
          ".hero h1, .section-heading h2, .contact-copy h2, .contact-copy p, .contact-lines strong, .journal-body h3, .journal-body p, .tool-card h3, .tool-card p, .footer-inner nav a",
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
          toolCardHeights: toolCards,
          statsText: stats.textContent.replace(/\s+/g, " ").trim(),
          footerDirection: footerBaseStyle.flexDirection,
          footerAlignItems: footerBaseStyle.alignItems,
          footerItemLeftDelta: Math.abs(footerCopyright.left - footerBackToTop.left),
          footerTextCenterDelta: Math.abs(
            (copyrightText.top + copyrightText.height / 2) -
            (backToTopText.top + backToTopText.height / 2),
          ),
          footerPaddingEnd: parseFloat(footerBaseStyle.paddingInlineEnd),
          footerTail: root.getBoundingClientRect().bottom - footerBase.bottom,
          toolCardBackground: getComputedStyle(toolCard).backgroundColor,
          toolCardColor: getComputedStyle(toolCard).color,
          toolCardHeadingColor: getComputedStyle(toolCard.querySelector("h3")).color,
          toolPanelBackground: getComputedStyle(toolPanel).backgroundColor,
          inactiveToolDotBackground: getComputedStyle(toolDots, "::before").backgroundColor,
          activeToolDotBackground: getComputedStyle(activeToolDot, "::before").backgroundColor,
          clippedText: textTargets
            .filter((element) => element.scrollWidth > element.clientWidth + 1)
            .map((element) => (element.innerText || element.textContent).trim()),
        };
      }, theme);

      assert.ok(result.documentWidth <= result.clientWidth, `Page overflow at ${width}px (${theme})`);
      assert.equal(result.toolCardColor, result.toolCardHeadingColor, `Tool-card link text should use the card theme at ${width}px (${theme})`);
      assert.notEqual(result.toolCardBackground, result.toolPanelBackground, `Tool cards should be distinct from the dark panel at ${width}px (${theme})`);
      assert.notEqual(result.inactiveToolDotBackground, result.activeToolDotBackground, `Active tool dots should use the accent color at ${width}px (${theme})`);
      assert.ok(contrastRatio(result.inactiveToolDotBackground, result.toolPanelBackground) >= 3, `Inactive tool dots need 3:1 contrast at ${width}px (${theme})`);
      assert.ok(contrastRatio(result.activeToolDotBackground, result.toolPanelBackground) >= 3, `Active tool dots need 3:1 contrast at ${width}px (${theme})`);
      if (theme === "light") {
        toolThemeColors.set(width, { background: result.toolCardBackground, color: result.toolCardColor });
      } else {
        const lightColors = toolThemeColors.get(width);
        assert.ok(lightColors, `Light tool-card colors were not captured at ${width}px`);
        assert.notEqual(result.toolCardBackground, lightColors.background, `Tool-card surface did not change in dark mode at ${width}px`);
        assert.notEqual(result.toolCardColor, lightColors.color, `Tool-card text did not change in dark mode at ${width}px`);
      }
      assert.equal(result.tracks.length, 2, "Both carousels must be present");
      for (const track of result.tracks) {
        assert.equal(track.scrollbarDelta, 0, `${track.id} has a visible horizontal scrollbar`);
        assert.equal(track.scrollbarWidth, "none", `${track.id} must hide its scrollbar`);
        assert.equal(track.webkitScrollbar, "none", `${track.id} must hide its WebKit scrollbar`);
        assert.equal(track.dotMeasurements.length, track.expectedPositions.length > 1 ? track.expectedPositions.length : 0, `${track.id} dot count must equal distinct snap positions`);
        assert.equal(track.dotsHidden, track.expectedPositions.length <= 1, `${track.id} dots should hide when there is one position`);
        assert.equal(track.controlsHidden, track.expectedPositions.length <= 1, `${track.id} arrows should hide when there is one position`);
        assert.equal(track.activeDotCount, track.dotMeasurements.length ? 1 : 0, `${track.id} must have exactly one active dot when controls are visible`);
        assert.ok(track.dotMeasurements.every((dot) =>
          dot.width === (dot.active ? 32 : 24) && dot.height === 24 &&
          parseFloat(dot.minWidth) >= 24 && dot.minHeight === "24px" &&
          dot.padding === "0px" && dot.borderWidth === "0px" &&
          dot.background === "rgba(0, 0, 0, 0)" && dot.shadow === "none" &&
          dot.flex === "0 0 auto" && dot.mark[0] === (dot.active ? 22 : 8) &&
          dot.mark[1] === 8 && (dot.active ? dot.markShadow !== "none" : dot.markShadow === "none"),
        ), `${track.id} dot button/mark dimensions differ from the specification: ${JSON.stringify(track.dotMeasurements)}`);
        assert.equal(track.dotGap, "4px", `${track.id} dots must have a 4px gap`);
        for (let first = 0; first < track.dotMeasurements.length; first += 1) {
          for (let second = first + 1; second < track.dotMeasurements.length; second += 1) {
            const a = track.dotMeasurements[first];
            const b = track.dotMeasurements[second];
            assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `${track.id} dot hit areas overlap`);
          }
        }
      }
      assert.equal(result.contactColumns, width > 900 ? 2 : 1, `Contact layout columns at ${width}px`);
      assert.equal(result.statCount, 3, "The stats strip must contain three tiles");
      const statWidths = result.statBoxes.map((rect) => rect.width);
      assert.ok(Math.max(...statWidths) - Math.min(...statWidths) <= 1, `Stats tiles are uneven at ${width}px`);
      assert.ok(Math.max(...result.cardHeights) - Math.min(...result.cardHeights) <= 1, `Journal cards are uneven at ${width}px`);
      assert.ok(Math.max(...result.toolCardHeights) - Math.min(...result.toolCardHeights) <= 1, `Tool cards are uneven at ${width}px (${theme})`);
      assert.equal(result.footerPaddingEnd, 80, `Footer bottom row must reserve 80px for the fixed chat button at ${width}px`);
      if (width <= 600) {
        assert.equal(result.footerDirection, "column", `Footer links should stack on narrow screens at ${width}px`);
        assert.ok(["flex-start", "flow-start"].includes(result.footerAlignItems), `Footer items should align left on narrow screens at ${width}px`);
        assert.ok(result.footerItemLeftDelta <= 1, `Footer items should align left on narrow screens at ${width}px`);
      } else {
        assert.equal(result.footerAlignItems, "center", `Footer items should align vertically at ${width}px`);
        assert.ok(result.footerTextCenterDelta <= 1, `Footer text baselines should align at ${width}px (${theme}); delta ${result.footerTextCenterDelta}px`);
      }
      if (/tools/i.test(result.statsText)) {
        assert.match(result.statsText, /\b9\b/, `The stats strip must say 9 tools at ${width}px`);
      }
      if (width === 1440) {
        assert.ok(result.footerTail >= 24 && result.footerTail <= 32, `Footer tail must be 24–32px at desktop width, got ${result.footerTail}px`);
      }
      assert.deepEqual(result.clippedText, [], `Text is clipped at ${width}px (${theme})`);
      layoutResults.push({
        width,
        theme,
        documentWidth: result.documentWidth,
        clientWidth: result.clientWidth,
        footerTextCenterDelta: result.footerTextCenterDelta,
        toolCardColors: {
          background: result.toolCardBackground,
          text: result.toolCardColor,
        },
        toolsDotContrast: {
          inactive: contrastRatio(result.inactiveToolDotBackground, result.toolPanelBackground),
          active: contrastRatio(result.activeToolDotBackground, result.toolPanelBackground),
        },
        tracks: result.tracks.map((track) => ({
          id: track.id,
          dotCount: track.dotMeasurements.length,
          scrollPositions: track.expectedPositions.length,
          dots: track.dotMeasurements.map((dot) => ({
            button: [dot.width, dot.height],
            before: dot.mark,
            active: dot.active,
          })),
          scrollbarDelta: track.scrollbarDelta,
        })),
      });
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
      await page.locator('#journalSlider [data-filter="digital"]').click();
      assert.equal(await page.locator("#journalSlider .journal-card:not([hidden])").count(), 1, `Digital filter failed at ${width}px (${theme})`);
      assert.equal(await page.locator("#journalSlider .slider-dots").getAttribute("hidden"), "", `Single-position journal dots should hide at ${width}px (${theme})`);
      assert.equal(await page.locator("#journalSlider .slider-controls").getAttribute("hidden"), "", `Single-position journal arrows should hide at ${width}px (${theme})`);
      await page.locator('#journalSlider [data-filter="all"]').click();
      assert.equal(await page.locator("#journalSlider .journal-card:not([hidden])").count(), 10, `All filter failed at ${width}px (${theme})`);

      for (const sliderId of ["journalSlider", "toolsSlider"]) {
        const dots = page.locator(`#${sliderId} .slider-dot`);
        for (let index = 0; index < await dots.count(); index += 1) {
          await dots.nth(index).click();
          await page.waitForFunction(({ id, activeIndex }) => {
            const active = Array.from(document.querySelectorAll(`#${id} .slider-dot`))
              .findIndex((dot) => dot.getAttribute("aria-current") === "true");
            return active === activeIndex;
          }, { id: sliderId, activeIndex: index });
        }
      }
    }
  }

  const toolBreakpoints = [];
  for (const width of [360, 390, 599, 600, 768, 900, 1024, 1200, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await page.waitForTimeout(180);
      const result = await page.evaluate((value) => {
        const track = document.querySelector("#toolsSlider [data-track]");
        const trackRect = track.getBoundingClientRect();
        const cards = Array.from(track.querySelectorAll(".tool-card"));
        const visible = cards.filter((card) => {
          const rect = card.getBoundingClientRect();
          return rect.left < trackRect.right - 1 && rect.right > trackRect.left + 1;
        });
        const fullyVisible = visible.filter((card) => {
          const rect = card.getBoundingClientRect();
          return rect.left >= trackRect.left - 1 && rect.right <= trackRect.right + 1;
        });
        return { width: innerWidth, theme: value, visible: visible.length, fullyVisible: fullyVisible.length };
      }, theme);
      const cardsPerView = width >= 1200 ? 4 : width >= 900 ? 3 : width >= 600 ? 2 : 1;
      assert.equal(result.fullyVisible, cardsPerView, `Tool cards per view at ${width}px (${theme})`);
      if (width < 600) {
        assert.ok(result.visible > result.fullyVisible, `Mobile tools slider must show a peek of the next card at ${width}px (${theme})`);
      }
      toolBreakpoints.push(result);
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
      tools: Array.from(document.querySelectorAll("#toolsSlider .tool-card")).map((card) => ({
        title: card.querySelector("h3").textContent.trim(),
        description: card.querySelector("p").textContent.trim(),
        category: card.querySelector(".tool-type").textContent.trim(),
        url: card.getAttribute("href"),
        tag: card.tagName,
        target: card.getAttribute("target"),
        rel: card.getAttribute("rel"),
        nestedLinks: card.querySelectorAll("a").length,
        borderRadius: getComputedStyle(card).borderRadius,
        padding: getComputedStyle(card).padding,
        background: getComputedStyle(card).backgroundColor,
        height: card.getBoundingClientRect().height,
        titleFont: getComputedStyle(card.querySelector("h3")).fontFamily,
        descriptionLines: getComputedStyle(card.querySelector("p")).webkitLineClamp,
        iconSize: [card.querySelector(".tool-icon").getBoundingClientRect().width, card.querySelector(".tool-icon").getBoundingClientRect().height],
        categoryRight: card.querySelector(".tool-type").getBoundingClientRect().right,
        cardRight: card.getBoundingClientRect().right,
        dividerStyle: card.querySelector(".tool-open") ? getComputedStyle(card.querySelector(".tool-open")).borderTopStyle : null,
        dividerWidth: card.querySelector(".tool-open") ? getComputedStyle(card.querySelector(".tool-open")).borderTopWidth : null,
      })),
      distinctToolIcons: new Set(Array.from(document.querySelectorAll(".tool-icon svg"), (icon) => icon.innerHTML)).size,
      hubLinks: document.querySelectorAll('a[href^="https://yusraah.com/tools"]').length,
      toolIntro: document.querySelector("#tools .section-heading > p").textContent.trim(),
      contactHeadings: Array.from(document.querySelectorAll("#contact h1, #contact h2, #contact h3")).map((heading) => heading.textContent.replace(/\s+/g, " ").trim()),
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
  assert.equal(structure.tools.length, expectedTools.length, "The tools slider must contain ten cards");
  assert.deepEqual(structure.tools.map(({ title, description, category, url }) => ({ title, description, category, url })), expectedTools, "Tool titles, descriptions, categories, links, or order differ");
  assert.ok(structure.tools.slice(0, 9).every((tool) => tool.tag === "A" && tool.target === "_blank" && tool.rel === "noopener noreferrer" && tool.nestedLinks === 0), "Each live tool must be one whole-card link that opens safely in a new tab");
  assert.ok(structure.tools[9].tag === "ARTICLE" && structure.tools[9].url === null && structure.tools[9].target === null, "Coming soon must not be a link");
  assert.ok(structure.tools.every((tool) =>
    tool.borderRadius === "20px" && tool.padding === "24px" &&
    tool.background !== "rgba(0, 0, 0, 0)" && tool.titleFont.includes("Playfair Display") &&
    tool.descriptionLines === "2" && tool.iconSize[0] === 48 && tool.iconSize[1] === 48 &&
    Math.abs(tool.categoryRight - (tool.cardRight - 25)) <= 1,
  ), "Tool card surface, typography, icon, or category alignment differs from the specification");
  assert.ok(structure.tools.slice(0, 9).every((tool) => tool.dividerStyle === "solid" && tool.dividerWidth === "1px"), "Each live tool card needs its thin footer divider");
  assert.equal(structure.distinctToolIcons, 10, "Each tool card must have a distinct inline SVG");
  assert.equal(structure.hubLinks, 0, "Do not link to the tools hub unless its status is verified as 200");
  assert.doesNotMatch(structure.toolIntro, /current availability|coming soon/i, "The tools intro must not describe the live tools as coming soon");
  assert.deepEqual(structure.contactHeadings, ["Let’s talk about work,Yusraah, or a useful idea."], "Contact should have only the requested h2");
  assert.deepEqual(structure.brokenAnchors, [], "Broken internal anchors were found");

  const firstToolCard = page.locator("#toolsSlider .tool-card-link").first();
  await firstToolCard.scrollIntoViewIfNeeded();
  const toolHoverBefore = await firstToolCard.evaluate((card) => ({
    top: card.getBoundingClientRect().top,
    border: getComputedStyle(card).borderTopColor,
    arrowLeft: card.querySelector(".tool-open svg").getBoundingClientRect().left,
  }));
  await firstToolCard.hover();
  await page.waitForTimeout(250);
  const toolHoverAfter = await firstToolCard.evaluate((card) => ({
    top: card.getBoundingClientRect().top,
    border: getComputedStyle(card).borderTopColor,
    arrowLeft: card.querySelector(".tool-open svg").getBoundingClientRect().left,
  }));
  assert.ok(toolHoverAfter.top < toolHoverBefore.top, "Tool cards should lift on hover");
  assert.notEqual(toolHoverAfter.border, toolHoverBefore.border, "Tool-card hover should change its accent border");
  assert.ok(Math.abs((toolHoverAfter.arrowLeft - toolHoverBefore.arrowLeft) - 4) <= 1, "The tool arrow should move 4px on hover");

  const comingSoonCard = page.locator("#toolsSlider .tool-card-coming");
  await comingSoonCard.scrollIntoViewIfNeeded();
  const comingSoonBefore = await comingSoonCard.evaluate((card) => ({
    top: card.getBoundingClientRect().top,
    border: getComputedStyle(card).borderTopColor,
    transform: getComputedStyle(card).transform,
    borderStyle: getComputedStyle(card).borderTopStyle,
  }));
  await comingSoonCard.hover();
  await page.waitForTimeout(250);
  const comingSoonAfter = await comingSoonCard.evaluate((card) => ({
    top: card.getBoundingClientRect().top,
    border: getComputedStyle(card).borderTopColor,
    transform: getComputedStyle(card).transform,
    borderStyle: getComputedStyle(card).borderTopStyle,
  }));
  assert.deepEqual(comingSoonAfter, comingSoonBefore, "Coming-soon card must not respond to hover");
  assert.equal(comingSoonAfter.borderStyle, "dashed", "Coming-soon card must retain its dashed border");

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
  const toolUrlChecks = await Promise.all(expectedTools.filter((tool) => tool.url).map(async ({ title, url }) => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
      await response.body?.cancel();
      return { title, url, status: response.status };
    } catch (error) {
      return { title, url, status: null, error: error.message };
    }
  }));
  if (process.env.CHECK_TOOL_URLS === "1") {
    assert.ok(toolUrlChecks.every((result) => result.status === 200), `Tool URLs must return HTTP 200: ${JSON.stringify(toolUrlChecks)}`);
  }

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  assert.equal(await page.locator("#chatPanel").isHidden(), true, "Chat panel must stay closed during navigation tests");
  const closedPageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.locator("#chatToggle").click();
  assert.equal(await page.locator("#chatPanel").isVisible(), true, "Chat panel did not open");
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), closedPageHeight, "Opening the fixed chat panel must not change document layout height");
  await page.locator("#chatClose").click();
  assert.equal(await page.locator("#chatPanel").isHidden(), true, "Chat panel did not close");

  const journalTrack = page.locator("#journalSlider [data-track]");
  await journalTrack.evaluate((track) => track.scrollTo({ left: 0, behavior: "instant" }));
  await page.locator("#journalSlider [data-next]").click();
  await page.waitForFunction(() => document.querySelector('#journalSlider .slider-dot[aria-current="true"]')?.getAttribute("aria-label") === "Go to carousel position 2 of " + document.querySelectorAll("#journalSlider .slider-dot").length);
  assert.ok(await journalTrack.evaluate((track) => track.scrollLeft > 0), "Next arrow did not scroll");
  await journalTrack.focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.querySelector('#journalSlider .slider-dot[aria-current="true"]')?.getAttribute("aria-label") === "Go to carousel position 3 of " + document.querySelectorAll("#journalSlider .slider-dot").length);
  await page.locator("#journalSlider .slider-dot").last().click();
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll("#journalSlider .slider-dot"));
    return buttons.length > 0 && buttons[buttons.length - 1].getAttribute("aria-current") === "true";
  });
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
  await page.waitForFunction(() => document.querySelectorAll('#journalSlider .slider-dot[aria-current="true"]').length === 1 &&
    document.querySelector('#journalSlider .slider-dot[aria-current="true"]')?.getAttribute("aria-label") !== "Go to carousel position 1 of " + document.querySelectorAll("#journalSlider .slider-dot").length);
  assert.ok(await journalTrack.evaluate((track) => track.scrollLeft > 0), "Horizontal trackpad/wheel input did not scroll");
  await journalTrack.evaluate((track) => track.scrollTo({ left: track.scrollWidth, behavior: "instant" }));
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll("#journalSlider .slider-dot"));
    return buttons.length > 0 && buttons[buttons.length - 1].getAttribute("aria-current") === "true";
  });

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

  const chatMotionResults = [];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(180);
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await page.waitForTimeout(180);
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
          samples.push({ x: rect.x, y: rect.y, right: getComputedStyle(widget).right, bottom: getComputedStyle(widget).bottom, position: getComputedStyle(widget).position, className: widget.className, style: widget.getAttribute("style"), lift: body.getAttribute("data-chat-lift") });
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
        const panel = document.querySelector("#chatPanel");
        return {
          samples,
          mutations,
          overlaps,
          scrollY,
          maxScroll: document.documentElement.scrollHeight - innerHeight,
          panelDisplay: getComputedStyle(panel).display,
          panelBounds: panel.getBoundingClientRect().toJSON(),
        };
      });
      assert.ok(Math.abs(chatMotion.scrollY - chatMotion.maxScroll) <= 1, `Chat overlap check did not reach maximum scroll at ${width}px (${theme})`);
      assert.equal(new Set(chatMotion.samples.map((sample) => sample.x)).size, 1, `Chat button horizontal position changed at ${width}px (${theme})`);
      assert.equal(new Set(chatMotion.samples.map((sample) => sample.y)).size, 1, `Chat button moved at ${width}px (${theme})`);
      assert.equal(new Set(chatMotion.samples.map((sample) => sample.right)).size, 1, `Chat right offset changed at ${width}px (${theme})`);
      assert.equal(new Set(chatMotion.samples.map((sample) => sample.bottom)).size, 1, `Chat bottom offset changed at ${width}px (${theme})`);
      assert.ok(chatMotion.samples.every((sample) => sample.right === "16px" && sample.bottom === "16px" && sample.position === "fixed"), `Chat must stay fixed at right 16px and bottom 16px at ${width}px (${theme})`);
      assert.equal(new Set(chatMotion.samples.map((sample) => sample.className)).size, 1, `Chat classes changed while scrolling at ${width}px (${theme})`);
      assert.equal(new Set(chatMotion.samples.map((sample) => sample.style)).size, 1, `Chat styles changed while scrolling at ${width}px (${theme})`);
      assert.ok(chatMotion.samples.every((sample) => sample.lift === null), `Chat lift attributes changed at ${width}px (${theme})`);
      assert.deepEqual(chatMotion.mutations, [], `Chat/body class or style mutations occurred at ${width}px (${theme})`);
      assert.deepEqual(chatMotion.overlaps, [], `Chat overlaps a link or button at maximum scroll at ${width}px (${theme})`);
      assert.equal(chatMotion.panelDisplay, "none", `Closed chat panel must take no layout space at ${width}px (${theme})`);
      assert.deepEqual({ width: chatMotion.panelBounds.width, height: chatMotion.panelBounds.height }, { width: 0, height: 0 }, `Closed chat panel must have zero geometry at ${width}px (${theme})`);
      chatMotionResults.push({ width, theme, positions: chatMotion.samples.length, distinctY: [...new Set(chatMotion.samples.map((sample) => sample.y))], overlaps: chatMotion.overlaps });
    }
  }

  const axePage = await browser.newPage({ viewport: { width: 390, height: 844 }, bypassCSP: true });
  await axePage.goto(target, { waitUntil: "networkidle" });
  await axePage.addScriptTag({ content: axeCore.source });
  const axeResults = [];
  for (const width of widths) {
    await axePage.setViewportSize({ width, height: 844 });
    for (const theme of ["light", "dark"]) {
      await axePage.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await axePage.waitForTimeout(450);
      const violations = await axePage.evaluate(async () => {
        const result = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
        return result.violations.map(({ id, impact, description, nodes }) => ({ id, impact, description, count: nodes.length }));
      });
      axeResults.push(...violations.map((issue) => ({ ...issue, width, theme })));
    }
  }
  const seriousAxeResults = axeResults.filter((issue) => issue.impact === "serious" || issue.impact === "critical");
  const contrastAxeResults = axeResults.filter((issue) => issue.id === "color-contrast");

  assert.deepEqual(seriousAxeResults, [], "Axe found serious or critical accessibility issues");
  assert.deepEqual(contrastAxeResults, [], "Axe found text contrast issues");
  assert.deepEqual(consoleErrors, [], "Browser console/CSP errors were found");
  assert.deepEqual(failedRequests, [], "Browser requests failed");

  console.log(JSON.stringify({ passed: true, target, layouts: layoutResults, toolBreakpoints, structure, internalResponses, toolUrlChecks, swipeStyle, focusResults, chatMotion: chatMotionResults, axeViolations: axeResults, consoleErrors, failedRequests }, null, 2));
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
