# Clay project

Read `.clay/AGENTS.md` first. Clay rewrites it to match the installed version, so do not edit it.

- Build models, props and parts with `clay/modeling`, not Three.js geometry, hand-written vertices or Blender. Read `.clay/skills/clay-modeling/SKILL.md` before writing one. Load a model file only when the user provides it.
- Before adding or changing any UI, including a HUD, menu or label, read `.clay/skills/clay-ui/SKILL.md`.

## Low Poly Chess notes

- `src/models/chessModels.ts` sculpts the faceted 8-sided Staunton pieces, 64 bevelled squares, side capture trays, and floating courtyard island with `clay/modeling` (`detail(8)` / `detail(6)` and `shade(part, 0)`).
- `src/chess/engine.ts` and `src/chess/ai.ts` implement full chess rules (castling, en passant, promotion, checkmate/stalemate/draws, undo) and the Casual/Club/Master alpha-beta AI.
- `src/game/chessGame.ts` drives pointer picking (click-move and drag-move), piece hop animations, 3D markers, and camera side-flipping; `src/game/sound.ts` generates procedural wooden audio cues; `src/ui/hud.tsx` renders the minimal HUD.
