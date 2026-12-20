# Chomp Arena

A browser tool that makes short vertical "guess who wins" videos for TikTok, Reels and Shorts.
Six original cartoon hippos sit around a scenic arena and lunge at a bouncing ball. Every time one
eats it, the soundtrack's beat drops. First hippo to the target score wins.

Open `index.html` through any static server (for example `python3 -m http.server` in this folder).
No build step and no dependencies.

- **Preview** plays a match with sound. **Record video** plays the same match and saves it as a
  1080×1920 (or 720×1280) video: MP4 (H.264) in Chrome, Edge and Safari, WebM in Firefox.
- **Match number** seeds the simulation, so the same number always gives the same match.
  Preview a few, then record the one you like.
- **Winner** can be left random or fixed. With a fixed winner the others stall one point short.
- **Song**: three built-in synthesized tracks (festival anthem, drift phonk, tropical bounce), or
  upload your own. Your song plays muffled and opens up with a sub boom on every chomp.
- Hook text, names, scene (sunset lagoon, neon night, jungle falls, snowy peaks), points to win
  and balls at once are all editable.

Code: `js/game.js` simulation, `js/audio.js` music and sound, `js/scene.js` backgrounds and hippo
art, `js/render.js` frame drawing and effects, `js/app.js` page wiring and recording.
