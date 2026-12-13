# harshavennela.com

My personal portfolio site. Plain HTML, CSS and JavaScript: no frameworks, no build step, no dependencies to update.

## Edit the content

Almost everything you'll want to change is in **`index.html`**. Each section is marked with a comment like `<!-- ===== EXPERIENCE ===== -->`.

| To change | Edit |
|---|---|
| Headline, intro, buttons | `index.html`, HERO section |
| Case studies, metrics | `index.html`, SELECTED WORK |
| "In progress" items | `index.html`, IN PROGRESS. When a project ships, move it into SELECTED WORK as a new `<article class="case">` |
| Jobs | `index.html`, EXPERIENCE: copy one `<li>` block in the timeline |
| Skills, About, certifications | `index.html`, matching sections |
| Colors | `assets/css/site.css`, the `:root` block at the top |
| Heading font | `--display` in the same block. Set it to `var(--sans)` for the clean, non-angular look |
| Hero animation | `assets/js/banner.js` (colors at the top) |
| Scroll and hover effects | `assets/js/site.js` |
| Demo rules and sample data | `assets/js/dq-engine.js` and `assets/data/` |

Then commit and push to `main`. GitHub Pages republishes in about a minute.

## Preview locally

In VS Code, install the **Live Server** extension (by Ritwick Dey) from the Extensions panel, then right-click `index.html` and choose **Open with Live Server**. The page reloads every time you save.

Or, with Python installed:

```bash
python -m http.server 8000
# open http://localhost:8000
```

(Opening `index.html` directly from disk won't run the demo; browsers block module scripts and data loading from `file://`.)

## Privacy and security

- No cookies, analytics, forms or third-party requests. Fonts are self-hosted.
- A Content Security Policy in `index.html` only allows the site's own scripts, styles and fonts. If you add something from another site (for example an embedded video), you must add its domain to that policy.
- Don't commit anything private: this repository is public.

## Credits

Fonts: Chakra Petch, Schibsted Grotesk and JetBrains Mono, all both under the SIL Open Font License (see `assets/fonts/`).
Demo data: synthetic sample files from [dq-framework](https://github.com/harshzcodes/dq-framework).
