# FORGE 01 FITNESS
A real-time 3D gym concept website for a premium fitness business in Hyderabad. The site is a fictional portfolio/demo, not an operating gym.

## Run locally
```bash
npm ci
npm run dev
npm run build
```
Production static files are written to `dist/`.

## Project
- Vite, JavaScript, Three.js, Lenis and GSAP.
- One continuous camera route through twelve camera stops grouped in two long training halls and a manager office.
- Original FORGE mechanical asset, licensed CC0 support models, PBR surface textures, HDR lighting, branded equipment, murals and live IST wall clocks.
- Progressive zone loading, spatial visibility culling, fixed local light pool, adaptive pixel ratio, on-demand rendering, simplified mirror during movement, reduced-motion and WebGL fallback.
- Responsive page, SEO title and description, Open Graph, favicon, accessible booking enquiry form.

## Before a real client launch
The Hyderabad location and hours are illustrative. Replace them with the real street address, exact opening hours and approved contact details. Hook the enquiry form to the business's chosen endpoint or WhatsApp integration; the current form validates locally and deliberately does not send anything or create an appointment. Replace the canonical and Open Graph URL with the real domain, enable indexing only after the client approves the content, and verify privacy/consent requirements. No analytics trackers or customer data storage are enabled in this concept.

## Performance review
Real-time FPS depends on device/browser. Append `?perf=1` to show a local frame-rate and draw-call indicator during the walkthrough.

## Deploy to Vercel
The project is a static Vite application. No server, database or extra Vercel-specific runtime dependency is required.
1. Push the extracted source folder to a new Git repository.
2. In Vercel, import that repository and choose the **Vite** framework preset.
3. Set Install Command to `npm ci`, Build Command to `npm run build`, Output Directory to `dist`. Use Node 22.12+ or Node 24.
4. Deploy and check the WebGL walkthrough, mobile view, loader and enquiry demo.
5. Keep noindex on while this is a concept. Replace the canonical and Open Graph URLs in `index.html` with the chosen public domain before an indexed real-client launch.
See https://vercel.com/docs/frameworks/frontend/vite for the official setup.

Optional: set `VITE_SITE_URL` to the final HTTPS site origin in Vercel Environment Variables. The build uses this or Vercel's exposed project URL to update canonical and social metadata automatically. Indexing remains disabled for the fictional concept.

## Codex edition
Use Node 24 and npm ci. Run npm test to sample the camera paths forward and backward at desktop and portrait sizes. The tests check key clearances and interpolated positions. They do not measure GPU performance. Use a WebGL 2 browser for visual review. The fallback and reduced-motion presentation use the original stills. No data leaves the form.

src/foundry.js builds turned equipment profiles, recessed metal faces and the GLSL wear layer. The raised stamps use Barlow Condensed outlines in src/die.json. src/architecture.js builds the ventilated facade, glazed entrance and mechanical ceiling. Procedural surface maps in public/textures include mineral paving, milled metal, molded urethane and diamond crosscut. The camera uses continuous position splines and shape-preserving cubic interpolation of yaw and pitch. src/main.js contains the route, lighting, gym assemblies, clock and local validation. Support assets and original materials are credited in public/CREDITS.txt. Keep the concept private and noindex. Set VITE_SITE_URL when building outside Vercel to avoid the placeholder canonical.

## Streaming and profiling

Open the preview with ?perf=1 and scroll to see a moving frame-rate estimate, device pixel ratio, renderer calls, triangle count and pending model requests. "Settled" means the camera stopped and the renderer can sleep. "Preparing" means the active station still has pending work, which can include networking, decoding or geometry assembly. It no longer constrains camera position. Model requests time out after 15 seconds per attempt and retry once. Optional murals load independently. A dropped worker uses chunked main-thread construction.

The rack was packed with gltfpack using EXT_meshopt_compression, retaining UVs, material names and baked color. The build generates the local shelves worker via Vite. Serve the site over HTTPS or localhost. npm test checks the camera route, streaming priorities, timeouts, retry and forward/reverse motion. GPU profiling still requires a WebGL 2 browser.

The optional ?perf=1 display reports scroll and camera travel independently. Moving uses completed render intervals and renderer counters. Scrolling with a camera hold indicates the intentional pause near a stop. Awaiting frame indicates that scroll input arrived before the next frame completed. Settled retains the last motion sample. The diagnostic never schedules renders.

Storefront lettering uses one extruded SVG per line. A canvas replacement is created only on failure of that particular SVG.

## Startup / refresh protection
The HTML head includes critical loader CSS so refreshing the development server or deployed build never intentionally reveals unstyled page content. The full stylesheet is loaded from the HTML head independently of the 3D JavaScript bundle. The loader is dismissed only by the existing successful initialization or explicit fallback.

The viewport uses an explicit nonnegative layer below page content to prevent a dark document background from hiding the rendered canvas after the loader.
