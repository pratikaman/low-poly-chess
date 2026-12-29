import { create } from "zustand";
import type { Difficulty, PieceColor, PieceKind } from "../chess/types";

export type HudState = {
    turn: PieceColor;
    playerColor: PieceColor;
    difficulty: Difficulty;
    aiThinking: boolean;
    inCheck: boolean;
    isGameOver: boolean;
    statusText: string;
    lastMoveSAN: string;
    materialAdvantage: number;
    canUndo: boolean;
    pendingPromotion: boolean;
};

export const useHudStore = create<HudState>(() => ({
    turn: "w",
    playerColor: "w",
    difficulty: "club",
    aiThinking: false,
    inCheck: false,
    isGameOver: false,
    statusText: "Your Turn",
    lastMoveSAN: "",
    materialAdvantage: 0,
    canUndo: false,
    pendingPromotion: false,
}));

type GameActions = {
    onUndo: () => void;
    onNewGame: () => void;
    onCycleDifficulty: () => void;
    onToggleSide: () => void;
    onChoosePromotion: (kind: PieceKind) => void;
    onCancelPromotion: () => void;
};

const noop = (): void => {};

export const gameActions: GameActions = {
    onUndo: noop,
    onNewGame: noop,
    onCycleDifficulty: noop,
    onToggleSide: noop,
    onChoosePromotion: () => {},
    onCancelPromotion: noop,
};
