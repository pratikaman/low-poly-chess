import type {
    CastlingRights,
    ChessMove,
    GameOutcome,
    Piece,
    PieceColor,
    PieceKind,
} from "./types";

export type UndoSnapshot = {
    readonly board: (Piece | null)[];
    readonly turn: PieceColor;
    readonly castling: CastlingRights;
    readonly epSquare: number;
    readonly halfMoveClock: number;
    readonly fullMoveNumber: number;
    readonly capturedByWhite: Piece[];
    readonly capturedByBlack: Piece[];
    readonly lastMove: ChessMove | null;
    readonly positionCounts: Map<string, number>;
    readonly moveSANHistory: string[];
};

type StepDir = {
    readonly df: number;
    readonly dr: number;
};

const KNIGHT_DELTAS: readonly StepDir[] = [
    { df: -2, dr: -1 },
    { df: -1, dr: -2 },
    { df: 1, dr: -2 },
    { df: 2, dr: -1 },
    { df: 2, dr: 1 },
    { df: 1, dr: 2 },
    { df: -1, dr: 2 },
    { df: -2, dr: 1 },
];

const KING_DELTAS: readonly StepDir[] = [
    { df: -1, dr: -1 },
    { df: 0, dr: -1 },
    { df: 1, dr: -1 },
    { df: 1, dr: 0 },
    { df: 1, dr: 1 },
    { df: 0, dr: 1 },
    { df: -1, dr: 1 },
    { df: -1, dr: 0 },
];

const BISHOP_DIRS: readonly StepDir[] = [
    { df: -1, dr: -1 },
    { df: 1, dr: -1 },
    { df: 1, dr: 1 },
    { df: -1, dr: 1 },
];

const ROOK_DIRS: readonly StepDir[] = [
    { df: 0, dr: -1 },
    { df: 1, dr: 0 },
    { df: 0, dr: 1 },
    { df: -1, dr: 0 },
];

const QUEEN_DIRS: readonly StepDir[] = [
    { df: -1, dr: -1 },
    { df: 0, dr: -1 },
    { df: 1, dr: -1 },
    { df: 1, dr: 0 },
    { df: 1, dr: 1 },
    { df: 0, dr: 1 },
    { df: -1, dr: 1 },
    { df: -1, dr: 0 },
];

const PROMOTION_KINDS: readonly PieceKind[] = ["q", "r", "b", "n"];
const FILE_NAMES = "abcdefgh";

export function oppositeColor(color: PieceColor): PieceColor {
    return color === "w" ? "b" : "w";
}

export function squareName(sq: number): string {
    const file = sq % 8;
    const rank = Math.floor(sq / 8);
    return `${FILE_NAMES.charAt(file)}${rank + 1}`;
}

export function pieceValue(kind: PieceKind): number {
    switch (kind) {
        case "p":
            return 1;
        case "n":
            return 3;
        case "b":
            return 3;
        case "r":
            return 5;
        case "q":
            return 9;
        case "k":
            return 0;
    }
}

function clonePiece(p: Piece | null): Piece | null {
    if (p === null) return null;
    return { id: p.id, color: p.color, kind: p.kind };
}

function cloneBoard(board: readonly (Piece | null)[]): (Piece | null)[] {
    const copy: (Piece | null)[] = [];
    for (let i = 0; i < 64; i++) {
        copy.push(clonePiece(board[i] ?? null));
    }
    return copy;
}

function cloneCastling(c: CastlingRights): CastlingRights {
    return { wK: c.wK, wQ: c.wQ, bK: c.bK, bQ: c.bQ };
}

export class ChessEngine {
    board: (Piece | null)[] = new Array<Piece | null>(64).fill(null);
    turn: PieceColor = "w";
    castling: CastlingRights = { wK: true, wQ: true, bK: true, bQ: true };
    epSquare = -1;
    halfMoveClock = 0;
    fullMoveNumber = 1;
    capturedByWhite: Piece[] = [];
    capturedByBlack: Piece[] = [];
    lastMove: ChessMove | null = null;
    moveSANHistory: string[] = [];

    private nextPieceId = 1;
    private positionCounts = new Map<string, number>();
    private history: UndoSnapshot[] = [];

    constructor() {
        this.reset();
    }

    reset(): void {
        this.board = new Array<Piece | null>(64).fill(null);
        this.turn = "w";
        this.castling = { wK: true, wQ: true, bK: true, bQ: true };
        this.epSquare = -1;
        this.halfMoveClock = 0;
        this.fullMoveNumber = 1;
        this.capturedByWhite = [];
        this.capturedByBlack = [];
        this.lastMove = null;
        this.moveSANHistory = [];
        this.nextPieceId = 1;
        this.positionCounts = new Map<string, number>();
        this.history = [];

        const backRank: PieceKind[] = ["r", "n", "b", "q", "k", "b", "n", "r"];
        for (let file = 0; file < 8; file++) {
            const kind = backRank[file] ?? "p";
            this.board[file] = this.makePiece("w", kind);
            this.board[8 + file] = this.makePiece("w", "p");
            this.board[48 + file] = this.makePiece("b", "p");
            this.board[56 + file] = this.makePiece("b", kind);
        }

        this.recordCurrentPosition();
    }

    private makePiece(color: PieceColor, kind: PieceKind): Piece {
        const piece: Piece = {
            id: this.nextPieceId,
            color,
            kind,
        };
        this.nextPieceId += 1;
        return piece;
    }

    canUndo(): boolean {
        return this.history.length > 0;
    }

    undo(): boolean {
        const snap = this.history.pop();
        if (snap === undefined) return false;
        this.board = cloneBoard(snap.board);
        this.turn = snap.turn;
        this.castling = cloneCastling(snap.castling);
        this.epSquare = snap.epSquare;
        this.halfMoveClock = snap.halfMoveClock;
        this.fullMoveNumber = snap.fullMoveNumber;
        this.capturedByWhite = snap.capturedByWhite.map((p): Piece => ({ id: p.id, color: p.color, kind: p.kind }));
        this.capturedByBlack = snap.capturedByBlack.map((p): Piece => ({ id: p.id, color: p.color, kind: p.kind }));
        this.lastMove = snap.lastMove;
        this.moveSANHistory = [...snap.moveSANHistory];
        const restoredCounts = new Map<string, number>();
        snap.positionCounts.forEach((v, k) => {
            restoredCounts.set(k, v);
        });
        this.positionCounts = restoredCounts;
        return true;
    }

    private saveSnapshot(): void {
        const countsCopy = new Map<string, number>();
        this.positionCounts.forEach((v, k) => {
            countsCopy.set(k, v);
        });
        this.history.push({
            board: cloneBoard(this.board),
            turn: this.turn,
            castling: cloneCastling(this.castling),
            epSquare: this.epSquare,
            halfMoveClock: this.halfMoveClock,
            fullMoveNumber: this.fullMoveNumber,
            capturedByWhite: this.capturedByWhite.map((p): Piece => ({ id: p.id, color: p.color, kind: p.kind })),
            capturedByBlack: this.capturedByBlack.map((p): Piece => ({ id: p.id, color: p.color, kind: p.kind })),
            lastMove: this.lastMove,
            positionCounts: countsCopy,
            moveSANHistory: [...this.moveSANHistory],
        });
    }

    positionKey(): string {
        let out = "";
        for (let i = 0; i < 64; i++) {
            const p = this.board[i] ?? null;
            if (p === null) {
                out += ".";
            } else {
                out += p.color === "w" ? p.kind.toUpperCase() : p.kind;
            }
        }
        const c = `${this.castling.wK ? "K" : ""}${this.castling.wQ ? "Q" : ""}${this.castling.bK ? "k" : ""}${this.castling.bQ ? "q" : ""}`;
        return `${out}|${this.turn}|${c}|${this.epSquare}`;
    }

    private recordCurrentPosition(): void {
        const key = this.positionKey();
        const prev = this.positionCounts.get(key) ?? 0;
        this.positionCounts.set(key, prev + 1);
    }

    findKingSquare(color: PieceColor, boardRef: readonly (Piece | null)[] = this.board): number {
        for (let i = 0; i < 64; i++) {
            const p = boardRef[i] ?? null;
            if (p !== null && p.color === color && p.kind === "k") {
                return i;
            }
        }
        return -1;
    }

    isSquareAttacked(square: number, byColor: PieceColor, boardRef: readonly (Piece | null)[] = this.board): boolean {
        const file = square % 8;
        const rank = Math.floor(square / 8);

        // Pawn attacks
        const pawnSourceRank = byColor === "w" ? rank - 1 : rank + 1;
        if (pawnSourceRank >= 0 && pawnSourceRank < 8) {
            if (file - 1 >= 0) {
                const p = boardRef[pawnSourceRank * 8 + (file - 1)] ?? null;
                if (p !== null && p.color === byColor && p.kind === "p") return true;
            }
            if (file + 1 < 8) {
                const p = boardRef[pawnSourceRank * 8 + (file + 1)] ?? null;
                if (p !== null && p.color === byColor && p.kind === "p") return true;
            }
        }

        // Knight attacks
        for (let i = 0; i < KNIGHT_DELTAS.length; i++) {
            const d = KNIGHT_DELTAS[i];
            if (d === undefined) continue;
            const nf = file + d.df;
            const nr = rank + d.dr;
            if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
                const p = boardRef[nr * 8 + nf] ?? null;
                if (p !== null && p.color === byColor && p.kind === "n") return true;
            }
        }

        // King attacks
        for (let i = 0; i < KING_DELTAS.length; i++) {
            const d = KING_DELTAS[i];
            if (d === undefined) continue;
            const nf = file + d.df;
            const nr = rank + d.dr;
            if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
                const p = boardRef[nr * 8 + nf] ?? null;
                if (p !== null && p.color === byColor && p.kind === "k") return true;
            }
        }

        // Diagonal attacks (Bishop / Queen)
        for (let i = 0; i < BISHOP_DIRS.length; i++) {
            const d = BISHOP_DIRS[i];
            if (d === undefined) continue;
            let nf = file + d.df;
            let nr = rank + d.dr;
            while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
                const p = boardRef[nr * 8 + nf] ?? null;
                if (p !== null) {
                    if (p.color === byColor && (p.kind === "b" || p.kind === "q")) return true;
                    break;
                }
                nf += d.df;
                nr += d.dr;
            }
        }

        // Orthogonal attacks (Rook / Queen)
        for (let i = 0; i < ROOK_DIRS.length; i++) {
            const d = ROOK_DIRS[i];
            if (d === undefined) continue;
            let nf = file + d.df;
            let nr = rank + d.dr;
            while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
                const p = boardRef[nr * 8 + nf] ?? null;
                if (p !== null) {
                    if (p.color === byColor && (p.kind === "r" || p.kind === "q")) return true;
                    break;
                }
                nf += d.df;
                nr += d.dr;
            }
        }

        return false;
    }

    isInCheck(color: PieceColor, boardRef: readonly (Piece | null)[] = this.board): boolean {
        const kingSq = this.findKingSquare(color, boardRef);
        if (kingSq < 0) return false;
        return this.isSquareAttacked(kingSq, oppositeColor(color), boardRef);
    }

    generateLegalMoves(forColor: PieceColor = this.turn): ChessMove[] {
        const pseudo = this.generatePseudoLegalMoves(forColor);
        const legal: ChessMove[] = [];
        for (let i = 0; i < pseudo.length; i++) {
            const move = pseudo[i];
            if (move !== undefined && this.isMoveLegal(move)) {
                legal.push(move);
            }
        }
        return legal;
    }

    getLegalMovesFrom(square: number): ChessMove[] {
        const piece = this.board[square] ?? null;
        if (piece === null || piece.color !== this.turn) return [];
        const all = this.generateLegalMoves(this.turn);
        return all.filter((m) => m.from === square);
    }

    private isMoveLegal(move: ChessMove): boolean {
        const testBoard = cloneBoard(this.board);
        const moving = testBoard[move.from] ?? null;
        if (moving === null) return false;

        if (move.isEnPassant && move.capturedSquare >= 0) {
            testBoard[move.capturedSquare] = null;
        }
        testBoard[move.from] = null;
        const placed: Piece = {
            id: moving.id,
            color: moving.color,
            kind: move.promotion !== null ? move.promotion : moving.kind,
        };
        testBoard[move.to] = placed;

        if (move.isCastleKing) {
            const rankBase = moving.color === "w" ? 0 : 56;
            const rook = testBoard[rankBase + 7] ?? null;
            testBoard[rankBase + 7] = null;
            testBoard[rankBase + 5] = rook;
        } else if (move.isCastleQueen) {
            const rankBase = moving.color === "w" ? 0 : 56;
            const rook = testBoard[rankBase] ?? null;
            testBoard[rankBase] = null;
            testBoard[rankBase + 3] = rook;
        }

        return !this.isInCheck(moving.color, testBoard);
    }

    private generatePseudoLegalMoves(color: PieceColor): ChessMove[] {
        const moves: ChessMove[] = [];
        const enemy = oppositeColor(color);

        for (let sq = 0; sq < 64; sq++) {
            const piece = this.board[sq] ?? null;
            if (piece === null || piece.color !== color) continue;

            const file = sq % 8;
            const rank = Math.floor(sq / 8);

            if (piece.kind === "p") {
                const dir = color === "w" ? 1 : -1;
                const startRank = color === "w" ? 1 : 6;
                const promoRank = color === "w" ? 7 : 0;
                const nextRank = rank + dir;

                if (nextRank >= 0 && nextRank < 8) {
                    const oneStep = nextRank * 8 + file;
                    if ((this.board[oneStep] ?? null) === null) {
                        if (nextRank === promoRank) {
                            for (let pIdx = 0; pIdx < PROMOTION_KINDS.length; pIdx++) {
                                const pk = PROMOTION_KINDS[pIdx] ?? "q";
                                moves.push(this.createMove(sq, oneStep, piece, null, -1, pk, false, false, false, false));
                            }
                        } else {
                            moves.push(this.createMove(sq, oneStep, piece, null, -1, null, false, false, false, false));
                            if (rank === startRank) {
                                const twoStep = (rank + dir * 2) * 8 + file;
                                if ((this.board[twoStep] ?? null) === null) {
                                    moves.push(
                                        this.createMove(sq, twoStep, piece, null, -1, null, false, false, false, true),
                                    );
                                }
                            }
                        }
                    }

                    // Diagonal captures & en passant
                    const capFiles = [file - 1, file + 1];
                    for (let cIdx = 0; cIdx < capFiles.length; cIdx++) {
                        const cf = capFiles[cIdx] ?? -1;
                        if (cf < 0 || cf >= 8) continue;
                        const targetSq = nextRank * 8 + cf;
                        const targetPiece = this.board[targetSq] ?? null;
                        if (targetPiece !== null && targetPiece.color === enemy) {
                            if (nextRank === promoRank) {
                                for (let pIdx = 0; pIdx < PROMOTION_KINDS.length; pIdx++) {
                                    const pk = PROMOTION_KINDS[pIdx] ?? "q";
                                    moves.push(
                                        this.createMove(
                                            sq,
                                            targetSq,
                                            piece,
                                            targetPiece.kind,
                                            targetSq,
                                            pk,
                                            false,
                                            false,
                                            false,
                                            false,
                                        ),
                                    );
                                }
                            } else {
                                moves.push(
                                    this.createMove(
                                        sq,
                                        targetSq,
                                        piece,
                                        targetPiece.kind,
                                        targetSq,
                                        null,
                                        false,
                                        false,
                                        false,
                                        false,
                                    ),
                                );
                            }
                        } else if (targetSq === this.epSquare) {
                            const epCapturedSq = rank * 8 + cf;
                            const epPawn = this.board[epCapturedSq] ?? null;
                            if (epPawn !== null && epPawn.color === enemy && epPawn.kind === "p") {
                                moves.push(
                                    this.createMove(
                                        sq,
                                        targetSq,
                                        piece,
                                        "p",
                                        epCapturedSq,
                                        null,
                                        false,
                                        false,
                                        true,
                                        false,
                                    ),
                                );
                            }
                        }
                    }
                }
            } else if (piece.kind === "n") {
                for (let i = 0; i < KNIGHT_DELTAS.length; i++) {
                    const d = KNIGHT_DELTAS[i];
                    if (d === undefined) continue;
                    const nf = file + d.df;
                    const nr = rank + d.dr;
                    if (nf < 0 || nf >= 8 || nr < 0 || nr >= 8) continue;
                    const to = nr * 8 + nf;
                    const occ = this.board[to] ?? null;
                    if (occ === null) {
                        moves.push(this.createMove(sq, to, piece, null, -1, null, false, false, false, false));
                    } else if (occ.color === enemy) {
                        moves.push(this.createMove(sq, to, piece, occ.kind, to, null, false, false, false, false));
                    }
                }
            } else if (piece.kind === "b" || piece.kind === "r" || piece.kind === "q") {
                const dirs: readonly StepDir[] =
                    piece.kind === "b" ? BISHOP_DIRS : piece.kind === "r" ? ROOK_DIRS : QUEEN_DIRS;
                for (let i = 0; i < dirs.length; i++) {
                    const d = dirs[i];
                    if (d === undefined) continue;
                    let nf = file + d.df;
                    let nr = rank + d.dr;
                    while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
                        const to = nr * 8 + nf;
                        const occ = this.board[to] ?? null;
                        if (occ === null) {
                            moves.push(this.createMove(sq, to, piece, null, -1, null, false, false, false, false));
                        } else {
                            if (occ.color === enemy) {
                                moves.push(
                                    this.createMove(sq, to, piece, occ.kind, to, null, false, false, false, false),
                                );
                            }
                            break;
                        }
                        nf += d.df;
                        nr += d.dr;
                    }
                }
            } else if (piece.kind === "k") {
                for (let i = 0; i < KING_DELTAS.length; i++) {
                    const d = KING_DELTAS[i];
                    if (d === undefined) continue;
                    const nf = file + d.df;
                    const nr = rank + d.dr;
                    if (nf < 0 || nf >= 8 || nr < 0 || nr >= 8) continue;
                    const to = nr * 8 + nf;
                    const occ = this.board[to] ?? null;
                    if (occ === null) {
                        moves.push(this.createMove(sq, to, piece, null, -1, null, false, false, false, false));
                    } else if (occ.color === enemy) {
                        moves.push(this.createMove(sq, to, piece, occ.kind, to, null, false, false, false, false));
                    }
                }

                // Castling
                if (color === "w" && sq === 4) {
                    if (
                        this.castling.wK &&
                        (this.board[5] ?? null) === null &&
                        (this.board[6] ?? null) === null &&
                        !this.isSquareAttacked(4, "b") &&
                        !this.isSquareAttacked(5, "b") &&
                        !this.isSquareAttacked(6, "b")
                    ) {
                        const rook = this.board[7] ?? null;
                        if (rook !== null && rook.color === "w" && rook.kind === "r") {
                            moves.push(this.createMove(4, 6, piece, null, -1, null, true, false, false, false));
                        }
                    }
                    if (
                        this.castling.wQ &&
                        (this.board[1] ?? null) === null &&
                        (this.board[2] ?? null) === null &&
                        (this.board[3] ?? null) === null &&
                        !this.isSquareAttacked(4, "b") &&
                        !this.isSquareAttacked(3, "b") &&
                        !this.isSquareAttacked(2, "b")
                    ) {
                        const rook = this.board[0] ?? null;
                        if (rook !== null && rook.color === "w" && rook.kind === "r") {
                            moves.push(this.createMove(4, 2, piece, null, -1, null, false, true, false, false));
                        }
                    }
                } else if (color === "b" && sq === 60) {
                    if (
                        this.castling.bK &&
                        (this.board[61] ?? null) === null &&
                        (this.board[62] ?? null) === null &&
                        !this.isSquareAttacked(60, "w") &&
                        !this.isSquareAttacked(61, "w") &&
                        !this.isSquareAttacked(62, "w")
                    ) {
                        const rook = this.board[63] ?? null;
                        if (rook !== null && rook.color === "b" && rook.kind === "r") {
                            moves.push(this.createMove(60, 62, piece, null, -1, null, true, false, false, false));
                        }
                    }
                    if (
                        this.castling.bQ &&
                        (this.board[57] ?? null) === null &&
                        (this.board[58] ?? null) === null &&
                        (this.board[59] ?? null) === null &&
                        !this.isSquareAttacked(60, "w") &&
                        !this.isSquareAttacked(59, "w") &&
                        !this.isSquareAttacked(58, "w")
                    ) {
                        const rook = this.board[56] ?? null;
                        if (rook !== null && rook.color === "b" && rook.kind === "r") {
                            moves.push(this.createMove(60, 58, piece, null, -1, null, false, true, false, false));
                        }
                    }
                }
            }
        }

        return moves;
    }

    private createMove(
        from: number,
        to: number,
        piece: Piece,
        capturedKind: PieceKind | null,
        capturedSquare: number,
        promotion: PieceKind | null,
        isCastleKing: boolean,
        isCastleQueen: boolean,
        isEnPassant: boolean,
        isDoublePawnPush: boolean,
    ): ChessMove {
        return {
            from,
            to,
            pieceKind: piece.kind,
            pieceColor: piece.color,
            capturedKind,
            capturedSquare,
            promotion,
            isCastleKing,
            isCastleQueen,
            isEnPassant,
            isDoublePawnPush,
        };
    }

    makeMove(move: ChessMove, recordHistory = true): Piece | null {
        if (recordHistory) {
            this.saveSnapshot();
        }

        const moving = this.board[move.from] ?? null;
        if (moving === null) return null;

        let capturedPiece: Piece | null = null;
        if (move.capturedKind !== null && move.capturedSquare >= 0) {
            capturedPiece = this.board[move.capturedSquare] ?? null;
            this.board[move.capturedSquare] = null;
            if (capturedPiece !== null) {
                if (moving.color === "w") {
                    this.capturedByWhite.push(capturedPiece);
                } else {
                    this.capturedByBlack.push(capturedPiece);
                }
            }
        }

        this.board[move.from] = null;
        if (move.promotion !== null) {
            moving.kind = move.promotion;
        }
        this.board[move.to] = moving;

        if (move.isCastleKing) {
            const rankBase = moving.color === "w" ? 0 : 56;
            const rook = this.board[rankBase + 7] ?? null;
            this.board[rankBase + 7] = null;
            this.board[rankBase + 5] = rook;
        } else if (move.isCastleQueen) {
            const rankBase = moving.color === "w" ? 0 : 56;
            const rook = this.board[rankBase] ?? null;
            this.board[rankBase] = null;
            this.board[rankBase + 3] = rook;
        }

        // Update castling rights
        if (move.pieceKind === "k") {
            if (moving.color === "w") {
                this.castling.wK = false;
                this.castling.wQ = false;
            } else {
                this.castling.bK = false;
                this.castling.bQ = false;
            }
        }
        if (move.from === 0 || move.to === 0) this.castling.wQ = false;
        if (move.from === 7 || move.to === 7) this.castling.wK = false;
        if (move.from === 56 || move.to === 56) this.castling.bQ = false;
        if (move.from === 63 || move.to === 63) this.castling.bK = false;

        // En passant square
        if (move.isDoublePawnPush) {
            this.epSquare = moving.color === "w" ? move.from + 8 : move.from - 8;
        } else {
            this.epSquare = -1;
        }

        // Clocks
        if (move.pieceKind === "p" || move.capturedKind !== null) {
            this.halfMoveClock = 0;
        } else {
            this.halfMoveClock += 1;
        }
        if (this.turn === "b") {
            this.fullMoveNumber += 1;
        }

        this.turn = oppositeColor(this.turn);
        this.lastMove = move;
        this.recordCurrentPosition();

        if (recordHistory) {
            const san = this.formatMoveShort(move);
            this.moveSANHistory.push(san);
        }

        return capturedPiece;
    }

    private formatMoveShort(move: ChessMove): string {
        if (move.isCastleKing) return "O-O";
        if (move.isCastleQueen) return "O-O-O";
        const pieceLetter = move.pieceKind === "p" ? "" : move.pieceKind.toUpperCase();
        const capMark = move.capturedKind !== null ? (move.pieceKind === "p" ? `${FILE_NAMES.charAt(move.from % 8)}x` : "x") : "";
        const promoMark = move.promotion !== null ? `=${move.promotion.toUpperCase()}` : "";
        const checkMark = this.isInCheck(this.turn) ? (this.generateLegalMoves(this.turn).length === 0 ? "#" : "+") : "";
        return `${pieceLetter}${capMark}${squareName(move.to)}${promoMark}${checkMark}`;
    }

    materialBalanceWhiteMinusBlack(): number {
        let score = 0;
        for (let i = 0; i < 64; i++) {
            const p = this.board[i] ?? null;
            if (p === null) continue;
            const val = pieceValue(p.kind);
            score += p.color === "w" ? val : -val;
        }
        return score;
    }

    private hasInsufficientMaterial(): boolean {
        const minors: { color: PieceColor; kind: PieceKind; sqColor: number }[] = [];
        for (let i = 0; i < 64; i++) {
            const p = this.board[i] ?? null;
            if (p === null || p.kind === "k") continue;
            if (p.kind === "p" || p.kind === "r" || p.kind === "q") return false;
            const sqColor = ((i % 8) + Math.floor(i / 8)) % 2;
            minors.push({ color: p.color, kind: p.kind, sqColor });
        }
        if (minors.length <= 1) return true;
        if (minors.length === 2) {
            const a = minors[0];
            const b = minors[1];
            if (a !== undefined && b !== undefined && a.kind === "b" && b.kind === "b" && a.color !== b.color) {
                return a.sqColor === b.sqColor;
            }
        }
        return false;
    }

    getOutcome(): GameOutcome {
        const legal = this.generateLegalMoves(this.turn);
        const inCheck = this.isInCheck(this.turn);
        if (legal.length === 0) {
            if (inCheck) {
                return { kind: "checkmate", winner: oppositeColor(this.turn) };
            }
            return { kind: "stalemate" };
        }
        if (this.hasInsufficientMaterial()) {
            return { kind: "draw", reason: "Insufficient Material" };
        }
        if (this.halfMoveClock >= 100) {
            return { kind: "draw", reason: "50-Move Rule" };
        }
        const reps = this.positionCounts.get(this.positionKey()) ?? 0;
        if (reps >= 3) {
            return { kind: "draw", reason: "Threefold Repetition" };
        }
        return { kind: "ongoing", inCheck };
    }

    cloneForSearch(): ChessEngine {
        const copy = new ChessEngine();
        copy.board = cloneBoard(this.board);
        copy.turn = this.turn;
        copy.castling = cloneCastling(this.castling);
        copy.epSquare = this.epSquare;
        copy.halfMoveClock = this.halfMoveClock;
        copy.fullMoveNumber = this.fullMoveNumber;
        copy.lastMove = this.lastMove;
        const counts = new Map<string, number>();
        this.positionCounts.forEach((v, k) => {
            counts.set(k, v);
        });
        copy.positionCounts = counts;
        return copy;
    }
}
