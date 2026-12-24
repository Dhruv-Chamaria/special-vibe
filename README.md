# Christmas gift tree

Static site: no build step. Works on GitHub Pages as-is.

## Fill it in (only `content.js` + two folders)
- Photos -> `photos/01.jpg` ... `photos/25.jpg`
- Songs  -> `songs/01.mp3` ... `songs/25.mp3`  (keep each under ~10 MB; GitHub limit is 100 MB per file)
- Edit `content.js`: her name, your name, each gift's title/message, and the final thank-you.

## Test before sending
Open `yourname.github.io/repo/?preview` to skip the midnight lock.
(Without `?preview` it shows the countdown until 12:00 am Dec 25, her device's local time.)
Opened gifts are remembered on that device; clear site data to reset.

## Publish
Note: this is a 3D site (Three.js, included in `vendor/`). It must be opened through a web
address like GitHub Pages; double-clicking index.html from your disk will not work.
1. New GitHub repo -> upload everything in this folder, including `vendor/`.
2. Settings -> Pages -> Deploy from branch `main` / root.
3. Link: `https://<username>.github.io/<repo>/`
