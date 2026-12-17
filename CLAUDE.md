# ACT 0

A 3D stage in the browser for sketching set designs. Pick a stage type (end-on, arena, black box, room, or home) and type commands in theater language ("add a table center stage", "two chairs downstage left") to place pieces. A photo of a real stage can become 3D through a depth-estimation model that runs in the browser. It draws on theater and stage-design experience and an interest in computer vision. Called Stage Sandbox until 2026-12-10.

- **Live app:** https://elliwhen.github.io/act-0/
- **Code:** https://github.com/elliwhen/act-0
- **Current milestone:** Photo to 3D: a stage photo becomes a 3D set that fits together like the real one (floor, platforms on legs, open stairs climbing onto them, posts holding them up, in the photo's colors). Finish line: Hamilton's built set, seen from the audience, looks like the photo.

## Platform and stack

A web app built with React, TypeScript, Three.js and Vite, tested with Vitest and fast-check, linted with oxlint. It is designed for a MacBook in Safari and Chrome. There is no server: scenes and saved sets live in localStorage, and photos and backdrops in IndexedDB. Share links carry the whole set after the `#`, compressed with fflate. The ML models (Depth Anything V2, Grounding DINO) run in Web Workers through transformers.js. Everything must stay free: no paid APIs or servers. Features that need Claude work through copy and paste on claude.ai.

The browser storage names (`stage.*` keys and the `stage-sandbox` IndexedDB database) keep their old names on purpose, so nobody loses saved work.

## Run and test

Node.js 24 or newer.

- `npm install`, then `npm run dev` and open http://localhost:5173
- `npm test`: the test suite
- `npm run lint`: oxlint
- `npm run build`: type-check and build into `dist/`
- `npm run deploy`: build and publish to GitHub Pages (the `gh-pages` branch of elliwhen/act-0)

CI on GitHub Actions runs lint, tests and build on every push to `main`. Before committing: tests pass, `tsc` and lint are clean, and the change has been tried in the browser.

## Working together

- **Collaboration style:** Explained. Claude writes the code and explains what it is doing and why. The owner steers the direction and makes the product decisions.
- **Approval:** ask before pushing to GitHub or deploying the site.
- **Standing corrections:**
  - "I prefer an iterative, experimental workflow. I don't want you to ask for clarification at every step, especially for subjective design decisions. I'd rather you make a reasonable first attempt and let me refine it through feedback. However, when I'm explicitly requesting a feature or when something is technically ambiguous, you should clarify before proceeding instead of making assumptions."
  - "I don't want every question or piece of feedback to be treated as a correction. Sometimes I'm just exploring, learning, or figuring out what I want. I'd prefer you to distinguish between those situations instead of assuming something went wrong every time I ask a question."

## How I want to learn

I want to understand what I'm building, not just end up with a working product.

- **When to explain:** whenever you implement a major feature, introduce a new algorithm or data structure, or make an important technical decision, explain what you did, why you chose that approach, and what alternatives exist. Don't interrupt for every minor change or bug fix.
- **Questions:** ask me to predict how something works before explaining it, and occasionally quiz me afterward to make sure I actually understand it. Revisit concepts we discussed before so I don't just forget them.
- **Courses:** connect concepts to the CS courses I'm taking whenever relevant.
- **Deadlines:** if I'm working under a deadline, prioritize completing the task, and revisit the important concepts afterward.
