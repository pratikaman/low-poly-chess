export type PieceColor = "w" | "b";
export type PieceKind = "p" | "n" | "b" | "r" | "q" | "k";

export type Piece = {
    readonly id: number;
    readonly color: PieceColor;
    kind: PieceKind;
};

export type CastlingRights = {
    wK: boolean;
    wQ: boolean;
    bK: boolean;
    bQ: boolean;
};

export type ChessMove = {
    readonly from: number;
    readonly to: number;
    readonly pieceKind: PieceKind;
    readonly pieceColor: PieceColor;
    readonly capturedKind: PieceKind | null;
    readonly capturedSquare: number;
    readonly promotion: PieceKind | null;
    readonly isCastleKing: boolean;
    readonly isCastleQueen: boolean;
    readonly isEnPassant: boolean;
    readonly isDoublePawnPush: boolean;
};

export type GameOutcome =
    | { readonly kind: "ongoing"; readonly inCheck: boolean }
    | { readonly kind: "checkmate"; readonly winner: PieceColor }
    | { readonly kind: "stalemate" }
    | { readonly kind: "draw"; readonly reason: string };

export type Difficulty = "casual" | "club" | "master";
