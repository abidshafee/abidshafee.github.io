Fill in MY INPUTS first. Leave a line blank if you don't have it; Devin will hide that item.

```text
MY INPUTS
- WhatsApp number (digits only, with country code, e.g. 8801XXXXXXXXX): 8801738059333
- Messenger page username (for https://m.me/<username>): shafekulAbid
- Live Yusraah shop URL: yusraah.local/shop, yusraah.com/shop
- Live blog article URLs: yusraah.local/blog, yusraah.com/blog
- Live free-tool URLs: yusraah.local/tools, yusraah.com/tools
- Testimonials confirmed real? (default: no, remove them):

TASK
Redesign my existing portfolio (https://abidshafee.github.io/, GitHub Pages) so
it looks and behaves like my mockup, or better where this prompt says so. This
is a redesign of the current site, not a new site.

Paths
- Repo (the ONLY folder you may change):
  E:\WordPress Theme Dev for Essential Shop BD\yusraah-theme-and-plugins\abidshafee.github.io
- Page: index.html in that folder
- Mockup (read-only):
  E:\WordPress Theme Dev for Essential Shop BD\yusraah-theme-and-plugins\docs\references\Yusraah-Matched-Portfolio-Mockup.html
If you cannot read these paths, stop and ask me to attach the files.
Do not edit anything in the parent Yusraah theme/plugin repo.

You cannot see images. Read the mockup's HTML, CSS and JS as the specification,
and verify with DOM, computed-style and numeric checks, not screenshots.

ORDER OF AUTHORITY
1. This prompt. 2. The mockup's code (layout, spacing, components; later CSS
rules override earlier ones, including inside media queries). 3. The current
live site (real content and links).

STEP 0: FACTS TABLE
Before coding, report:
- Repo files, framework/build step, Git remote and current branch
- Content inventory: current site vs mockup, marked keep / add / remove
- Portrait path and dimensions, resume.pdf path, favicon, analytics, sitemap
- Every external link with its HTTP status
- Which of MY INPUTS are blank
Continue unless something would force you to invent content or delete real
content. Never invent URLs, dates, counts, prices, reviews or claims.

CONTENT RULES
Keep from the live site (the mockup omits or placeholders some of these):
- Real portrait and resume.pdf download
- Diabetes model: GitHub https://github.com/abidshafee/predictionModel and
  demo https://predictionmodel.streamlit.app/
- CKD model: GitHub https://github.com/abidshafee/CKD_prediction
- GitHub, LinkedIn, Medium, LeetCode and Buy Me a Coffee links (add them to
  Contact and footer in the mockup's style)
- All experience, education, contact details and all 14 skills with levels

Remove:
- Hire Me / Fiverr section, its thumbnails and nav links
- Testimonials, unless I confirmed them above
- Mockup banner, "How this matches Yusraah" panel, "Verify before publishing"
  card, all data-mock toasts, and every "placeholder", "mockup" or
  "Design mockup" string, including the slider status messages in JS
- Renumber the section eyebrows afterwards

Unpublished items:
- No URL = no link. Show a plain "Coming soon" label, not a dead button.
- Stats strip: show "10 guides" or "5 free tools" only if that many are live.
  Otherwise use a true fact or drop the tile and keep the grid balanced.
- Yusraah card: list only features you or I can confirm are live. Label the
  rest "planned" or omit them.

DESIGN
Use the mockup's :root and dark-theme variables as the token source:
--accent #d47550, --accent-hover #b66546, --ink #2f1b17, --soft #4f5652,
--paper #f8f7f3, --surface #ffffff, --green #536b5d, --gold #d4af37,
--line #dfdfd8, footer #2f1b17, cream #f6f5f1.
Dark: --paper #1b1714, --surface #241f1b, --ink #f1ebe3, --soft #b6aea1,
--line #4a4038, --accent-hover #db8b6c.
Move any other hard-coded colour in the mockup into a named variable. No new
colours, and none of the old site's colours.
Fonts: Playfair Display (headings), DM Sans (body).

Match the mockup for: sticky header, mobile menu, active-nav state, hero with
arch-shaped portrait, gold outline and "PVHP · MoWCA" chip, stats, about,
timeline, 2×2 skills grid (1 column on mobile), featured Yusraah card, two ML
cards, Journal carousel with category filters, dark free-tools slider,
education, contact and footer.
Put the real portrait inside the arch mask (object-fit: cover).

Improvements over the mockup (required):
- Text on accent-filled buttons is #2f1b17 in both themes (white is only about
  3.25:1). On hover use #db8b6c, not #b66546, so contrast stays AA.
- Small accent-coloured text uses the mockup's --accent-text.
- Project and article art: use real images if they exist; otherwise finished
  CSS/SVG artwork with no placeholder wording.
- Theme choice is remembered (localStorage in try/catch), light by default,
  set by a tiny head script so there is no flash.
- Content stays readable and sliders stay scrollable with JavaScript off.

LIVE CHAT (WhatsApp and Messenger only)
- If the parent repo has a Yusraah chat component, read it (read-only) and
  match its look and behaviour, limited to these two channels.
- One floating 56px button, bottom-right, inside safe-area insets. It opens a
  small panel with two links:
  https://wa.me/<number>?text=<URL-encoded "Hello Shafekul, I found you through
  your portfolio.">
  https://m.me/<username>
- Plain links with inline SVG icons. No Meta SDK, chat widget service, iframe,
  cookies or third-party script. Do not fake "online" status or reply times.
- Theme tokens in light and dark; open in a new tab with rel="noopener
  noreferrer".
- aria-expanded and aria-controls on the button; close on Escape and outside
  click; return focus to the button.
- It must not cover footer links, slider controls or the open mobile menu.
- If one value is blank, show only the other. If both are blank, render no
  widget and tell me.

SEO
- Title up to 60 characters: name, role, Yusraah founder. Meta description up
  to 155. Canonical, sitemap.xml, robots.txt.
- Open Graph and Twitter tags with a 1200×630 share image built from real
  content.
- One h1, logical heading order, semantic landmarks, meaningful alt text.
- JSON-LD Person and WebSite; sameAs lists only my real profiles above.

PERFORMANCE
- Lighthouse mobile 95+ in all four categories; LCP under 2.0s, CLS under 0.05,
  Total Blocking Time under 150ms. (INP needs real users, so don't claim it.)
- Self-host latin-subset WOFF2 fonts with font-display: swap; preload only the
  two most used.
- WebP/AVIF images with width and height; portrait eager with
  fetchpriority="high"; the rest lazy.
- Page weight under 600 KB, excluding the resume. No frameworks; vanilla JS.
  Respect prefers-reduced-motion.

SECURITY
- No keys or secrets. No forms or backend. Use normal mailto: and tel: links.
- Meta CSP: default-src 'none'; script-src 'self' plus the hash of the theme
  script; style-src 'self'; img-src 'self' data:; font-src 'self';
  connect-src 'none'; base-uri 'none'; form-action 'none'.
  So: external CSS and JS files, no inline style attributes or handlers.
- Referrer policy strict-origin-when-cross-origin.
- GitHub Pages cannot set custom headers (frame-ancestors, nosniff and similar
  do not work from meta tags). Report this; don't fake it.

ACCESSIBILITY
WCAG 2.2 AA, visible focus, skip link, touch targets 44px or larger, and
keyboard support for menu, theme toggle, filters, sliders and chat.

VERIFY (Playwright or similar, at 360, 768 and 1440px, light and dark)
Report pass/fail with numbers:
1. No horizontal page overflow.
2. Computed card radius, grid columns, slider card widths and portrait ratio
   match the mockup at each width.
3. axe: 0 serious or critical issues. HTML validator: 0 errors.
4. Link check: 0 broken. "Fiverr", "mockup", "placeholder": 0 in shipped files.
5. 0 console errors and 0 CSP violations.
6. Menu, theme persistence, filters, sliders and chat work by keyboard.
7. Lighthouse scores and metrics.
8. No dead or duplicate CSS/JS left from the old design.
Fix failures and rerun. List anything you could not verify.

WORKFLOW
Work on a new branch with small commits. Serve locally and give me the command
so I can review it. Do not push or merge to main without my approval. Do not
change DNS or repository/Pages settings.
```
