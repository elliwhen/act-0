# Stage Sandbox

[![CI](https://github.com/elliwhen/stage-sandbox/actions/workflows/ci.yml/badge.svg)](https://github.com/elliwhen/stage-sandbox/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Live app](https://img.shields.io/badge/try_it-elliwhen.github.io%2Fstage--sandbox-6c9bc6)](https://elliwhen.github.io/stage-sandbox/)

A 3D stage in the browser for sketching set designs, in theater language. Pick a stage, type `add a table center stage` or `two chairs downstage left`, and the pieces appear where a stage manager would put them. Nothing to install, no account, and everything stays in your own browser.

**Try it:** https://elliwhen.github.io/stage-sandbox/

![An Alice in Wonderland set built in Stage Sandbox: giant playing cards, a red throne, huge mushrooms and a tea party on a checkered floor](docs/wonderland.jpg)

## What it does

- **Stages:** end-on (proscenium), arena, black box, an everyday room, or a home, at any size in feet.
- **Stage directions as commands:** add, move, turn, resize, group, lock, and strike pieces by typing. Stage left is the actor's left. Typos are forgiven (`add a bigg coach` reads as "a big couch"), and a whole paragraph runs sentence by sentence as one undo step.
- **A big prop library:** furniture, platforms, open stairs, flats and doors, lamps, people with names, clothes, and dresses, and storybook pieces (giant mushrooms, cards, a throne, a checkered floor), each at a realistic size.
- **Blender-style editing:** drag to move (snaps to 3 inches), **G**/**R**/**S** handles, ⌘Z and ⌘⇧Z for undo and redo, docked panels.
- **People who walk:** `Sam crosses to downstage left` takes the shortest way around the furniture.
- **Light and scenery:** lighting by words (`make it a warm evening`), a turntable that really spins, painted backdrops, and pictures or videos projected on any wall.
- **Photo to 3D:** choose a photo of a real stage, and a depth model running in your browser rebuilds its floor, platforms, and stairs as pieces you can edit.
- **Storyboards:** place cameras on stage, look through them, and lay their shots out as a film strip. Several stories can share one set.
- **Sets you can share:** save sets by name, or copy a link that carries the whole set inside it, with no server involved. A clean view hides every button for screen recording.

## Commands to try

```
add a couch upstage center
add 3 chairs DSL
add an actor named Sweeney downstage left
Sweeney faces stage left
add a table
make the table 8 ft long
add a platform 8 ft by 4 ft
group the table and the chairs as dining set
turn dining set around
add a turntable
make it a cool night
strike chair 2
```

## Run it locally

You need [Node.js](https://nodejs.org) 24 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the test suite (Vitest, about 490 tests) |
| `npm run lint` | Checks the code with oxlint |
| `npm run build` | Type-checks and builds the app into `dist/` |
| `npm run deploy` | Builds the app and publishes it to GitHub Pages (the `gh-pages` branch) |

Every push to `main` runs the lint, the tests, and the build on GitHub Actions.

## How it works

- **The stage is plain data.** A `Scene` (in `src/stage/scene.ts`) holds the stage type and size and a list of props, each with a kind, position, rotation, size, and look. Everything the app does is a function from one scene to the next, which keeps it testable and makes undo a stack of past scenes (`src/stage/history.ts`).
- **Commands are parsed, then applied.** `parseCommand` (`src/stage/commands.ts`) turns a sentence into a typed command, after a spelling pass (`spelling.ts`), and `applyCommand` (`actions.ts`) applies it to the scene and writes the reply.
- **Three.js draws it.** `StageView.tsx` builds the theater (`buildStage.ts`, `room.ts`), and every prop is modeled in code (`propMeshes.ts`, `wonderland.ts`). Painted backdrops are drawn on a canvas at run time, so there are no image assets to license.
- **Machine learning in the browser.** [Depth Anything V2](https://huggingface.co/onnx-community/depth-anything-v2-small) estimates depth and [Grounding DINO](https://huggingface.co/onnx-community/grounding-dino-tiny-ONNX) finds stairs, both run by [transformers.js](https://huggingface.co/docs/transformers.js) in Web Workers. The models download once, about 27 MB for depth, and run on your own machine.
- **Saving without a server.** The scene and saved sets live in `localStorage`, and photos and videos in IndexedDB. A share link is the scene as JSON, compressed with [fflate](https://github.com/101arrowz/fflate) and put after the `#`, so it never reaches a server.

## Project layout

```
src/
  App.tsx            the app: panels, keyboard shortcuts, undo
  components/        React panels (command box, prop list, stage picker, storyboard, ...)
  stage/             the stage model, commands, 3D building, photo-to-3D, and their tests
public/              the tab icon
docs/                images for this README
```

## Privacy

Stage Sandbox has no server and no accounts. Your sets, photos, and storyboards stay in your browser. A share link contains the whole set, including its title and notes, so anyone with the link can read them.

## Credits

Built by Elli as an independent project for CS 124 at the University of Illinois, written together with [Claude Code](https://claude.com/claude-code).

Open-source pieces it stands on, each under its own license:

| Library | License |
| --- | --- |
| [three.js](https://threejs.org) | MIT |
| [React](https://react.dev) | MIT |
| [transformers.js](https://github.com/huggingface/transformers.js) | Apache-2.0 |
| [fflate](https://github.com/101arrowz/fflate) | MIT |
| [Inter](https://rsms.me/inter/) via [Fontsource](https://fontsource.org) | SIL Open Font License 1.1 |
| [Vite](https://vite.dev), [Vitest](https://vitest.dev), [fast-check](https://fast-check.dev), [oxlint](https://oxc.rs) | MIT |
| [TypeScript](https://www.typescriptlang.org) | Apache-2.0 |

The ML models are downloaded from Hugging Face at run time and are not part of this repository. See each model's page for its license.

## License

[MIT](LICENSE) © 2026 Elli
