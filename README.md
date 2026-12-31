# Sled Dog Games

The studio page for Sled Dog Games. Plain HTML and CSS, no build step.

- `index.html` is the whole page.
- `assets/` holds the logo animation, the gameplay clips, the fonts and their licenses.
- `.nojekyll` tells GitHub Pages to serve the files as they are.

## Publishing on GitHub Pages

1. Push this folder to a GitHub repository (the files go in the repository root).
2. In the repository, open Settings, then Pages.
3. Under "Build and deployment", pick "Deploy from a branch", branch `main`, folder `/ (root)`, and save.
4. The page goes live a minute or two later at the address that Pages shows.

Once the address is known, change the `og:image` line near the top of `index.html` to the full address of `assets/sled-dog-games-card.png` so link previews show the logo card.

## Splash screen options

`splash-options/` holds five candidates to replace the logo animation. The main page does not use them yet.

- `splash-options/index.html` plays all five side by side. Open it through a local server (`python3 -m http.server`, then `/splash-options/`), because browsers block script modules opened straight from disk.
- Each splash is one file, `js/s1-eyeshine.js` to `js/s5-hard-pull.js`, and draws any moment from its time in seconds, so it can be replayed, scrubbed or exported to video.
- They share the dog (`js/dog.js`), the hand-cut lettering (`js/letters.js`), the sled and figures (`js/props.js`) and the player (`js/stage.js`). three.js loads from a CDN, pinned in `js/three.js`.

Once one is picked, move it into the main page and delete the rest of the folder.
