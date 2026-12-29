import "../../index.css";
import "./hud.css";
import { mount } from "clay/ui";
import type { Difficulty, PieceKind } from "../chess/types";
import { gameActions, useHudStore } from "../game/store";

function difficultyLabel(diff: Difficulty): string {
    switch (diff) {
        case "casual":
            return "AI: Casual";
        case "club":
            return "AI: Club";
        case "master":
            return "AI: Master";
    }
}

const PROMO_OPTIONS: readonly { readonly kind: PieceKind; readonly label: string }[] = [
    { kind: "q", label: "Queen" },
    { kind: "r", label: "Rook" },
    { kind: "b", label: "Bishop" },
    { kind: "n", label: "Knight" },
];

function ChessHud() {
    const turn = useHudStore((st) => st.turn);
    const playerColor = useHudStore((st) => st.playerColor);
    const difficulty = useHudStore((st) => st.difficulty);
    const inCheck = useHudStore((st) => st.inCheck);
    const isGameOver = useHudStore((st) => st.isGameOver);
    const statusText = useHudStore((st) => st.statusText);
    const lastMoveSAN = useHudStore((st) => st.lastMoveSAN);
    const materialAdvantage = useHudStore((st) => st.materialAdvantage);
    const canUndo = useHudStore((st) => st.canUndo);
    const pendingPromotion = useHudStore((st) => st.pendingPromotion);

    const playerMatDiff = playerColor === "w" ? materialAdvantage : -materialAdvantage;
    const matBadge = playerMatDiff > 0 ? `+${playerMatDiff}` : playerMatDiff < 0 ? `${playerMatDiff}` : "";

    return (
        <div className="chess-hud">
            <div className="hud-top-left">
                <div className={`turn-pip ${turn === "w" ? "turn-pip-white" : "turn-pip-black"}`} />
                <span className={`status-label ${inCheck || isGameOver ? "status-check" : ""}`}>{statusText}</span>
                {lastMoveSAN !== "" && <span className="meta-tag">{lastMoveSAN}</span>}
                {matBadge !== "" && <span className="meta-tag">{matBadge}</span>}
            </div>

            <div className="hud-top-right">
                <button className="hud-btn" onClick={() => gameActions.onCycleDifficulty()}>
                    {difficultyLabel(difficulty)}
                </button>
                <button className="hud-btn" onClick={() => gameActions.onToggleSide()}>
                    {playerColor === "w" ? "Side: White" : "Side: Black"}
                </button>
                <button className="hud-btn" disabled={!canUndo} onClick={() => gameActions.onUndo()}>
                    Undo
                </button>
                <button
                    className={`hud-btn ${isGameOver ? "hud-btn-primary" : ""}`}
                    onClick={() => gameActions.onNewGame()}
                >
                    {isGameOver ? "Play Again" : "New"}
                </button>
            </div>

            {pendingPromotion && (
                <div className="promo-bar">
                    {PROMO_OPTIONS.map((opt) => (
                        <button
                            key={opt.kind}
                            className="promo-btn"
                            onClick={() => gameActions.onChoosePromotion(opt.kind)}
                        >
                            {opt.label}
                        </button>
                    ))}
                    <button className="hud-btn" onClick={() => gameActions.onCancelPromotion()}>
                        Cancel
                    </button>
                </div>
            )}
        </div>
    );
}

mount(<ChessHud />);
