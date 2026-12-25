# ACT 0

[![CI](https://github.com/elliwhen/act-0/actions/workflows/ci.yml/badge.svg)](https://github.com/elliwhen/act-0/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**A 3D stage in your browser for sketching set designs, in theater language.**

![The ACT 0 workspace: a Hamilton-style set with brick walls, wooden galleries, two staircases, and the cast on a dark stage, with the list of pieces, the command line, and the Build, Stage, and Storyboard modes floating around it](docs/workspace.jpg)

<p>
  <img src="docs/house.jpg" width="32.5%" alt="The same set from the back of the balcony, over rows of seats">
  <img src="docs/orchestra.jpg" width="32.5%" alt="The same set from the orchestra seats">
  <img src="docs/from-the-stage.jpg" width="32.5%" alt="Looking out from the stage at the orchestra, mezzanine, and box seats, with the area lights on">
</p>

Pick a stage, type stage directions, and the set builds itself. No install, no account, and your work stays in your browser.

**Try it → [elliwhen.github.io/act-0](https://elliwhen.github.io/act-0/)**

## What you can do

- **Build with words:** `add a couch upstage center`, `add 3 chairs DSL`, `strike chair 2`
- **Stage people:** `add an actor named Sam downstage left`, then `Sam crosses to the table`
- **Light the scene:** `make it a warm evening`, `dim the lights`
- **Shape the space:** end-on, arena, black box, a room or a home, at any size, with a full theater house of seats (orchestra, balcony, and boxes) for an end-on stage
- **Plan shots:** place cameras, look through them, and lay them out as a storyboard
- **Share a set:** copy a link that carries the whole set inside it

## Run it locally

Requires [Node.js](https://nodejs.org) 24+.

```bash
npm install
npm run dev
```

Open http://localhost:5173. Run the tests with `npm test`.

## Built with

React, TypeScript, [Three.js](https://threejs.org), and Vite. Photo-to-3D uses a depth model that runs in the browser through [transformers.js](https://huggingface.co/docs/transformers.js).

Made by Elli with [Claude Code](https://claude.com/claude-code).

## License

[MIT](LICENSE)
