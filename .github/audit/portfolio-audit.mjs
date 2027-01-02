import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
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
const playwrightBrowserPath = chromium.executablePath();
const browserCacheDirectory = resolve(auditDirectory, ".cache", "ms-playwright");
const installedChromiumPath = readdirSync(browserCacheDirectory)
  .filter((directory) => /^chromium-\d+$/.test(directory))
  .map((directory) => resolve(browserCacheDirectory, directory, "chrome-win64", "chrome.exe"))
  .find((path) => existsSync(path));
const browserExecutable = existsSync(playwrightBrowserPath) ? playwrightBrowserPath : installedChromiumPath;
assert.ok(browserExecutable, "No installed Chromium executable was found for the portfolio audit");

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

async function readIconThemeStyles(page) {
  return page.locator("svg.founder-mark, svg.art-seal").evaluateAll((icons) =>
    icons.map((icon) => {
      const style = getComputedStyle(icon);
      const rect = icon.getBoundingClientRect();
      return {
        className: icon.className.baseVal,
        width: icon.getAttribute("width"),
        height: icon.getAttribute("height"),
        box: [rect.width, rect.height],
        href: icon.querySelector("use").getAttribute("href"),
        color: style.color,
        background: style.backgroundColor,
        logoInk: style.getPropertyValue("--logo-ink").trim(),
        logoSun: style.getPropertyValue("--logo-sun").trim(),
        transitionDuration: style.transitionDuration,
      };
    }),
  );
}

function assertIconThemeStyles(icons, theme, context) {
  const expectedColor = theme === "dark" ? "rgb(241, 235, 227)" : "rgb(83, 107, 93)";
  const expectedBackground = theme === "dark" ? "rgb(36, 31, 27)" : "rgb(246, 245, 241)";
  assert.equal(icons.length, 2, `${context}: both Yusraah icons must be present`);
  assert.ok(icons.every((icon) =>
    icon.href === "images/yusraah-icon.svg" &&
    icon.logoInk === "currentColor" && icon.logoSun === "#d4af37" &&
    icon.color === expectedColor && icon.background === expectedBackground &&
    icon.width === String(icon.box[0]) && icon.height === String(icon.box[1]) &&
    contrastRatio(icon.color, icon.background) >= 3,
  ), `${context}: icon theme styles, dimensions, or contrast are incorrect: ${JSON.stringify(icons)}`);
}

const target = process.env.PORTFOLIO_URL || "http://127.0.0.1:8765/";
const iconSvgSource = readFileSync(resolve(auditDirectory, "..", "..", "images", "yusraah-icon.svg"), "utf8");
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
const autoplayResults = [];
const iconThemeResults = [];

const browser = await chromium.launch({
  executablePath: browserExecutable,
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
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(target, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollTo({ top: 64, behavior: "instant" }));
  await page.waitForFunction(() => document.querySelector("#siteHeader").classList.contains("is-scrolled"));
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForFunction(() => !document.querySelector("#siteHeader").classList.contains("is-scrolled"));
  await page.locator("#projects .art-seal").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const icons = Array.from(document.querySelectorAll("svg.founder-mark, svg.art-seal"));
    return icons.length === 2 && icons.every((icon) => {
      const use = icon.querySelector("use");
      return use && use.getBBox().width > 0 && use.getBBox().height > 0;
    });
  });
  assert.match(iconSvgSource, /fill="var\(--logo-ink,#536B5D\)"/, "The SVG main fill must retain its current color fallback");
  assert.match(iconSvgSource, /fill="var\(--logo-sun,#D4AF37\)"/, "The SVG accent fill must retain its current color fallback");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));

  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await page.waitForTimeout(250);
      await page.waitForFunction(() => {
        const card = document.querySelector("#toolsSlider .tool-card-link");
        return card && getComputedStyle(card).color === getComputedStyle(card.querySelector("h3")).color;
      }, null, { timeout: 3000 });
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
          return activeButton.width === "26px" && activeButton.height === "24px" &&
            inactiveButton.width === "14px" && inactiveButton.height === "24px" &&
            activeRect.width === 26 && activeRect.height === 24 &&
            inactiveRect.width === 14 && inactiveRect.height === 24 &&
            activeStyle.width === "18px" && activeStyle.height === "6px" &&
            inactiveStyle.width === "6px" && inactiveStyle.height === "6px";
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
              markBorderColor: mark.borderTopColor,
              markBorderWidth: parseFloat(mark.borderTopWidth),
              markShadow: mark.boxShadow,
              buttonOutlineStyle: style.outlineStyle,
              markOutlineStyle: mark.outlineStyle,
              active: button.getAttribute("aria-current") === "true",
            };
          });
          const visibleMarkGaps = bounds.slice(1).map((dot, index) =>
            (bounds[index].width - bounds[index].mark[0]) / 2 +
            (dot.width - dot.mark[0]) / 2,
          );
          const controls = Array.from(shell.querySelectorAll("[data-prev], [data-next], [data-autoplay-toggle]"))
            .map((button) => {
              const rect = button.getBoundingClientRect();
              return { width: rect.width, height: rect.height, hidden: button.hidden };
            });
          return {
            id: shell.id,
            dotBackground: shell.id === "toolsSlider"
              ? getComputedStyle(document.querySelector(".tools-panel")).backgroundColor
              : getComputedStyle(document.body).backgroundColor,
            scrollbarDelta: track.offsetHeight - track.clientHeight,
            scrollbarWidth: getComputedStyle(track).scrollbarWidth,
            webkitScrollbar: getComputedStyle(track, "::-webkit-scrollbar").display,
            expectedPositions: positions,
            dotMeasurements: bounds,
            visibleMarkGaps,
            controls,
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
        const toolDots = document.querySelector('#toolsSlider .slider-dot:not([aria-current="true"])') ||
          document.querySelector("#toolsSlider .slider-dot");
        const activeToolDot = document.querySelector('#toolsSlider .slider-dot[aria-current="true"]');
        const brandIcons = Array.from(document.querySelectorAll("svg.founder-mark, svg.art-seal")).map((icon) => {
          const rect = icon.getBoundingClientRect();
          const use = icon.querySelector("use");
          const style = getComputedStyle(icon);
          const artwork = use.getBBox();
          return {
            className: icon.className.baseVal,
            width: icon.getAttribute("width"),
            height: icon.getAttribute("height"),
            viewBox: icon.getAttribute("viewBox"),
            href: use.getAttribute("href"),
            ariaHidden: icon.getAttribute("aria-hidden"),
            focusable: icon.getAttribute("focusable"),
            color: style.color,
            background: style.backgroundColor,
            logoInk: style.getPropertyValue("--logo-ink").trim(),
            logoSun: style.getPropertyValue("--logo-sun").trim(),
            box: [rect.width, rect.height],
            artworkBox: [artwork.width, artwork.height],
          };
        });
        const remainingLogoLetters = document.querySelectorAll(".founder-mark:not(svg), .art-seal:not(svg)").length;
        const textTargets = Array.from(document.querySelectorAll(
          ".hero h1, .section-heading h2, .contact-copy h2, .contact-copy p, .contact-lines strong, .journal-body h3, .journal-body p, .tool-card h3, .tool-card p, .footer-inner nav a",
        ));
        return {
          width: innerWidth,
          theme: value,
          documentWidth: root.scrollWidth,
          clientWidth: root.clientWidth,
          tracks,
          brandIcons,
          remainingLogoLetters,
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
          inactiveToolDotBorderWidth: getComputedStyle(toolDots, "::before").borderWidth,
          activeToolDotBackground: getComputedStyle(activeToolDot, "::before").backgroundColor,
          clippedText: textTargets
            .filter((element) => element.scrollWidth > element.clientWidth + 1)
            .map((element) => (element.innerText || element.textContent).trim()),
        };
      }, theme);

      assert.ok(result.documentWidth <= result.clientWidth, `Page overflow at ${width}px (${theme})`);
      assert.equal(result.brandIcons.length, 2, `Both Yusraah icon instances must use the shared SVG at ${width}px (${theme})`);
      assert.equal(result.remainingLogoLetters, 0, `A plain Y logo stand-in remains at ${width}px (${theme})`);
      assert.deepEqual(result.brandIcons.map((icon) => [icon.width, icon.height]), [["40", "44"], ["58", "58"]], `Icon dimensions must remain unchanged at ${width}px (${theme})`);
      const expectedIconColor = theme === "dark" ? "rgb(241, 235, 227)" : "rgb(83, 107, 93)";
      const expectedIconBackground = theme === "dark" ? "rgb(36, 31, 27)" : "rgb(246, 245, 241)";
      assert.ok(result.brandIcons.every((icon) =>
        icon.width === String(icon.box[0]) && icon.height === String(icon.box[1]) &&
        icon.viewBox === "0 0 512 736" && icon.href === "images/yusraah-icon.svg" &&
        icon.ariaHidden === "true" && icon.focusable === "false" &&
        icon.artworkBox[0] > 0 && icon.artworkBox[1] > 0 &&
        icon.color === expectedIconColor && icon.background === expectedIconBackground &&
        icon.logoInk === "currentColor" && icon.logoSun === "#d4af37" &&
        contrastRatio(icon.color, icon.background) >= 3,
      ), `Yusraah icons must load with theme-aware fills, contrast, and unchanged dimensions at ${width}px (${theme}): ${JSON.stringify(result.brandIcons)}`);
      assert.equal(result.toolCardColor, result.toolCardHeadingColor, `Tool-card link text should use the card theme at ${width}px (${theme})`);
      assert.notEqual(result.toolCardBackground, result.toolPanelBackground, `Tool cards should be distinct from the dark panel at ${width}px (${theme})`);
      assert.notEqual(result.inactiveToolDotBackground, result.activeToolDotBackground, `Active tool dots should use the accent color at ${width}px (${theme})`);
      assert.equal(result.inactiveToolDotBorderWidth, "0px", `Inactive tool dots must not show a border at ${width}px (${theme})`);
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
        assert.equal(track.dotMeasurements.length, track.expectedPositions.length, `${track.id} dot count must equal distinct snap positions`);
        assert.equal(track.dotsHidden, false, `${track.id} dot indicator should remain visible`);
        assert.equal(track.controlsHidden, false, `${track.id} arrow and autoplay controls should remain visible`);
        assert.equal(track.activeDotCount, 1, `${track.id} must have exactly one active dot`);
        assert.ok(track.dotMeasurements.every((dot) =>
          dot.width === (dot.active ? 26 : 14) && dot.height === 24 &&
          parseFloat(dot.minWidth) === (dot.active ? 26 : 14) && dot.minHeight === "24px" &&
          dot.padding === "0px" && dot.borderWidth === "0px" &&
          dot.background === "rgba(0, 0, 0, 0)" && dot.shadow === "none" &&
          dot.flex === "0 0 auto" && dot.mark[0] === (dot.active ? 18 : 6) &&
          dot.mark[1] === 6 && dot.markBorderWidth === 0 && dot.markShadow === "none" &&
          dot.buttonOutlineStyle === "none" && dot.markOutlineStyle === "none",
        ), `${track.id} dot button/mark dimensions differ from the specification: ${JSON.stringify(track.dotMeasurements)}`);
        assert.equal(track.dotGap, "0px", `${track.id} dot buttons must have no gap`);
        assert.ok(track.visibleMarkGaps.every((gap) => gap === 8), `${track.id} visible dots should have an 8px gap`);
        assert.deepEqual(track.controls.map((control) => [control.width, control.height, control.hidden]),
          [[44, 44, false], [44, 44, false], [44, 44, false]],
          `${track.id} arrows and pause/play control must remain visible 44px targets`);
        for (let first = 0; first < track.dotMeasurements.length; first += 1) {
          for (let second = first + 1; second < track.dotMeasurements.length; second += 1) {
            const a = track.dotMeasurements[first];
            const b = track.dotMeasurements[second];
            assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `${track.id} dot hit areas overlap`);
          }
        }
      }
      for (const sliderId of ["journalSlider", "toolsSlider"]) {
        const dot = page.locator(`#${sliderId} .slider-dot:not([aria-current="true"])`).first();
        await dot.hover();
        const hoverStyle = await dot.evaluate((button) => {
          const mark = getComputedStyle(button, "::before");
          const style = getComputedStyle(button);
          return {
            borderWidth: parseFloat(mark.borderTopWidth) || 0,
            markOutline: mark.outlineStyle || "none",
            markShadow: mark.boxShadow || "none",
            buttonOutline: style.outlineStyle || "none",
            buttonShadow: style.boxShadow || "none",
          };
        });
        assert.deepEqual(hoverStyle, {
          borderWidth: 0, markOutline: "none", markShadow: "none", buttonOutline: "none", buttonShadow: "none",
        }, `${sliderId} hovered dot must have no border, outline, or shadow at ${width}px (${theme})`);
        await dot.click();
        const clickStyle = await dot.evaluate((button) => {
          const mark = getComputedStyle(button, "::before");
          const style = getComputedStyle(button);
          return {
            borderWidth: parseFloat(mark.borderTopWidth) || 0,
            markOutline: mark.outlineStyle || "none",
            markShadow: mark.boxShadow || "none",
            buttonOutline: style.outlineStyle || "none",
            buttonShadow: style.boxShadow || "none",
          };
        });
        assert.deepEqual(clickStyle, hoverStyle, `${sliderId} mouse-clicked dot must have no decorative outline at ${width}px (${theme})`);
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
        brandIcons: result.brandIcons,
        remainingLogoLetters: result.remainingLogoLetters,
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
            fill: dot.markBackground,
            borderColor: dot.markBorderColor,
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
      assert.equal(await page.locator("#journalSlider .slider-dot").count(), 1, `Single-position journal must keep its one matching dot at ${width}px (${theme})`);
      assert.equal(await page.locator("#journalSlider .slider-dots").isVisible(), true, `Single-position journal dot should remain visible at ${width}px (${theme})`);
      assert.equal(await page.locator("#journalSlider .slider-controls").isVisible(), true, `Single-position journal controls should remain visible at ${width}px (${theme})`);
      assert.equal(await page.locator("#journalSlider [data-autoplay-toggle]").isDisabled(), true, `Single-position journal autoplay should be disabled at ${width}px (${theme})`);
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
  const themeDocumentTime = await page.evaluate(() => performance.timeOrigin);
  await page.locator("#themeToggle").click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark", "Theme toggle did not enable dark mode");
  assertIconThemeStyles(await readIconThemeStyles(page), "dark", "In-page dark theme toggle");
  await page.locator("#themeToggle").click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "light", "Theme toggle did not restore light mode");
  assertIconThemeStyles(await readIconThemeStyles(page), "light", "In-page light theme toggle");
  assert.equal(await page.evaluate(() => performance.timeOrigin), themeDocumentTime, "Changing themes must not reload the page");

  for (const { savedTheme, systemTheme, toggledTheme } of [
    { savedTheme: "dark", systemTheme: "light", toggledTheme: "light" },
    { savedTheme: "light", systemTheme: "dark", toggledTheme: "dark" },
  ]) {
    const themePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
    themePage.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    themePage.on("pageerror", (error) => consoleErrors.push(error.message));
    themePage.on("requestfailed", (request) => failedRequests.push(request.url()));
    themePage.on("response", (response) => {
      if (new URL(response.url()).origin === localOrigin && response.status() >= 400) {
        failedRequests.push(`${response.status()} ${response.url()}`);
      }
    });
    await themePage.emulateMedia({ colorScheme: systemTheme, reducedMotion: "no-preference" });
    await themePage.addInitScript((theme) => window.localStorage.setItem("portfolio-theme", theme), savedTheme);
    await themePage.goto(target, { waitUntil: "domcontentloaded" });
    await themePage.waitForFunction(() => Array.from(document.querySelectorAll("svg.founder-mark, svg.art-seal"))
      .every((icon) => {
        const use = icon.querySelector("use");
        return use && use.getBBox().width > 0 && use.getBBox().height > 0;
      }));
    assert.equal(await themePage.locator("html").getAttribute("data-theme"), savedTheme, "A saved theme must override the OS theme on first load");
    assert.equal(await themePage.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches), systemTheme === "dark", "The simulated OS theme was not applied");
    const initialIconStyles = await readIconThemeStyles(themePage);
    assertIconThemeStyles(initialIconStyles, savedTheme, `First load with saved ${savedTheme} theme and ${systemTheme} OS theme`);
    assert.ok(initialIconStyles.every((icon) => icon.transitionDuration.includes("0.25s")), "Icons must match the site's 250 ms theme transition");
    const documentTime = await themePage.evaluate(() => performance.timeOrigin);
    await themePage.locator("#themeToggle").click();
    await themePage.waitForFunction((theme) => Array.from(document.querySelectorAll("svg.founder-mark, svg.art-seal"))
      .every((icon) => {
        const style = getComputedStyle(icon);
        return style.color === (theme === "dark" ? "rgb(241, 235, 227)" : "rgb(83, 107, 93)") &&
          style.backgroundColor === (theme === "dark" ? "rgb(36, 31, 27)" : "rgb(246, 245, 241)");
      }),
    toggledTheme);
    const toggledIconStyles = await readIconThemeStyles(themePage);
    assertIconThemeStyles(toggledIconStyles, toggledTheme, `Toggle to ${toggledTheme} without reload`);
    assert.equal(await themePage.evaluate(() => performance.timeOrigin), documentTime, "The saved-theme test toggle must not reload the page");
    await themePage.emulateMedia({ reducedMotion: "reduce" });
    assert.ok((await readIconThemeStyles(themePage)).every((icon) => icon.transitionDuration === "0s"), "Icon transitions must be disabled for reduced motion");
    iconThemeResults.push({ savedTheme, systemTheme, initialIconStyles, toggledTheme, toggledIconStyles, reducedMotion: "none" });
    await themePage.close();
  }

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
      pageTitle: document.title,
      metaDescription: document.querySelector('meta[name="description"]')?.content || "",
      canonicalLinks: Array.from(document.querySelectorAll('link[rel="canonical"]'), (link) => link.href),
      openGraph: {
        siteName: document.querySelector('meta[property="og:site_name"]')?.content || "",
        locale: document.querySelector('meta[property="og:locale"]')?.content || "",
        title: document.querySelector('meta[property="og:title"]')?.content || "",
        description: document.querySelector('meta[property="og:description"]')?.content || "",
        url: document.querySelector('meta[property="og:url"]')?.content || "",
        image: document.querySelector('meta[property="og:image"]')?.content || "",
        imageType: document.querySelector('meta[property="og:image:type"]')?.content || "",
      },
      twitter: {
        title: document.querySelector('meta[name="twitter:title"]')?.content || "",
        description: document.querySelector('meta[name="twitter:description"]')?.content || "",
        image: document.querySelector('meta[name="twitter:image"]')?.content || "",
      },
      h1s: Array.from(document.querySelectorAll("h1"), (heading) => heading.textContent.replace(/\s+/g, " ").trim()),
      headingLevels: Array.from(document.querySelectorAll("h1, h2, h3, h4, h5, h6"), (heading) => Number(heading.tagName.slice(1))),
      images: Array.from(document.images, (image) => ({
        className: image.className,
        alt: image.getAttribute("alt"),
        width: image.getAttribute("width"),
        height: image.getAttribute("height"),
        loading: image.getAttribute("loading"),
        fetchPriority: image.getAttribute("fetchpriority"),
      })),
      journalCards: Array.from(document.querySelectorAll("#journalSlider .journal-card"), (card) => ({
        tag: card.tagName,
        links: card.querySelectorAll("a").length,
      })),
      jsonLd: Array.from(document.querySelectorAll('script[type="application/ld+json"]'), (script) => JSON.parse(script.textContent)),
      icons: Array.from(document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]'), (link) => ({
        rel: link.rel,
        href: link.getAttribute("href"),
        sizes: link.getAttribute("sizes"),
        type: link.getAttribute("type"),
      })),
      socialUrls: Array.from(document.querySelectorAll("#contact .social-links a"), (link) => link.href),
      visibleSkills: Array.from(document.querySelectorAll("#skills .skill-card li > span:first-child"), (skill) => skill.textContent.trim()),
      visibleLanguages: document.querySelector(".hero-meta span:last-child").textContent.split("·").map((language) => language.trim()),
      visibleEducation: Array.from(document.querySelectorAll("#education .education-item p"), (item) => item.textContent.trim()),
      journalCardsLinked: Array.from(document.querySelectorAll("#journalSlider .journal-card a")).length,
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
  assert.ok(structure.pageTitle.length <= 60, `Search title is too long: ${structure.pageTitle.length}`);
  assert.ok(structure.pageTitle.includes("Md. Shafekul Abid Chowdhury") && /Organizer/i.test(structure.pageTitle) &&
    structure.pageTitle.includes("Kushtia") && structure.pageTitle.includes("Yusraah"), "Search title must name the person, role, location, and project");
  assert.ok(structure.metaDescription.length >= 140 && structure.metaDescription.length <= 155, `Search description length is ${structure.metaDescription.length}`);
  assert.match(structure.metaDescription, /Md\. Shafekul Abid Chowdhury.*Community Hub Organizer.*Kushtia.*Yusraah/);
  assert.deepEqual(structure.canonicalLinks, ["https://abidshafee.github.io/"], "There must be exactly one canonical URL");
  assert.equal(structure.openGraph.siteName, "Shafekul Abid");
  assert.equal(structure.openGraph.locale, "en_US");
  assert.equal(structure.openGraph.title, structure.pageTitle);
  assert.equal(structure.openGraph.description, structure.metaDescription);
  assert.equal(structure.openGraph.url, structure.canonicalLinks[0]);
  assert.equal(structure.openGraph.image, "https://abidshafee.github.io/images/portfolio-share.webp");
  assert.equal(structure.openGraph.imageType, "image/webp");
  assert.equal(structure.twitter.title, structure.pageTitle);
  assert.equal(structure.twitter.description, structure.metaDescription);
  assert.equal(structure.twitter.image, "https://abidshafee.github.io/images/portfolio-share.webp");
  assert.deepEqual(structure.h1s, ["Md. Shafekul Abid Chowdhury"], "The page must have one full-name h1");
  assert.ok(structure.headingLevels.every((level, index, levels) => index === 0 || level <= levels[index - 1] + 1), "Heading levels must not skip");
  assert.ok(structure.images.every((image) => image.alt !== null && image.width && image.height), "Every image needs alt text and explicit dimensions");
  const heroPortrait = structure.images.find((image) => image.alt === "Portrait of Md. Shafekul Abid Chowdhury");
  assert.ok(heroPortrait, "The hero portrait must be present");
  assert.equal(heroPortrait.fetchPriority, "high", "The hero portrait must load with high priority");
  assert.equal(heroPortrait.loading, "eager", "The hero portrait must not be lazy-loaded");
  assert.ok(structure.images
    .filter((image) => image !== heroPortrait)
    .every((image) => image.loading === "lazy"), "Below-fold images must lazy-load");
  assert.equal(structure.journalCardsLinked, 0, "Unpublished journal cards must not link to article placeholders");
  assert.ok(structure.journalCards.every((card) => card.tag !== "A" && card.links === 0), "Unpublished journal cards must remain non-links");
  assert.equal(structure.jsonLd.length, 1, "Use exactly one JSON-LD block");
  const graph = structure.jsonLd[0]["@graph"];
  assert.deepEqual(graph.map((entity) => entity["@type"]), ["WebSite", "ProfilePage", "Person"], "Structured data should contain only the requested graph entities");
  const [website, profilePage, person] = graph;
  assert.equal(website.name, "Shafekul Abid");
  assert.equal(website.alternateName, "Md. Shafekul Abid Chowdhury");
  assert.equal(website.url, structure.canonicalLinks[0]);
  assert.equal(profilePage.url, structure.canonicalLinks[0]);
  assert.equal(profilePage.name, structure.h1s[0]);
  assert.equal(profilePage.dateModified, "2027-01-02");
  assert.deepEqual(profilePage.mainEntity, { "@id": person["@id"] });
  assert.equal(person.name, structure.h1s[0]);
  assert.equal(person.alternateName, "Shafekul Abid");
  assert.equal(person.jobTitle, "Community Hub Organizer");
  assert.match(person.description, /Community Hub Organizer.*child protection programme.*IT infrastructure.*database systems.*visual design/);
  assert.deepEqual(person.address, {
    "@type": "PostalAddress",
    addressLocality: "Kushtia",
    addressCountry: "BD",
  });
  assert.deepEqual(person.knowsLanguage, structure.visibleLanguages);
  assert.deepEqual(person.knowsAbout, structure.visibleSkills);
  assert.ok(person.alumniOf.every((school) => structure.visibleEducation.some((text) => text.includes(school.name))),
    "Each structured education entity must appear in the visible education section");
  assert.equal(person.image, "https://abidshafee.github.io/images/shafekul-abid.webp");
  assert.deepEqual(person.sameAs, [
    "https://github.com/abidshafee",
    "https://www.linkedin.com/in/shafekul-abid-7a0bba36b/",
    "https://medium.com/@abidshafee",
    "https://leetcode.com/Shafekul/",
  ]);
  const siteFiles = await page.evaluate(async () => {
    const [robotsResponse, sitemapResponse, shareImageResponse] = await Promise.all([
      fetch("robots.txt"),
      fetch("sitemap.xml"),
      fetch("images/portfolio-share.webp"),
    ]);
    const robots = await robotsResponse.text();
    const sitemapText = await sitemapResponse.text();
    const sitemap = new DOMParser().parseFromString(sitemapText, "application/xml");
    const parseError = sitemap.querySelector("parsererror");
    const shareImageBitmap = await createImageBitmap(await shareImageResponse.blob());
    const shareImage = {
      status: shareImageResponse.status,
      type: shareImageResponse.headers.get("content-type"),
      width: shareImageBitmap.width,
      height: shareImageBitmap.height,
    };
    shareImageBitmap.close();
    const icons = await Promise.all(["favicon-48.png", "apple-touch-icon.png"].map((source) =>
      new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve({ source, width: image.naturalWidth, height: image.naturalHeight });
        image.onerror = () => reject(new Error(`Could not load ${source}`));
        image.src = source;
      }),
    ));
    return {
      robotsStatus: robotsResponse.status,
      sitemapStatus: sitemapResponse.status,
      robots,
      sitemapError: parseError?.textContent || "",
      sitemapUrls: Array.from(sitemap.querySelectorAll("url"), (url) => ({
        location: url.querySelector("loc")?.textContent.trim(),
        lastModified: url.querySelector("lastmod")?.textContent.trim(),
      })),
      shareImage,
      icons,
      unnamedLinks: Array.from(document.querySelectorAll("a"), (link) =>
        link.getAttribute("aria-label") || link.innerText.trim() || link.querySelector("img")?.alt || "",
      ).filter((label) => !label),
      decorativeLogoHidden: document.querySelector(".founder-mark")?.getAttribute("aria-hidden"),
      decorativeLogoFocusable: document.querySelector(".founder-mark")?.getAttribute("focusable"),
      projectLogoParentHidden: document.querySelector(".art-seal")?.closest(".yusraah-art").getAttribute("aria-hidden"),
      decorativeJournalArt: Array.from(document.querySelectorAll(".journal-art"), (art) => art.getAttribute("aria-hidden")),
    };
  });
  assert.equal(siteFiles.robotsStatus, 200);
  assert.match(siteFiles.robots, /^User-agent:\s*\*/m);
  assert.match(siteFiles.robots, /Allow:\s*\/\s*$/m);
  assert.match(siteFiles.robots, /Sitemap:\s*https:\/\/abidshafee\.github\.io\/sitemap\.xml/);
  assert.equal(siteFiles.sitemapStatus, 200);
  assert.equal(siteFiles.sitemapError, "", "Sitemap XML must parse without errors");
  assert.deepEqual(siteFiles.sitemapUrls, [{ location: "https://abidshafee.github.io/", lastModified: "2027-01-02" }]);
  assert.deepEqual(siteFiles.shareImage, { status: 200, type: "image/webp", width: 1200, height: 630 }, "The share-card WebP must load at the published dimensions");
  assert.deepEqual(siteFiles.icons, [
    { source: "favicon-48.png", width: 48, height: 48 },
    { source: "apple-touch-icon.png", width: 180, height: 180 },
  ]);
  assert.deepEqual(siteFiles.unnamedLinks, [], "Every link must have descriptive accessible text");
  assert.equal(siteFiles.decorativeLogoHidden, "true", "The decorative Yusraah icon must be hidden from assistive technology");
  assert.equal(siteFiles.decorativeLogoFocusable, "false", "The decorative Yusraah icon must not be keyboard focusable");
  assert.equal(siteFiles.projectLogoParentHidden, "true", "The project-card artwork must remain decorative");
  assert.ok(siteFiles.decorativeJournalArt.every((value) => value === "true"), "Journal art should be decorative");
  assert.ok(structure.icons.some((icon) => icon.rel === "icon" && icon.href === "favicon.svg" && icon.type === "image/svg+xml"));
  assert.ok(structure.icons.some((icon) => icon.rel === "icon" && icon.href === "favicon-48.png" && icon.sizes === "48x48"));
  assert.ok(structure.icons.some((icon) => icon.rel === "apple-touch-icon" && icon.href === "apple-touch-icon.png" && icon.sizes === "180x180"));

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
  await journalTrack.evaluate((track) => new Promise((resolve) => {
    var previousLeft = track.scrollLeft;
    var stableFrames = 0;
    function waitForNativeScroll() {
      if (Math.abs(track.scrollLeft - previousLeft) < 0.5) {
        stableFrames += 1;
      } else {
        stableFrames = 0;
      }
      previousLeft = track.scrollLeft;
      if (stableFrames >= 4) {
        resolve();
      } else {
        requestAnimationFrame(waitForNativeScroll);
      }
    }
    requestAnimationFrame(waitForNativeScroll);
  }));
  await journalTrack.evaluate((track) => { track.scrollLeft = track.scrollWidth - track.clientWidth; });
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
    let focusedDots = 0;
    for (let step = 0; step < 100; step += 1) {
      await page.keyboard.press("Tab");
      const state = await page.evaluate(() => {
        const element = document.activeElement;
        const controls = Array.from(document.querySelectorAll("a[href], button, [tabindex]:not([tabindex='-1'])"));
        const style = getComputedStyle(element);
        return {
          index: controls.indexOf(element),
          isDot: element.matches(".slider-dot"),
          outlineStyle: style.outlineStyle,
          outlineWidth: parseFloat(style.outlineWidth),
        };
      });
      if (state.index < 0 || seen.has(state.index)) break;
      seen.add(state.index);
      assert.ok(state.outlineStyle !== "none" && state.outlineWidth >= 2, `Focus indicator missing at control ${state.index} (${theme})`);
      if (state.isDot) focusedDots += 1;
    }
    assert.ok(seen.size > 0, `No keyboard-focusable controls found in ${theme} theme`);
    assert.ok(focusedDots > 0, `Slider dots need a keyboard-visible focus ring in ${theme} theme`);
    focusResults.push({ theme, controlsChecked: seen.size, focusedDots });
  }

  const touchDotPage = await browser.newPage({
    viewport: { width: 360, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  touchDotPage.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  touchDotPage.on("pageerror", (error) => consoleErrors.push(error.message));
  await touchDotPage.emulateMedia({ reducedMotion: "reduce" });
  await touchDotPage.goto(target, { waitUntil: "networkidle" });
  for (const width of [360, 768, 1440]) {
    await touchDotPage.setViewportSize({ width, height: 844 });
    for (const theme of ["light", "dark"]) {
      await touchDotPage.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await touchDotPage.waitForTimeout(200);
      for (const sliderId of ["journalSlider", "toolsSlider"]) {
        const dot = touchDotPage.locator(`#${sliderId} .slider-dot:not([aria-current="true"])`).nth(0);
        await dot.tap();
        const style = await dot.evaluate((button) => {
          const mark = getComputedStyle(button, "::before");
          const buttonStyle = getComputedStyle(button);
          return {
            borderWidth: parseFloat(mark.borderTopWidth) || 0,
            markOutline: mark.outlineStyle || "none",
            markShadow: mark.boxShadow || "none",
            buttonOutline: buttonStyle.outlineStyle || "none",
            buttonShadow: buttonStyle.boxShadow || "none",
          };
        });
        assert.deepEqual(style, {
          borderWidth: 0, markOutline: "none", markShadow: "none", buttonOutline: "none", buttonShadow: "none",
        }, `${sliderId} touch-clicked dot must have no decorative outline at ${width}px (${theme})`);
      }
    }
  }
  await touchDotPage.close();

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

  const slideMotionResults = [];
  const motionPage = await browser.newPage({ viewport: { width: 360, height: 844 } });
  motionPage.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  motionPage.on("pageerror", (error) => consoleErrors.push(error.message));
  motionPage.on("requestfailed", (request) => failedRequests.push(request.url()));
  motionPage.on("response", (response) => {
    if (new URL(response.url()).origin === localOrigin && response.status() >= 400) {
      failedRequests.push(`${response.status()} ${response.url()}`);
    }
  });
  await motionPage.emulateMedia({ reducedMotion: "no-preference" });
  await motionPage.goto(target, { waitUntil: "networkidle" });
  async function waitForMotionPosition(id, index) {
    await motionPage.waitForFunction(({ sliderId, pageIndex }) => {
      const slider = document.getElementById(sliderId);
      const track = slider.querySelector("[data-track]");
      const dots = Array.from(slider.querySelectorAll(".slider-dot"));
      return dots.findIndex((dot) => dot.getAttribute("aria-current") === "true") === pageIndex &&
        getComputedStyle(track).scrollSnapType !== "none" && track.style.opacity === "";
    }, { sliderId: id, pageIndex: index });
  }
  async function resetMotionTrack(id) {
    await motionPage.locator(`#${id} [data-track]`).evaluate((track) => track.scrollTo({ left: 0, behavior: "instant" }));
    await motionPage.waitForFunction((sliderId) =>
      document.querySelector(`#${sliderId} .slider-dot[aria-current="true"]`)?.getAttribute("aria-label") ===
        `Go to carousel position 1 of ${document.querySelectorAll(`#${sliderId} .slider-dot`).length}`,
    id);
  }
  for (const width of [360, 768, 1440]) {
    await motionPage.setViewportSize({ width, height: 844 });
    for (const theme of ["light", "dark"]) {
      await motionPage.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await motionPage.waitForTimeout(180);
      for (const id of ["journalSlider", "toolsSlider"]) {
        await motionPage.evaluate((sliderId) => {
          const rect = document.getElementById(sliderId).getBoundingClientRect();
          window.scrollTo({ top: window.scrollY + rect.top + rect.height / 2 - innerHeight / 2, behavior: "instant" });
        }, id);
        const autoplay = motionPage.locator(`#${id} [data-autoplay-toggle]`);
        if (await autoplay.getAttribute("aria-pressed") === "true") {
          await autoplay.evaluate((button) => button.click());
        }
        await motionPage.mouse.move(1, 1);
        await resetMotionTrack(id);
        const track = motionPage.locator(`#${id} [data-track]`);
        await track.evaluate((element) => {
          element.__motionSamples = [];
          function sample(time) {
            const snap = getComputedStyle(element).scrollSnapType;
            if (snap === "none" || element.__motionSamples.length > 0) {
              element.__motionSamples.push({ time, left: element.scrollLeft, snap });
            }
            if (element.__motionSamples.length === 0 || snap === "none") {
              requestAnimationFrame(sample);
            }
          }
          requestAnimationFrame(sample);
        });
        const pageScrollBefore = await motionPage.evaluate(() => window.scrollY);
        await motionPage.locator(`#${id} [data-next]`).evaluate((button) => button.click());
        await motionPage.waitForFunction((sliderId) =>
          getComputedStyle(document.querySelector(`#${sliderId} [data-track]`)).scrollSnapType === "none",
        id);
        await waitForMotionPosition(id, 1);
        const motion = await track.evaluate((element) => {
          const samples = element.__motionSamples;
          const changes = samples.slice(1).map((sample, index) => sample.left - samples[index].left);
          return {
            samples: samples.length,
            duration: samples.length > 1 ? samples[samples.length - 1].time - samples[0].time : 0,
            direction: Math.sign(samples[samples.length - 1].left - samples[0].left),
            singleDirection: changes.every((change) => change >= -0.5),
            maxStep: Math.max(0, ...changes.map(Math.abs)),
            finalStep: changes.length ? Math.abs(changes[changes.length - 1]) : Infinity,
            finalLeft: element.scrollLeft,
            expectedLeft: (() => {
              const maxScroll = Math.max(0, element.scrollWidth - element.clientWidth);
              const padding = parseFloat(getComputedStyle(element).scrollPaddingInlineStart) || 0;
              const trackLeft = element.getBoundingClientRect().left + element.clientLeft;
              const slide = Array.from(element.children).filter((child) => !child.hidden)[1];
              return Math.min(maxScroll, Math.max(0,
                slide.getBoundingClientRect().left - trackLeft + element.scrollLeft - padding,
              ));
            })(),
            scrollSnapType: getComputedStyle(element).scrollSnapType,
          };
        });
        assert.ok(motion.samples >= 15, `${id} needs many intermediate scroll samples at ${width}px (${theme}): ${motion.samples}`);
        assert.ok(motion.duration >= 600 && motion.duration <= 850, `${id} slide should take about 700ms at ${width}px (${theme}): ${motion.duration}ms`);
        assert.equal(motion.direction, 1, `${id} slide should move in one forward direction at ${width}px (${theme})`);
        assert.ok(motion.singleDirection, `${id} slide reversed direction at ${width}px (${theme})`);
        assert.ok(motion.finalStep <= 2, `${id} jumped when restoring scroll snap at ${width}px (${theme}): ${motion.finalStep}px`);
        assert.ok(Math.abs(motion.finalLeft - motion.expectedLeft) <= 1, `${id} did not land exactly on its snap position at ${width}px (${theme})`);
        assert.notEqual(motion.scrollSnapType, "none", `${id} must restore scroll snap when a slide ends at ${width}px (${theme})`);
        assert.equal(await motionPage.evaluate(() => window.scrollY), pageScrollBefore, `${id} slide moved the page at ${width}px (${theme})`);

        const cancellationResults = [];
        for (const input of ["click", "touch", "wheel", "drag"]) {
          await resetMotionTrack(id);
          await motionPage.locator(`#${id} [data-next]`).evaluate((button) => button.click());
          await motionPage.waitForFunction((sliderId) =>
            getComputedStyle(document.querySelector(`#${sliderId} [data-track]`)).scrollSnapType === "none",
          id);
          const interruptedAt = await track.evaluate((element, kind) => new Promise((resolve) => {
            requestAnimationFrame(() => {
              const maxScroll = Math.max(0, element.scrollWidth - element.clientWidth);
              const padding = parseFloat(getComputedStyle(element).scrollPaddingInlineStart) || 0;
              const trackLeft = element.getBoundingClientRect().left + element.clientLeft;
              const positions = Array.from(element.children).filter((child) => !child.hidden)
                .map((slide) => Math.min(maxScroll, Math.max(0,
                  slide.getBoundingClientRect().left - trackLeft + element.scrollLeft - padding,
                )));
              const state = {
                left: element.scrollLeft,
                width: element.clientWidth,
                nearest: positions.reduce((closest, position) =>
                  Math.abs(position - element.scrollLeft) < Math.abs(closest - element.scrollLeft) ? position : closest, positions[0]),
              };
              if (kind === "click") {
                element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
              } else if (kind === "touch") {
                element.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 7, pointerType: "touch" }));
                window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 7, pointerType: "touch" }));
              } else if (kind === "wheel") {
                element.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaX: 20 }));
              } else {
                element.dispatchEvent(new Event("dragstart", { bubbles: true, cancelable: true }));
                window.dispatchEvent(new Event("dragend"));
              }
              resolve(state);
            });
          }), input);
          assert.ok(interruptedAt.left >= 0 && interruptedAt.left < interruptedAt.width / 2, `${id} input must interrupt a slide before it reaches the next snap point: ${interruptedAt.left}px of ${interruptedAt.width}px`);
          const snapAfterInput = await track.evaluate((element) => getComputedStyle(element).scrollSnapType);
          assert.notEqual(snapAfterInput, "none", `${id} animation did not cancel immediately on ${input} at ${width}px (${theme})`);
          await track.evaluate((element) => {
            element.__stableLeft = element.scrollLeft;
            element.__stableFrames = 0;
          });
          await motionPage.waitForFunction((sliderId) => {
            const element = document.querySelector(`#${sliderId} [data-track]`);
            if (Math.abs(element.scrollLeft - element.__stableLeft) < 0.5) {
              element.__stableFrames += 1;
            } else {
              element.__stableFrames = 0;
            }
            element.__stableLeft = element.scrollLeft;
            return element.__stableFrames >= 4;
          }, id, { polling: "raf", timeout: 3000 });
          const afterInput = await track.evaluate((element) => element.scrollLeft);
          assert.ok(Math.abs(afterInput - interruptedAt.nearest) <= 5, `${id} did not settle at the nearest snap point after ${input} cancelled it at ${width}px (${theme}): ${interruptedAt.left} -> ${afterInput}`);
          cancellationResults.push(input);
        }

        await resetMotionTrack(id);
        await motionPage.locator(`#${id} [data-next]`).evaluate((button) => button.click());
        await motionPage.waitForFunction((sliderId) =>
          document.querySelector(`#${sliderId} .slider-dot[aria-current="true"]`)?.getAttribute("aria-label") ===
            `Go to carousel position 2 of ${document.querySelectorAll(`#${sliderId} .slider-dot`).length}`,
        id);
        await motionPage.locator(`#${id} [data-next]`).evaluate((button) => button.click());
        await waitForMotionPosition(id, 2);
        slideMotionResults.push({ slider: id, width, theme, samples: motion.samples, duration: motion.duration, maxStep: motion.maxStep, cancellations: cancellationResults, repeatedClickPosition: 2 });
      }
    }
  }
  await motionPage.close();

  const autoplayPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  autoplayPage.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  autoplayPage.on("pageerror", (error) => consoleErrors.push(error.message));
  autoplayPage.on("requestfailed", (request) => failedRequests.push(request.url()));
  autoplayPage.on("response", (response) => {
    if (new URL(response.url()).origin === localOrigin && response.status() >= 400) {
      failedRequests.push(`${response.status()} ${response.url()}`);
    }
  });
  await autoplayPage.addInitScript(() => {
    let now = 0;
    let sequence = 0;
    const timers = new Map();
    Date.now = () => now;
    window.setTimeout = (callback, delay) => {
      const id = ++sequence;
      timers.set(id, { callback, due: now + Math.max(0, Number(delay) || 0) });
      return id;
    };
    window.clearTimeout = (id) => timers.delete(id);
    window.__fakeClock = {
      advance(milliseconds) {
        const end = now + milliseconds;
        let executions = 0;
        while (true) {
          const next = Array.from(timers.entries())
            .filter(([, timer]) => timer.due <= end)
            .sort((first, second) => first[1].due - second[1].due)[0];
          if (!next) break;
          now = next[1].due;
          timers.delete(next[0]);
          next[1].callback();
          executions += 1;
          if (executions > 1000) throw new Error("Fake timer loop exceeded its safety limit");
        }
        now = end;
      },
      pending() {
        return Array.from(timers.values(), (timer) => ({ remaining: timer.due - now }));
      },
    };
  });
  await autoplayPage.emulateMedia({ reducedMotion: "no-preference" });
  await autoplayPage.goto(target, { waitUntil: "networkidle" });
  async function centerSlider(id) {
    await autoplayPage.evaluate((sliderId) => {
      const rect = document.getElementById(sliderId).getBoundingClientRect();
      window.scrollTo({ top: window.scrollY + rect.top + rect.height / 2 - innerHeight / 2, behavior: "instant" });
    }, id);
  }
  async function currentSliderIndex(id) {
    return autoplayPage.locator(`#${id} .slider-dot`).evaluateAll((dots) =>
      dots.findIndex((dot) => dot.getAttribute("aria-current") === "true"),
    );
  }
  async function waitForPosition(id, pageIndex) {
    await autoplayPage.waitForFunction(({ sliderId, index }) => {
      const slider = document.getElementById(sliderId);
      const track = slider.querySelector("[data-track]");
      const dots = Array.from(slider.querySelectorAll(".slider-dot"));
      return dots.findIndex((dot) => dot.getAttribute("aria-current") === "true") === index &&
        getComputedStyle(track).scrollSnapType !== "none" && track.style.opacity === "";
    }, { sliderId: id, index: pageIndex });
  }
  async function waitForTimer(delay) {
    await autoplayPage.waitForFunction((expectedDelay) =>
      window.__fakeClock.pending().some((timer) => timer.remaining === expectedDelay),
    delay, { timeout: 3000 });
    const timers = await autoplayPage.evaluate(() => window.__fakeClock.pending());
    assert.equal(timers.length, 1, "Only one autoplay/cooldown timer may be active for the visible slider");
  }
  for (const { id, delay } of [
    { id: "journalSlider", delay: 6000 },
    { id: "toolsSlider", delay: 5000 },
  ]) {
    await autoplayPage.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await centerSlider(id);
    await waitForTimer(delay);
    const initialScrollY = await autoplayPage.evaluate(() => window.scrollY);
    const positions = await autoplayPage.locator(`#${id} .slider-dot`).count();
    assert.ok(positions > 1, `${id} must have multiple positions for autoplay tests`);
    await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), delay - 1);
    assert.equal(await currentSliderIndex(id), 0, `${id} advanced before its interval elapsed`);
    await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), 1);
    await autoplayPage.waitForFunction((sliderId) =>
      getComputedStyle(document.querySelector(`#${sliderId} [data-track]`)).scrollSnapType === "none",
    id);
    assert.equal((await autoplayPage.evaluate(() => window.__fakeClock.pending())).length, 0, `${id} must not start its next wait during a slide`);
    await waitForPosition(id, 1);
    assert.equal(await currentSliderIndex(id), 1, `${id} did not advance at its configured interval`);
    assert.equal(await autoplayPage.evaluate(() => window.scrollY), initialScrollY, `${id} autoplay moved the page`);
    assert.equal((await autoplayPage.evaluate(() => window.__fakeClock.pending())).length, 1, `${id} scheduled duplicate timers`);
    await waitForTimer(delay);
    for (let index = 2; index < positions; index += 1) {
      await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), delay);
      await waitForPosition(id, index);
    }
    await autoplayPage.evaluate((sliderId) => {
      const track = document.querySelector(`#${sliderId} [data-track]`);
      window.__loopSamples = [];
      function sample(time) {
        const dots = Array.from(document.querySelectorAll(`#${sliderId} .slider-dot`));
        window.__loopSamples.push({
          time,
          left: track.scrollLeft,
          opacity: Number(getComputedStyle(track).opacity),
          snap: getComputedStyle(track).scrollSnapType,
          page: dots.findIndex((dot) => dot.getAttribute("aria-current") === "true"),
        });
        if (!(window.__loopSamples[window.__loopSamples.length - 1].page === 0 &&
          getComputedStyle(track).scrollSnapType !== "none" && track.style.opacity === "")) {
          window.requestAnimationFrame(sample);
        }
      }
      window.requestAnimationFrame(sample);
    }, id);
    await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), delay);
    assert.equal((await autoplayPage.evaluate(() => window.__fakeClock.pending())).length, 0, `${id} must wait for its loop fade to finish`);
    await waitForPosition(id, 0);
    await autoplayPage.waitForFunction(() => window.__loopSamples.some((sample) =>
      sample.page === 0 && sample.snap !== "none" && sample.opacity >= 0.99,
    ));
    const loopSamples = await autoplayPage.evaluate(() => window.__loopSamples);
    const fadeStartIndex = loopSamples.findIndex((sample) => sample.opacity < 0.99);
    assert.ok(fadeStartIndex >= 0, `${id} must start the loop fade`);
    const fadeMinimumIndex = loopSamples.reduce((minimum, sample, index) =>
      sample.opacity < loopSamples[minimum].opacity ? index : minimum, fadeStartIndex);
    const fadeEndIndex = loopSamples.findIndex((sample, index) =>
      index > fadeMinimumIndex && sample.opacity >= 0.99 && sample.page === 0 && sample.snap !== "none");
    const loopJumps = loopSamples.slice(1).map((sample, index) => ({
      before: loopSamples[index],
      after: sample,
    })).filter(({ before, after }) => before.left - after.left > 100);
    assert.ok(fadeStartIndex >= 0 && fadeEndIndex > fadeMinimumIndex, `${id} must record a complete loop fade (start=${fadeStartIndex}, minimum=${fadeMinimumIndex}, end=${fadeEndIndex}, samples=${JSON.stringify(loopSamples.slice(-8))})`);
    const fadeDuration = loopSamples[fadeEndIndex].time - loopSamples[fadeStartIndex].time;
    assert.ok(fadeDuration >= 350 && fadeDuration <= 550, `${id} loop fade should take about 400ms, got ${fadeDuration}ms: ${JSON.stringify({ start: loopSamples[fadeStartIndex], minimum: loopSamples[fadeMinimumIndex], end: loopSamples[fadeEndIndex] })}`);
    assert.equal(loopJumps.length, 1, `${id} must jump directly to the first position instead of rewinding`);
    assert.ok(loopJumps[0].after.left <= 1 && loopJumps[0].after.opacity <= 0.1, `${id} loop jump must happen while faded out`);
    await waitForTimer(delay);

    const remainingBeforeResize = (await autoplayPage.evaluate(() => window.__fakeClock.pending()))[0].remaining;
    await autoplayPage.setViewportSize({ width: 391, height: 844 });
    await autoplayPage.waitForFunction(() =>
      window.__fakeClock.pending().some((timer) => timer.remaining === 140),
    );
    await autoplayPage.evaluate(() => window.__fakeClock.advance(140));
    await autoplayPage.waitForFunction((sliderId) =>
      document.querySelectorAll(`#${sliderId} .slider-dot[aria-current="true"]`).length === 1,
    id);
    const timersAfterResize = await autoplayPage.evaluate(() => window.__fakeClock.pending());
    const autoplayTimersAfterResize = timersAfterResize.filter((timer) => timer.remaining > 1000);
    assert.equal(autoplayTimersAfterResize.length, 1, `${id} duplicated its timer on resize: ${JSON.stringify(timersAfterResize)}`);
    assert.equal(autoplayTimersAfterResize[0].remaining, remainingBeforeResize - 140, `${id} reset its running timer on resize`);
    if (timersAfterResize.some((timer) => timer.remaining === 140)) {
      await autoplayPage.evaluate(() => window.__fakeClock.advance(140));
    }
    await autoplayPage.setViewportSize({ width: 390, height: 844 });
    await autoplayPage.waitForFunction(() =>
      window.__fakeClock.pending().some((timer) => timer.remaining === 140),
    );
    await autoplayPage.evaluate(() => window.__fakeClock.advance(140));

    const sliderRect = await autoplayPage.locator(`#${id}`).boundingBox();
    await autoplayPage.mouse.move(sliderRect.x + sliderRect.width / 2, sliderRect.y + sliderRect.height / 2);
    await autoplayPage.waitForFunction(() => window.__fakeClock.pending().length === 0);
    await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), delay * 2);
    assert.equal(await currentSliderIndex(id), 0, `${id} advanced while hovered`);
    await autoplayPage.mouse.move(1, 1);
    await waitForTimer(delay);

    await autoplayPage.locator(`#${id} [data-track]`).focus();
    await autoplayPage.waitForFunction(() => window.__fakeClock.pending().length === 0);
    await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), delay * 2);
    assert.equal(await currentSliderIndex(id), 0, `${id} advanced while keyboard focus was inside`);
    await autoplayPage.evaluate(() => document.activeElement.blur());
    await waitForTimer(delay);

    await autoplayPage.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await autoplayPage.waitForFunction(() => window.__fakeClock.pending().length === 0);
    await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), delay * 2);
    assert.equal(await currentSliderIndex(id), 0, `${id} advanced while the tab was hidden`);
    await autoplayPage.evaluate(() => {
      delete document.visibilityState;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitForTimer(delay);

    await autoplayPage.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await autoplayPage.waitForFunction(() => window.__fakeClock.pending().length === 0);
    await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), delay * 2);
    assert.equal(await currentSliderIndex(id), 0, `${id} advanced while off screen`);
    await centerSlider(id);
    await waitForTimer(delay);

    const track = autoplayPage.locator(`#${id} [data-track]`);
    await track.evaluate((element) => {
      element.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, pointerType: "touch" }));
      window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, pointerType: "touch" }));
    });
    await waitForTimer(10000);
    await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), 9999);
    assert.equal(await currentSliderIndex(id), 0, `${id} advanced before its touch cooldown elapsed`);
    await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), 1);
    await waitForTimer(delay);
    await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), delay);
    await autoplayPage.waitForFunction((sliderId) =>
      document.querySelector(`#${sliderId} .slider-dot[aria-current="true"]`)?.getAttribute("aria-label") ===
        `Go to carousel position 2 of ${document.querySelectorAll(`#${sliderId} .slider-dot`).length}`,
    id);

    async function verifyManualCooldown(selector, targetIndex, actionName) {
      await autoplayPage.locator(`#${id} ${selector}`).evaluate((button) => button.click());
      await autoplayPage.evaluate(() => document.activeElement.blur());
      await autoplayPage.mouse.move(1, 1);
      await autoplayPage.waitForFunction(({ sliderId, pageIndex }) =>
        Array.from(document.querySelectorAll(`#${sliderId} .slider-dot`))
          .findIndex((dot) => dot.getAttribute("aria-current") === "true") === pageIndex,
      { sliderId: id, pageIndex: targetIndex });
      await waitForPosition(id, targetIndex);
      const selectedIndex = await currentSliderIndex(id);
      await waitForTimer(10000);
      await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), 9999);
      assert.equal(await currentSliderIndex(id), selectedIndex, `${id} autoplay resumed before 10 seconds after ${actionName}`);
      await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), 1);
      await waitForTimer(delay);
      await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), delay - 1);
      assert.equal(await currentSliderIndex(id), selectedIndex, `${id} advanced before its interval after ${actionName} cooldown`);
      await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), 1);
      await waitForPosition(id, (selectedIndex + 1) % positions);
    }
    const currentIndex = await currentSliderIndex(id);
    const arrowIndex = Math.min(positions - 1, currentIndex + 1);
    await verifyManualCooldown("[data-next]", arrowIndex, "arrow use");
    await verifyManualCooldown(".slider-dot:last-child", positions - 1, "dot use");

    const autoplayToggle = autoplayPage.locator(`#${id} [data-autoplay-toggle]`);
    await autoplayToggle.evaluate((button) => button.click());
    assert.equal(await autoplayToggle.getAttribute("aria-label"), `Play ${id === "journalSlider" ? "journal" : "free tools"} autoplay`);
    assert.equal(await autoplayToggle.getAttribute("aria-pressed"), "false");
    await autoplayPage.waitForFunction(() => window.__fakeClock.pending().length === 0);
    const pausedIndex = await currentSliderIndex(id);
    await autoplayPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), 15000);
    assert.equal(await currentSliderIndex(id), pausedIndex, `${id} did not stay paused until Play was pressed`);
    await autoplayToggle.evaluate((button) => button.click());
    assert.equal(await autoplayToggle.getAttribute("aria-pressed"), "true");
    await waitForTimer(delay);

    if (id === "journalSlider") {
      await autoplayPage.locator('#journalSlider [data-filter="digital"]').evaluate((button) => button.click());
      assert.equal(await autoplayPage.locator("#journalSlider .slider-dot").count(), 1, "Filtering must recalculate to the one available position");
      assert.equal(await currentSliderIndex(id), 0, "Filtering must reset the journal slider to its first position");
      assert.equal(await autoplayPage.locator("#journalSlider [data-autoplay-toggle]").isDisabled(), true, "Autoplay must be disabled when all matching cards fit");
      assert.equal((await autoplayPage.evaluate(() => window.__fakeClock.pending())).length, 0, "Autoplay timer must stop when filtering leaves one position");
      await autoplayPage.locator('#journalSlider [data-filter="all"]').evaluate((button) => button.click());
      await waitForTimer(delay);
    }
    autoplayResults.push({ slider: id, interval: delay, positions: positions, looped: true, pauses: ["hover", "focus", "hidden", "off-screen", "touch", "arrow", "dot", "user"], resized: true });
  }
  await autoplayPage.close();

  const reducedMotionPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await reducedMotionPage.addInitScript(() => {
    let now = 0;
    const timers = new Map();
    let sequence = 0;
    Date.now = () => now;
    window.setTimeout = (callback, delay) => {
      const id = ++sequence;
      timers.set(id, { callback, due: now + Math.max(0, Number(delay) || 0) });
      return id;
    };
    window.clearTimeout = (id) => timers.delete(id);
    window.__fakeClock = {
      advance(milliseconds) {
        const end = now + milliseconds;
        while (true) {
          const next = Array.from(timers.entries()).filter(([, timer]) => timer.due <= end)
            .sort((first, second) => first[1].due - second[1].due)[0];
          if (!next) break;
          now = next[1].due;
          timers.delete(next[0]);
          next[1].callback();
        }
        now = end;
      },
      pending() { return Array.from(timers.values(), (timer) => ({ remaining: timer.due - now })); },
    };
  });
  await reducedMotionPage.emulateMedia({ reducedMotion: "reduce" });
  await reducedMotionPage.goto(target, { waitUntil: "networkidle" });
  for (const { id, delay } of [
    { id: "journalSlider", delay: 6000 },
    { id: "toolsSlider", delay: 5000 },
  ]) {
    await reducedMotionPage.evaluate((sliderId) => {
      const rect = document.getElementById(sliderId).getBoundingClientRect();
      window.scrollTo({ top: window.scrollY + rect.top + rect.height / 2 - innerHeight / 2, behavior: "instant" });
    }, id);
    await reducedMotionPage.waitForTimeout(120);
    assert.equal(await reducedMotionPage.locator(`#${id} [data-autoplay-toggle]`).getAttribute("aria-pressed"), "false", `${id} should default to paused with reduced motion`);
    assert.equal((await reducedMotionPage.evaluate(() => window.__fakeClock.pending())).length, 0, `${id} scheduled autoplay with reduced motion`);
    const activeBefore = await reducedMotionPage.locator(`#${id} .slider-dot[aria-current="true"]`).getAttribute("aria-label");
    await reducedMotionPage.evaluate((milliseconds) => window.__fakeClock.advance(milliseconds), delay * 2);
    assert.equal(await reducedMotionPage.locator(`#${id} .slider-dot[aria-current="true"]`).getAttribute("aria-label"), activeBefore, `${id} moved with reduced motion enabled`);
    await reducedMotionPage.locator(`#${id} [data-next]`).evaluate((button) => button.click());
    const reducedMotionState = await reducedMotionPage.locator(`#${id} [data-track]`).evaluate((track) => ({
      left: track.scrollLeft,
      snap: getComputedStyle(track).scrollSnapType,
      inlineSnap: track.style.scrollSnapType,
    }));
    assert.equal(await reducedMotionPage.locator(`#${id} .slider-dot`).evaluateAll((dots) =>
      dots.findIndex((dot) => dot.getAttribute("aria-current") === "true"),
    ), 1, `${id} should move immediately with reduced motion`);
    assert.ok(reducedMotionState.left > 0, `${id} should not animate scrolling with reduced motion`);
    assert.equal(reducedMotionState.snap, "x mandatory", `${id} should retain native snap with reduced motion`);
    assert.equal(reducedMotionState.inlineSnap, "", `${id} should not disable snap with reduced motion`);
  }
  await reducedMotionPage.close();

  const axePage = await browser.newPage({ viewport: { width: 390, height: 844 }, bypassCSP: true });
  await axePage.emulateMedia({ reducedMotion: "reduce" });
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
        return result.violations.map(({ id, impact, description, nodes }) => ({
          id,
          impact,
          description,
          count: nodes.length,
          targets: nodes.map((node) => ({ selectors: node.target, html: node.html })),
        }));
      });
      axeResults.push(...violations.map((issue) => ({ ...issue, width, theme })));
    }
  }
  const dotTargetSizeExceptions = axeResults.filter((issue) =>
    issue.id === "target-size" && issue.targets.every((target) => target.html.includes("slider-dot")),
  );
  const unexpectedTargetSizeIssues = axeResults.filter((issue) => issue.id === "target-size" && !dotTargetSizeExceptions.includes(issue));
  const seriousAxeResults = axeResults.filter((issue) =>
    (issue.impact === "serious" || issue.impact === "critical") && !dotTargetSizeExceptions.includes(issue),
  );
  const contrastAxeResults = axeResults.filter((issue) => issue.id === "color-contrast");

  assert.deepEqual(seriousAxeResults, [], "Axe found serious or critical accessibility issues");
  assert.deepEqual(unexpectedTargetSizeIssues, [], "Only compact slider dots may use the documented small-target exception");
  assert.deepEqual(contrastAxeResults, [], "Axe found text contrast issues");
  assert.deepEqual(consoleErrors, [], "Browser console/CSP errors were found");
  assert.deepEqual(failedRequests, [], "Browser requests failed");

  console.log(JSON.stringify({ passed: true, target, layouts: layoutResults, toolBreakpoints, structure, siteFiles, iconTheme: iconThemeResults, autoplay: autoplayResults, slideMotion: slideMotionResults, internalResponses, toolUrlChecks, swipeStyle, focusResults, chatMotion: chatMotionResults, axeViolations: axeResults, dotTargetSizeExceptions, consoleErrors, failedRequests }, null, 2));
} finally {
  await browser.close();
}

const lighthouseScores = [];
const lighthouseFailures = [];
for (let run = 0; run < 3; run += 1) {
  const chrome = await launchChrome({
    chromePath: browserExecutable,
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
