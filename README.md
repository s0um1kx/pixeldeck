# PIXELDECK M-01

PIXELDECK M-01 is a browser-based retro handheld console built as an interactive 3D hardware model with Three.js r160 (vendored locally) and vanilla JavaScript. You can orbit the shell, click its buttons and scroll wheel, swap ROM carts on the back, and play built-in games directly on the OLED screen.

[Live demo](https://s0um1kx.github.io/retro-handheld-console/) | [Demo video](assets/m01-demo.mp4) | [Dev blog](blog/index.html)

![PIXELDECK M-01 front-left hero render showing the OLED menu, dot-matrix mascot, red lever, thumb disc, speaker grille, and XYAB buttons](assets/m01-hero-angle.png)

## Demo video

This 20-second clip at 1280x720 walks through the knurled scroll wheel, the rear magnetic ROM bay, the dot-matrix mascot, the XYAB buttons, the OS menu, and live gameplay on the monochrome OLED screen.

<video src="assets/m01-demo.mp4" controls width="100%" poster="assets/m01-hero-angle.png"></video>

If your markdown viewer does not play embedded video, [open m01-demo.mp4](assets/m01-demo.mp4) directly.

## Hardware views

| Front view | Side profile | Rear view |
| :---: | :---: | :---: |
| ![PIXELDECK M-01 straight-on front view](assets/m01-front-view.png) | ![PIXELDECK M-01 angled side profile showing scroll wheel and USB-C port](assets/m01-side-profile.png) | ![PIXELDECK M-01 rear view showing the magnetic ROM bay door and L/R paddles](assets/m01-rear-view.png) |

## What is inside

- Three.js 3D shell (`vendor/three.module.min.js`) with drag to orbit, mouse wheel zoom, front and rear flip on `Tab`, and clickable hardware controls.
- Live `1024x490` OLED canvas texture that scales up the `400x160` game canvas and lets you click menu rows directly.
- Four OLED color themes defined in `src/m01/screenCanvas.js`: Mono OLED, Classic Olive, Amber CRT, and Cyber Cyan.
- Red top-left lever with three states: sleep, normal at 60 Hz, and turbo at 90 Hz. Changing it updates the screen power state, LED glow, and game loop tick rate.
- Right-edge diamond-knurled scroll wheel for scrolling menus and changing master volume on the audio settings screen.
- Dot-matrix mascot pill that reacts to navigation, button presses, clicks, sleep, gameplay, and turbo mode.
- Rear magnetic ROM bay door that cycles through `M-01 OS`, `GRIDSTACK`, `COSMIC GRID`, and `BYTE EATER` when clicked.
- Web Audio synthesizer (`src/core/AudioManager.js`) with square-wave UI sound effects, a triangle-wave background loop, separate music and SFX toggles, and master volume in 10% steps. Audio unlocks on the first click, touch, or key press.
- Screen-reader status mirror showing the live clock, battery percentage from the Battery Status API (falling back to 100%), and mascot state.

## Games

| Game | Status | Notes |
| :--- | :--- | :--- |
| GridStack | Playable | Falling block puzzle with wall kicks, line clears, and hard drop. |
| Cosmic Grid | Playable | Alien shooter with continuous left/right movement and bonus UFOs. |
| Byte Eater | Playable | Snake game with a win state when the board fills up. |
| Pocket Jumper | Coming soon | Pre-game card appears in the menu, but starting the game is disabled. |
| Micro Quest | Coming soon | Pre-game card appears in the menu, but starting the game is disabled. |

## Controls

| Action | Keyboard | 3D console |
| :--- | :--- | :--- |
| Move or navigate | Arrow keys or `WASD` | Silver thumb disc |
| Confirm or action A | `Z` | `A` button |
| Back or exit game | `X` or `Esc` | `B` button |
| Pause or resume (confirm in menus) | `Enter` or `Space` | `X` button |
| Cycle OLED theme | `C` or `Shift` | `Y` button or rear `L` paddle |
| Toggle turbo speed | Not bound | Rear `R` paddle or top-left red lever |
| Scroll menu or master volume | `[` and `]` | Right knurled scroll wheel |
| Flip front and rear view | `Tab` | Drag outside the controls |
| Swap ROM cart | Not bound | Rear magnetic ROM bay |
| Zoom camera | Mouse wheel over empty space | Mouse wheel over empty space |

You can also click any visible menu row on the OLED screen to open it.

## Running locally

No build step or package install is required. Because `index.html` loads ES modules, serve the folder over HTTP instead of opening it with `file://`.

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000` in your browser. Any static file server works.

To run the Node assert-based tests covering game logic, engine timing, audio guards, and battery fallback:

```bash
node test.mjs
```

## Project structure

```text
/
├── assets/             # Product renders and demo video
├── blog/               # Dev blog page
├── legal/              # Privacy, terms, and MIT license pages
├── src/
│   ├── core/           # AudioManager, PetController, StatusHeader
│   ├── games/          # ByteEater, CosmicGrid, GridStack, MicroQuest, PocketJumper
│   ├── m01/            # Three.js shell, procedural textures, OLED and mascot renderers
│   ├── app.js          # App state, menu navigation, input wiring, render loop
│   ├── GameEngine.js   # Fixed-timestep loop, pause handling, overlays
│   └── PreGameCard.js  # Pre-game control cards
├── vendor/             # Vendored Three.js r160 module
├── index.html          # Main entry point
├── style.css           # Viewport and accessible status styling
├── test.mjs            # Game logic and engine tests
├── LICENSE             # MIT license
└── README.md           # Project documentation
```

## License and links

MIT License, copyright 2026 s0um1kx. See [LICENSE](LICENSE) for the full text. Dev notes live in [blog/index.html](blog/index.html), and legal pages live under [legal/](legal/).
