import "./src/world/environment";
import { updateChessGame } from "./src/game/chessGame";
import "./src/ui/hud";

export function update(dt: number): void {
    updateChessGame(dt);
}
