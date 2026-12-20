# Listen and Go! (v2)

A 3D listening game about TRANSPORT for Form 2 English (CEFR A1–A2).
It is an installable web app (PWA) that works offline once it has loaded.

## Run it

```
npm start            # http://localhost:8080
```

Any static web server works. Install only works on `https://` or `localhost`.

## Play online (GitHub Pages)

The game runs at **https://mrameow.github.io/Listen_and_Go/**.
Every push to the `main` branch updates it (allow 1–2 minutes).
The service worker always loads fresh game code first, so pupils get updates on their next visit.

## Install on a phone or tablet

- **Android / Chrome / Edge:** open the game and tap **Install app** on the title screen.
- **iPhone / iPad (Safari):** tap Share, then **Add to Home Screen**. The game also shows this tip.

## Teachers: change the content

Edit `js/content.js` (words, Level 2 questions, Level 3 people and places, voice speed).

After you change any sentence, make the voice clips again:

```
npm install          # first time only
npm run build:audio  # only makes clips that are new or changed
```

The first time on a new computer this remakes every clip (about 2 minutes),
because the MP3 build cache is not stored on GitHub.

A sentence with no clip still works: the game makes the voice live in the browser.
This is slower, and it uses the browser voice if live voice is not available.

**Your own recordings:** put MP3s in `audio/teacher/` (for example `q1.mp3`, `learn-bicycle.mp3`),
then set `USE_RECORDINGS: true` in `js/content.js`.

## Download manager pop-ups

The game never asks the browser for `.mp3` files, so IDM and other download managers stay quiet.
The clips are inside JSON voice packs instead.
Teacher recordings (`USE_RECORDINGS: true`) are still MP3s, so IDM may pop up for those.

## Folders

| Path | What |
|---|---|
| `js/three/` | 3D town, vehicles, Captain Go, picture cards (three.js) |
| `js/ui/` | screens, buttons, icons |
| `js/audio/` | voice and sound effects |
| `audio/packs/` | the voice clips the game plays (6 JSON packs, made from `audio/voice/`) |
| `audio/voice/` | voice build cache (MP3s are not on GitHub; `manifest.json` lists every clip) |
| `vendor/`, `fonts/` | three.js and the Nunito font (local copies, so offline works) |
| `tools/` | voice builder, icon maker, simple server |
