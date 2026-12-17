# GEAR 5 · Manga panel to explorable 3D world

A fan-made Three.js experiment: a black and white manga page of Luffy Gear 5 zooms into its panel and opens into a 3D Onigashima rooftop world you can explore. Toggle between manga ink and anime color at any time.

**Live:** https://gustavojesuss69.github.io/luffy-gear5-3d/

## Controls
- Drag to orbit, scroll or pinch to zoom, right-drag to pan
- WASD or arrow keys to move, Q and E to go down and up
- Pill at the bottom right: Manga Ink, Anime Color, Play Tour, Free Explore

## Tech
- Three.js with a custom dual-mode GLSL shader (`uColorMix` wave): screentone and crosshatch manga ink at 0, three-step anime cel shading with rim light at 1
- Inverted-hull ink outlines, procedural character and world, deterministic recording mode (`?record=1`, `window.__recordFrame(t)`)
- Vite build, deployed with GitHub Actions to GitHub Pages

## Run
```
npm install
npm run dev
```

Fan art. One Piece and its characters belong to Eiichiro Oda / Shueisha / Toei Animation. Not affiliated or endorsed. Code MIT.
