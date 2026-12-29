import { ChessEngine, oppositeColor } from "./engine";
import type { ChessMove, Difficulty, PieceColor, PieceKind } from "./types";

const BASE_VALUES = {
    p: 100,
    n: 320,
    b: 330,
    r: 500,
    q: 900,
    k: 20000,
};

// Piece-square tables indexed from White's view: rank 0 (a1..h1) to rank 7 (a8..h8)
const PAWN_PST: readonly number[] = [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, -20, -20, 10, 10, 5,
    5, -5, -10, 0, 0, -10, -5, 5,
    0, 0, 0, 22, 22, 0, 0, 0,
    5, 5, 12, 26, 26, 12, 5, 5,
    12, 12, 20, 32, 32, 20, 12, 12,
    50, 50, 50, 50, 50, 50, 50, 50,
    0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_PST: readonly number[] = [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -30, 5, 12, 16, 16, 12, 5, -30,
    -30, 5, 16, 22, 22, 16, 5, -30,
    -30, 8, 16, 22, 22, 16, 8, -30,
    -30, 5, 12, 16, 16, 12, 5, -30,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_PST: readonly number[] = [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 6, 0, 0, 0, 0, 6, -10,
    -10, 10, 10, 12, 12, 10, 10, -10,
    -10, 0, 12, 14, 14, 12, 0, -10,
    -10, 6, 8, 14, 14, 8, 6, -10,
    -10, 0, 8, 10, 10, 8, 0, -10,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_PST: readonly number[] = [
    0, 0, 4, 8, 8, 4, 0, 0,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    8, 14, 14, 14, 14, 14, 14, 8,
    0, 0, 0, 0, 0, 0, 0, 0,
];

const QUEEN_PST: readonly number[] = [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 4, 0, 0, 0, 0, -10,
    -10, 4, 6, 6, 6, 6, 0, -10,
    0, 0, 6, 8, 8, 6, 0, -5,
    -5, 0, 6, 8, 8, 6, 0, -5,
    -10, 0, 6, 6, 6, 6, 0, -10,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_MID_PST: readonly number[] = [
    20, 30, 12, 0, 0, 10, 30, 20,
    20, 20, -5, -5, -5, -5, 20, 20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
];

function kindValue(kind: PieceKind): number {
    switch (kind) {
        case "p":
            return BASE_VALUES.p;
        case "n":
            return BASE_VALUES.n;
        case "b":
            return BASE_VALUES.b;
        case "r":
            return BASE_VALUES.r;
        case "q":
            return BASE_VALUES.q;
        case "k":
            return BASE_VALUES.k;
    }
}

function pstBonus(kind: PieceKind, sq: number, color: PieceColor): number {
    const file = sq % 8;
    const rank = Math.floor(sq / 8);
    const idx = color === "w" ? rank * 8 + file : (7 - rank) * 8 + file;
    switch (kind) {
        case "p":
            return PAWN_PST[idx] ?? 0;
        case "n":
            return KNIGHT_PST[idx] ?? 0;
        case "b":
            return BISHOP_PST[idx] ?? 0;
        case "r":
            return ROOK_PST[idx] ?? 0;
        case "q":
            return QUEEN_PST[idx] ?? 0;
        case "k":
            return KING_MID_PST[idx] ?? 0;
    }
}

function evaluateBoard(engine: ChessEngine, perspective: PieceColor): number {
    let scoreWhite = 0;
    let whiteBishops = 0;
    let blackBishops = 0;

    for (let sq = 0; sq < 64; sq++) {
        const p = engine.board[sq] ?? null;
        if (p === null) continue;
        const val = kindValue(p.kind) + pstBonus(p.kind, sq, p.color);
        if (p.color === "w") {
            scoreWhite += val;
            if (p.kind === "b") whiteBishops += 1;
        } else {
            scoreWhite -= val;
            if (p.kind === "b") blackBishops += 1;
        }
    }

    if (whiteBishops >= 2) scoreWhite += 30;
    if (blackBishops >= 2) scoreWhite -= 30;

    return perspective === "w" ? scoreWhite : -scoreWhite;
}

function scoreMoveForOrdering(move: ChessMove): number {
    let score = 0;
    if (move.capturedKind !== null) {
        score += 10 * kindValue(move.capturedKind) - kindValue(move.pieceKind) + 1000;
    }
    if (move.promotion !== null) {
        score += kindValue(move.promotion) + 800;
    }
    if (move.isCastleKing || move.isCastleQueen) {
        score += 120;
    }
    return score;
}

function orderMoves(moves: ChessMove[]): ChessMove[] {
    const tagged = moves.map((m) => ({ move: m, order: scoreMoveForOrdering(m) }));
    tagged.sort((a, b) => b.order - a.order);
    return tagged.map((t) => t.move);
}

type SearchState = {
    nodes: number;
    readonly maxNodes: number;
};

function quiescence(
    engine: ChessEngine,
    alphaInit: number,
    beta: number,
    qDepth: number,
    state: SearchState,
): number {
    state.nodes += 1;
    const standPat = evaluateBoard(engine, engine.turn);
    if (qDepth <= 0 || state.nodes >= state.maxNodes) {
        return standPat;
    }
    let alpha = alphaInit;
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;

    const moves = engine.generateLegalMoves(engine.turn);
    const tactical = orderMoves(moves.filter((m) => m.capturedKind !== null || m.promotion !== null));

    for (let i = 0; i < tactical.length; i++) {
        if (state.nodes >= state.maxNodes) break;
        const move = tactical[i];
        if (move === undefined) continue;
        const child = engine.cloneForSearch();
        child.makeMove(move, false);
        const score = -quiescence(child, -beta, -alpha, qDepth - 1, state);
        if (score >= beta) return beta;
        if (score > alpha) alpha = score;
    }

    return alpha;
}

function negamax(
    engine: ChessEngine,
    depth: number,
    alphaInit: number,
    beta: number,
    ply: number,
    useQuiescence: boolean,
    state: SearchState,
): number {
    state.nodes += 1;
    const outcome = engine.getOutcome();
    if (outcome.kind === "checkmate") {
        return -19000 + ply * 10;
    }
    if (outcome.kind === "stalemate" || outcome.kind === "draw") {
        return 0;
    }
    if (depth <= 0 || state.nodes >= state.maxNodes) {
        if (useQuiescence && state.nodes < state.maxNodes) {
            return quiescence(engine, alphaInit, beta, 2, state);
        }
        return evaluateBoard(engine, engine.turn);
    }

    const legal = orderMoves(engine.generateLegalMoves(engine.turn));
    let alpha = alphaInit;
    for (let i = 0; i < legal.length; i++) {
        const move = legal[i];
        if (move === undefined) continue;
        const child = engine.cloneForSearch();
        child.makeMove(move, false);
        const score = -negamax(child, depth - 1, -beta, -alpha, ply + 1, useQuiescence, state);
        if (score >= beta) return beta;
        if (score > alpha) alpha = score;
    }
    return alpha;
}

export function chooseAIMove(sourceEngine: ChessEngine, difficulty: Difficulty): ChessMove | null {
    const legal = orderMoves(sourceEngine.generateLegalMoves(sourceEngine.turn));
    if (legal.length === 0) return null;
    if (legal.length === 1) return legal[0] ?? null;

    const depth = difficulty === "casual" ? 1 : difficulty === "club" ? 2 : 3;
    const maxNodes = difficulty === "casual" ? 400 : difficulty === "club" ? 2500 : 8500;
    const jitter = difficulty === "casual" ? 115 : difficulty === "club" ? 22 : 4;
    const useQ = difficulty !== "casual";

    const state: SearchState = { nodes: 0, maxNodes };
    let bestMove: ChessMove | null = legal[0] ?? null;
    let bestScore = -999999;

    for (let i = 0; i < legal.length; i++) {
        const move = legal[i];
        if (move === undefined) continue;
        const child = sourceEngine.cloneForSearch();
        child.makeMove(move, false);

        // Immediate checkmate wins right away
        const nextSide = oppositeColor(sourceEngine.turn);
        if (child.isInCheck(nextSide) && child.generateLegalMoves(nextSide).length === 0) {
            return move;
        }

        const rawScore = -negamax(child, depth - 1, -100000, 100000, 1, useQ, state);
        const noisyScore = rawScore + (Math.random() - 0.5) * jitter;
        if (noisyScore > bestScore) {
            bestScore = noisyScore;
            bestMove = move;
        }
    }

    return bestMove;
}
