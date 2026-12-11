# Deployment Guide

## The project at a glance

| | |
|---|---|
| Framework | None: plain HTML, CSS and JavaScript (ES modules) |
| Build tool | Vite 8 |
| Libraries | three.js 0.187 (3D), GSAP 3.15 with ScrollTrigger (animation) |
| Package manager | npm (`package-lock.json` is committed) |
| Node.js | 20.19 or newer (Vite 8's minimum); Vercel's default Node version is fine |
| Install | `npm install` |
| Development | `npm run dev` (http://localhost:5173) |
| Production build | `npm run build` |
| Output directory | `dist` |
| Local test of the build | `npm run preview` (http://localhost:4173) |
| Entry point | `index.html` → `src/main.js` |
| Environment variables | None |
| External services | Google Fonts (Space Grotesk), loaded from the page; no API keys |
| Routing | One page; navigation uses `#` anchors, so no rewrites are needed |
| `vercel.json` | Not needed; Vercel detects Vite automatically |

**GitHub repository:** https://github.com/Udochukwu709/My-Portfolio

**Production branch:** `main`.

## What goes into the live site

**The build output.** `npm run build` produces `dist/`, which holds:

- `index.html`;
- the bundled JavaScript and CSS;
- everything in `public/`, copied as is.

**Assets.** Everything in `public/` is served from the site root:

- images in `/assets/images/`;
- the hand models in `/assets/models/hands/`.

All references to them are root paths such as
`/assets/models/hands/right.glb`. These work on Vercel because the site is
served from the domain root.

**3D assets.**
- Two GLB hand models, about 94 KB each.
- Every other 3D object is built in code: the hero blocks, the devices, the
  globe, the folds and the particle sculpture.
- The PNG images (0.3–1 MB) are fallbacks, downloaded only on devices without
  WebGL.

**Build size.** The whole build is about 6 MB in 40 files, well inside Vercel
Hobby limits. The three.js bundle is about 610 KB (150 KB compressed); Vite
warns about its size, which is expected and harmless.

**Not published:**
- `lab/`: the experiments. It is kept in the repository but not built, so its
  pages are not on the live site. Vercel returns "404" for `/lab/...`.
- The reports and `audit/` screenshots: kept in the repository as
  documentation only.
- `checkpoints/`: the local rollback copies. These stay on this computer and
  are kept out of Git by `.gitignore`.

## Publishing on Vercel (first time)

1. Sign in at https://vercel.com with your GitHub account. The free **Hobby**
   plan is enough.
2. Choose **Add New… → Project**.
3. Under **Import Git Repository**, find your portfolio repository and click
   **Import**.
   - If it isn't listed, choose **Adjust GitHub App Permissions** and give
     Vercel access to that one repository.
   - Vercel can import a private repository; it stays private.
4. On the **Configure Project** screen, check these values. Vercel fills them
   in itself; change nothing else.

   | Setting | Value |
   |---|---|
   | Framework Preset | **Vite** |
   | Root Directory | `./` (the repository root) |
   | Build Command | `npm run build` (default) |
   | Output Directory | `dist` (default) |
   | Install Command | `npm install` (default) |
   | Environment Variables | none |

5. Click **Deploy**. After about a minute you get a `…vercel.app` address.
6. Open it and check, on a computer and on your phone:
   - the hero blocks react to the cursor or a tap;
   - all 3D sections appear as you scroll;
   - the Contact link scrolls to the footer;
   - the phone and WhatsApp links work.

**Custom domain (optional).** In the project, open **Settings → Domains** and
add your domain. Vercel then shows the DNS records to add at your domain
registrar.

## Updating the site later

Every push to `main` redeploys the site automatically:

```bash
npm run build
```

Build locally first to catch errors before they reach Vercel. Then commit and
push:

```bash
git add -A
```

```bash
git commit -m "Describe the change"
```

```bash
git push
```

Pushes to any other branch get their own **preview** URL without touching the
live site, which is a safe way to try changes.

## Remaining limitations

- **Real devices.** Not yet tested on a real phone. Check the live URL on an
  iPhone (Safari) and an Android phone after the first deploy.
- **Seven WebGL scenes.** Each runs in its own renderer. On older phones this
  many can occasionally make a scene go blank.
- **Bundle-size warning.** Vite warns that the three.js bundle is large. This
  is a warning, not an error, and the build succeeds.
- **`THREE.Clock` deprecation.** It shows in the browser console. It is
  harmless today; replace it at the next three.js upgrade.
- **Google Fonts.** The font loads from Google Fonts. If it can't load, the
  page falls back to a system font.

## Repository

- **URL:** https://github.com/Udochukwu709/My-Portfolio (public)
- **Production branch:** `main`
