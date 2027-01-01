# Sled Dog Games

The studio site for Sled Dog Games. Plain HTML, CSS and JavaScript, no build step.

The home page is one long scroll through four full-screen worlds:

1. **The splash.** Eyeshine, with the studio's name.
2. **The zombie game.** Scrolling puts the dogs' light out. More eyes open, lightning strikes, and it is footage of the game.
3. **Inward.** The camera leaves the street, climbs through the storm and reaches orbit as the sun comes up.
4. **KeyFall.** The stars stretch into a jump, the streaks turn into falling notes, and the notes land as the game's title.

`zombies.html` is how the zombie game plays, plus the credits for its footage.

To look at the site on your own computer, run `python3 -m http.server` in this folder and open `http://localhost:8000`. Opening the file directly will not work, because browsers block script modules loaded from disk.

## Where things are

- `index.html` has all the words, and the list of clips for each game.
- `style.css` has the look of each world, one block per game.
- `page/main.js` turns how far you have scrolled into what is on screen.
- `page/sky.js` is the storm, the planet and the jump. `page/notes.js` is the falling notes. `page/gl.js` is a small helper.
- `splash/` is Eyeshine, drawn live in 3D. `scene.js` is the scene itself, and its `CUE` list holds every beat in seconds. `vendor/` is three.js 0.180.0 (MIT license, included).
- `assets/clips/` holds the game footage, `assets/fonts/` the fonts and their licenses.
- `.nojekyll` tells GitHub Pages to serve the files as they are.

Visitors without WebGL get the words over still pictures. Visitors who ask their device for less motion get the same page without the flying, the flash or the moving footage.

## Changing footage

Each game has its own block inside `<div id="stage">` in `index.html`. A clip looks like this:

```html
<video data-from="0" data-to=".34" src="assets/clips/flamethrower.mp4" muted loop playsinline preload="none"></video>
```

`data-from` and `data-to` say which part of that game's scroll the clip fills, from 0 (start) to 1 (end). Use H.264 MP4 files, 1920x1080, ideally under 4 MB each.

## The startup video

The same splash, exported for the game's startup with sound. Every sound is a real recording, free to use in a commercial game. `tools/sounds/SOURCES.md` says who recorded each one, and `tools/sounds/score.json` says when and how loud it plays.

The video files are not kept in the repository. To make them again:

```
pip install numpy scipy
python tools/eyeshine-sound.py out/     # the soundtrack, plus one file per part
node tools/eyeshine-video.js out/       # needs playwright and ffmpeg
```

The cue times in `tools/eyeshine-sound.py` match `CUE` in `splash/scene.js`, and `PANTS` there holds the moment of each breath in the recording. Change them together.

## Publishing on GitHub Pages

1. In the repository, open Settings, then Pages.
2. Under "Build and deployment", pick "Deploy from a branch", branch `main`, folder `/ (root)`, and save.
3. The page goes live a minute or two later at the address that Pages shows.

If that address changes, update the `og:image` lines near the top of both pages so link previews keep working.
