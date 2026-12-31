# Sled Dog Games

The studio site for Sled Dog Games. Plain HTML, CSS and JavaScript, no build step.

- `index.html` is the home page: the splash, then the games, newest first and biggest first.
- `zombies.html` is how the zombie game plays, plus the credits for its footage.
- `style.css` and `sky.js` (the pixel stars) are shared by both pages.
- `assets/` holds the clips, stills, soundtrack, fonts and their licenses.
- `.nojekyll` tells GitHub Pages to serve the files as they are.

To look at it on your own computer, run `python3 -m http.server` in this folder and open `http://localhost:8000`. Opening the file directly will not work, because browsers block script modules loaded from disk.

## The splash

`splash/` is Eyeshine, the scene at the top of the home page. It is drawn live in 3D, not played from a video.

- `scene.js` is the scene itself. Its `CUE` list holds every beat in seconds.
- `shapes.js` sculpts the dogs and the figure, `worker.js` does that off the main thread, and `dog.js`, `props.js` and `letters.js` hold the coats, the trail and the hand-cut name.
- `stage.js` draws it small, limits it to 20 colours and scales it up with sharp pixels.
- `eyeshine.js` puts it on the page. Browsers that cannot run it, or visitors who ask for less motion, get a still.
- `vendor/` is three.js 0.180.0 (MIT license, included).

## The startup video

The same scene, exported for the game's startup with sound. The files are not kept in the repository. To make them again:

```
pip install numpy scipy
python tools/eyeshine-sound.py out/     # the soundtrack, plus one file per part
node tools/eyeshine-video.js out/       # needs playwright and ffmpeg
```

The cue times in `tools/eyeshine-sound.py` match `CUE` in `splash/scene.js`. Change them together.

## Publishing on GitHub Pages

1. In the repository, open Settings, then Pages.
2. Under "Build and deployment", pick "Deploy from a branch", branch `main`, folder `/ (root)`, and save.
3. The page goes live a minute or two later at the address that Pages shows.

If that address changes, update the `og:image` lines near the top of both pages so link previews keep working.
