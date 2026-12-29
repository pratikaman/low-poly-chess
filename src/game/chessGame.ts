import { MOUSE, Object3D, PerspectiveCamera, Raycaster, Vector2 } from "three";
import { input, OrbitControls, renderer, scene } from "clay";
import { chooseAIMove } from "../chess/ai";
import { ChessEngine } from "../chess/engine";
import type { ChessMove, Difficulty, Piece, PieceColor, PieceKind } from "../chess/types";
import {
    BOARD_SURFACE_Y,
    buildBoardAndDiorama,
    buildMarkerTemplates,
    buildPieceTemplates,
    PieceTemplates,
    squareToWorldXZ,
    TRAY_SURFACE_Y,
} from "../models/chessModels";
import {
    initChessAudio,
    playCaptureSound,
    playCheckSound,
    playMoveSound,
    playSelectSound,
    playVictorySound,
} from "./sound";
import { gameActions, useHudStore } from "./store";

type PieceVisual = {
    readonly id: number;
    readonly color: PieceColor;
    kind: PieceKind;
    mesh: Object3D;
    curX: number;
    curY: number;
    curZ: number;
    fromX: number;
    fromY: number;
    fromZ: number;
    toX: number;
    toY: number;
    toZ: number;
    hopHeight: number;
    animElapsed: number;
    animDuration: number;
    animating: boolean;
    inTray: boolean;
};

export const camera = new PerspectiveCamera(38);
camera.position.set(0, 2.78, 2.28);
camera.lookAt(0, 0.06, 0);
scene.add(camera);
renderer.camera = camera;

initChessAudio(camera);

const orbit = new OrbitControls(camera);
orbit.target.set(0, 0.06, 0);
orbit.enableDamping = true;
orbit.dampingFactor = 0.08;
orbit.enablePan = false;
orbit.minDistance = 1.65;
orbit.maxDistance = 5.0;
orbit.minPolarAngle = 0.22;
orbit.maxPolarAngle = 1.26;
orbit.mouseButtons = {
    LEFT: null,
    MIDDLE: MOUSE.DOLLY,
    RIGHT: MOUSE.ROTATE,
};

const boardModels = buildBoardAndDiorama();
scene.add(boardModels.root);

const pieceTemplates: PieceTemplates = buildPieceTemplates();
const markerTemplates = buildMarkerTemplates();

const piecesGroup = new Object3D();
piecesGroup.name = "chessPieces";
scene.add(piecesGroup);

const markersGroup = new Object3D();
markersGroup.name = "chessMarkers";
scene.add(markersGroup);

export const engine = new ChessEngine();

const tileObjectToSquare = new Map<Object3D, number>();
for (let sq = 0; sq < boardModels.tiles.length; sq++) {
    const tileRoot = boardModels.tiles[sq];
    if (tileRoot !== undefined) {
        tileRoot.traverse((child) => {
            tileObjectToSquare.set(child, sq);
        });
    }
}

const visualsById = new Map<number, PieceVisual>();
const meshObjectToPieceId = new Map<Object3D, number>();

// Reusable 3D highlight pools
const selectedRing = markerTemplates.selectedRing.clone();
selectedRing.visible = false;
markersGroup.add(selectedRing);

const lastFromRing = markerTemplates.lastMoveRing.clone();
lastFromRing.visible = false;
markersGroup.add(lastFromRing);

const lastToRing = markerTemplates.lastMoveRing.clone();
lastToRing.visible = false;
markersGroup.add(lastToRing);

const checkRing = markerTemplates.checkRing.clone();
checkRing.visible = false;
markersGroup.add(checkRing);

const hoverRing = markerTemplates.hoverRing.clone();
hoverRing.visible = false;
markersGroup.add(hoverRing);

const moveDotPool: Object3D[] = [];
const captureRingPool: Object3D[] = [];
for (let i = 0; i < 28; i++) {
    const dot = markerTemplates.moveDot.clone();
    dot.visible = false;
    markersGroup.add(dot);
    moveDotPool.push(dot);
}
for (let i = 0; i < 12; i++) {
    const ring = markerTemplates.captureRing.clone();
    ring.visible = false;
    markersGroup.add(ring);
    captureRingPool.push(ring);
}

let playerColor: PieceColor = "w";
let difficulty: Difficulty = "club";
let selectedSquare = -1;
let dragOriginSquare = -1;
let legalMovesForSelection: ChessMove[] = [];
let pendingPromotionMoves: ChessMove[] = [];

let aiDelayRemaining = -1;
let visualClock = 0;

// Smooth camera swing when toggling side
let camSwingActive = false;
let camSwingElapsed = 0;
const CAM_SWING_DURATION = 0.55;
let camStartX = 0;
let camStartY = 2.78;
let camStartZ = 2.28;
let camEndX = 0;
let camEndY = 2.78;
let camEndZ = 2.28;

const raycaster = new Raycaster();
const pointerNDC = new Vector2();

function clonePieceMesh(color: PieceColor, kind: PieceKind): Object3D {
    const map = color === "w" ? pieceTemplates.white : pieceTemplates.black;
    const template = map.get(kind);
    if (template === undefined) {
        return new Object3D();
    }
    return template.clone();
}

function registerPieceMesh(mesh: Object3D, pieceId: number): void {
    mesh.traverse((obj) => {
        meshObjectToPieceId.set(obj, pieceId);
    });
}

function unregisterPieceMesh(mesh: Object3D): void {
    mesh.traverse((obj) => {
        meshObjectToPieceId.delete(obj);
    });
}

function traySlotWorldPos(capturedPieceColor: PieceColor, indexInTray: number): { x: number; y: number; z: number } {
    // White pieces captured by Black sit on right tray (+X); Black pieces captured by White sit on left tray (-X)
    const baseSide = capturedPieceColor === "b" ? -1 : 1;
    const col = indexInTray % 2;
    const row = Math.floor(indexInTray / 2);
    const x = baseSide * (1.35 + col * 0.18);
    const z = (row - 3.5) * 0.21;
    return { x, y: TRAY_SURFACE_Y, z };
}

function ensureVisualForPiece(piece: Piece, x: number, y: number, z: number, inTray: boolean): PieceVisual {
    const existing = visualsById.get(piece.id);
    if (existing !== undefined) {
        if (existing.kind !== piece.kind) {
            unregisterPieceMesh(existing.mesh);
            piecesGroup.remove(existing.mesh);
            const upgraded = clonePieceMesh(piece.color, piece.kind);
            upgraded.name = `piece_${piece.color}_${piece.kind}_${piece.id}`;
            piecesGroup.add(upgraded);
            registerPieceMesh(upgraded, piece.id);
            existing.mesh = upgraded;
            existing.kind = piece.kind;
        }
        existing.inTray = inTray;
        return existing;
    }

    const mesh = clonePieceMesh(piece.color, piece.kind);
    mesh.name = `piece_${piece.color}_${piece.kind}_${piece.id}`;
    mesh.position.set(x, y, z);
    piecesGroup.add(mesh);
    registerPieceMesh(mesh, piece.id);

    const visual: PieceVisual = {
        id: piece.id,
        color: piece.color,
        kind: piece.kind,
        mesh,
        curX: x,
        curY: y,
        curZ: z,
        fromX: x,
        fromY: y,
        fromZ: z,
        toX: x,
        toY: y,
        toZ: z,
        hopHeight: 0,
        animElapsed: 0,
        animDuration: 0.28,
        animating: false,
        inTray,
    };
    visualsById.set(piece.id, visual);
    return visual;
}

function snapVisual(visual: PieceVisual, x: number, y: number, z: number, scaleScalar: number): void {
    visual.curX = x;
    visual.curY = y;
    visual.curZ = z;
    visual.fromX = x;
    visual.fromY = y;
    visual.fromZ = z;
    visual.toX = x;
    visual.toY = y;
    visual.toZ = z;
    visual.animating = false;
    visual.mesh.position.set(x, y, z);
    visual.mesh.scale.setScalar(scaleScalar);
}

function animateVisualTo(
    visual: PieceVisual,
    tx: number,
    ty: number,
    tz: number,
    hopHeight: number,
    duration: number,
    scaleScalar: number,
): void {
    visual.fromX = visual.curX;
    visual.fromY = visual.curY;
    visual.fromZ = visual.curZ;
    visual.toX = tx;
    visual.toY = ty;
    visual.toZ = tz;
    visual.hopHeight = hopHeight;
    visual.animElapsed = 0;
    visual.animDuration = duration;
    visual.animating = true;
    visual.mesh.scale.setScalar(scaleScalar);
}

function rebuildAllVisualsImmediate(): void {
    const seenIds = new Set<number>();

    for (let sq = 0; sq < 64; sq++) {
        const piece = engine.board[sq] ?? null;
        if (piece === null) continue;
        seenIds.add(piece.id);
        const pos = squareToWorldXZ(sq);
        const vis = ensureVisualForPiece(piece, pos.x, BOARD_SURFACE_Y, pos.z, false);
        snapVisual(vis, pos.x, BOARD_SURFACE_Y, pos.z, 1.0);
    }

    for (let i = 0; i < engine.capturedByWhite.length; i++) {
        const piece = engine.capturedByWhite[i];
        if (piece === undefined) continue;
        seenIds.add(piece.id);
        const slot = traySlotWorldPos(piece.color, i);
        const vis = ensureVisualForPiece(piece, slot.x, slot.y, slot.z, true);
        snapVisual(vis, slot.x, slot.y, slot.z, 0.82);
    }

    for (let i = 0; i < engine.capturedByBlack.length; i++) {
        const piece = engine.capturedByBlack[i];
        if (piece === undefined) continue;
        seenIds.add(piece.id);
        const slot = traySlotWorldPos(piece.color, i);
        const vis = ensureVisualForPiece(piece, slot.x, slot.y, slot.z, true);
        snapVisual(vis, slot.x, slot.y, slot.z, 0.82);
    }

    const staleIds: number[] = [];
    visualsById.forEach((vis, id) => {
        if (!seenIds.has(id)) {
            staleIds.push(id);
            unregisterPieceMesh(vis.mesh);
            piecesGroup.remove(vis.mesh);
        }
    });
    for (let i = 0; i < staleIds.length; i++) {
        const id = staleIds[i];
        if (id !== undefined) visualsById.delete(id);
    }
}

function syncMarkers(): void {
    for (let i = 0; i < moveDotPool.length; i++) {
        const d = moveDotPool[i];
        if (d !== undefined) d.visible = false;
    }
    for (let i = 0; i < captureRingPool.length; i++) {
        const r = captureRingPool[i];
        if (r !== undefined) r.visible = false;
    }

    if (selectedSquare >= 0) {
        const pos = squareToWorldXZ(selectedSquare);
        selectedRing.position.set(pos.x, BOARD_SURFACE_Y + 0.002, pos.z);
        selectedRing.visible = true;
    } else {
        selectedRing.visible = false;
    }

    // Deduplicate destination squares (e.g. 4 promotion options to the same target square)
    const seenTargets = new Set<number>();
    let dotIdx = 0;
    let capIdx = 0;
    for (let i = 0; i < legalMovesForSelection.length; i++) {
        const move = legalMovesForSelection[i];
        if (move === undefined || seenTargets.has(move.to)) continue;
        seenTargets.add(move.to);
        const pos = squareToWorldXZ(move.to);
        if (move.capturedKind !== null) {
            const ring = captureRingPool[capIdx];
            if (ring !== undefined) {
                ring.position.set(pos.x, BOARD_SURFACE_Y + 0.004, pos.z);
                ring.visible = true;
                capIdx += 1;
            }
        } else {
            const dot = moveDotPool[dotIdx];
            if (dot !== undefined) {
                dot.position.set(pos.x, BOARD_SURFACE_Y + 0.02, pos.z);
                dot.visible = true;
                dotIdx += 1;
            }
        }
    }

    const last = engine.lastMove;
    if (last !== null) {
        const fromPos = squareToWorldXZ(last.from);
        const toPos = squareToWorldXZ(last.to);
        lastFromRing.position.set(fromPos.x, BOARD_SURFACE_Y + 0.001, fromPos.z);
        lastToRing.position.set(toPos.x, BOARD_SURFACE_Y + 0.001, toPos.z);
        lastFromRing.visible = true;
        lastToRing.visible = true;
    } else {
        lastFromRing.visible = false;
        lastToRing.visible = false;
    }

    if (engine.isInCheck(engine.turn)) {
        const kingSq = engine.findKingSquare(engine.turn);
        if (kingSq >= 0) {
            const kPos = squareToWorldXZ(kingSq);
            checkRing.position.set(kPos.x, BOARD_SURFACE_Y + 0.003, kPos.z);
            checkRing.visible = true;
        } else {
            checkRing.visible = false;
        }
    } else {
        checkRing.visible = false;
    }
}

function syncHudStore(): void {
    const outcome = engine.getOutcome();
    const aiTurn = outcome.kind === "ongoing" && engine.turn !== playerColor;
    let statusText = engine.turn === playerColor ? "Your Turn" : "Thinking…";
    let isGameOver = false;
    let inCheck = false;

    if (outcome.kind === "ongoing") {
        inCheck = outcome.inCheck;
        if (outcome.inCheck) {
            statusText = engine.turn === playerColor ? "Check · Your Turn" : "Check";
        }
    } else if (outcome.kind === "checkmate") {
        isGameOver = true;
        const winnerName = outcome.winner === "w" ? "White" : "Black";
        statusText = `Checkmate · ${winnerName} Wins`;
    } else if (outcome.kind === "stalemate") {
        isGameOver = true;
        statusText = "Stalemate · Draw";
    } else if (outcome.kind === "draw") {
        isGameOver = true;
        statusText = `Draw · ${outcome.reason}`;
    }

    const lastIdx = engine.moveSANHistory.length - 1;
    const lastMoveSAN = lastIdx >= 0 ? (engine.moveSANHistory[lastIdx] ?? "") : "";

    useHudStore.setState({
        turn: engine.turn,
        playerColor,
        difficulty,
        aiThinking: aiTurn,
        inCheck,
        isGameOver,
        statusText,
        lastMoveSAN,
        materialAdvantage: engine.materialBalanceWhiteMinusBlack(),
        canUndo: engine.canUndo() && pendingPromotionMoves.length === 0,
        pendingPromotion: pendingPromotionMoves.length > 0,
    });
}

function scheduleAIIfNeeded(): void {
    const outcome = engine.getOutcome();
    if (outcome.kind === "ongoing" && engine.turn !== playerColor) {
        aiDelayRemaining = 0.42;
    } else {
        aiDelayRemaining = -1;
    }
}

function applyMoveWithVisuals(move: ChessMove): void {
    const movingPiece = engine.board[move.from] ?? null;
    const capturedPiece = engine.makeMove(move, true);

    selectedSquare = -1;
    dragOriginSquare = -1;
    legalMovesForSelection = [];
    pendingPromotionMoves = [];

    if (movingPiece !== null) {
        const dest = squareToWorldXZ(move.to);
        const vis = ensureVisualForPiece(movingPiece, dest.x, BOARD_SURFACE_Y, dest.z, false);
        const dist = Math.hypot(dest.x - vis.curX, dest.z - vis.curZ);
        const hop = Math.min(0.22, 0.09 + dist * 0.11);
        animateVisualTo(vis, dest.x, BOARD_SURFACE_Y, dest.z, hop, 0.28, 1.0);
    }

    if (move.isCastleKing || move.isCastleQueen) {
        const rankBase = move.pieceColor === "w" ? 0 : 56;
        const rookTo = move.isCastleKing ? rankBase + 5 : rankBase + 3;
        const rookPiece = engine.board[rookTo] ?? null;
        if (rookPiece !== null) {
            const rDest = squareToWorldXZ(rookTo);
            const rVis = ensureVisualForPiece(rookPiece, rDest.x, BOARD_SURFACE_Y, rDest.z, false);
            animateVisualTo(rVis, rDest.x, BOARD_SURFACE_Y, rDest.z, 0.19, 0.31, 1.0);
        }
    }

    if (capturedPiece !== null) {
        const trayList = move.pieceColor === "w" ? engine.capturedByWhite : engine.capturedByBlack;
        const trayIdx = Math.max(0, trayList.length - 1);
        const slot = traySlotWorldPos(capturedPiece.color, trayIdx);
        const cVis = ensureVisualForPiece(capturedPiece, slot.x, slot.y, slot.z, true);
        animateVisualTo(cVis, slot.x, slot.y, slot.z, 0.24, 0.36, 0.82);
    }

    const outcome = engine.getOutcome();
    if (outcome.kind === "checkmate" || outcome.kind === "stalemate" || outcome.kind === "draw") {
        playVictorySound();
    } else if (outcome.kind === "ongoing" && outcome.inCheck) {
        playCheckSound();
    } else if (capturedPiece !== null) {
        playCaptureSound();
    } else {
        playMoveSound();
    }

    syncMarkers();
    syncHudStore();
    scheduleAIIfNeeded();
}

function selectPlayerSquare(sq: number): void {
    const piece = engine.board[sq] ?? null;
    if (piece === null || piece.color !== playerColor || engine.turn !== playerColor) {
        selectedSquare = -1;
        legalMovesForSelection = [];
        syncMarkers();
        return;
    }
    selectedSquare = sq;
    legalMovesForSelection = engine.getLegalMovesFrom(sq);
    playSelectSound();
    syncMarkers();
}

function tryAttemptMoveTo(targetSquare: number): boolean {
    if (selectedSquare < 0) return false;
    const matches = legalMovesForSelection.filter((m) => m.to === targetSquare);
    if (matches.length === 0) return false;

    if (matches.length > 1) {
        // Pawn promotion choice!
        pendingPromotionMoves = matches;
        syncHudStore();
        return true;
    }

    const singleMove = matches[0];
    if (singleMove !== undefined) {
        applyMoveWithVisuals(singleMove);
        return true;
    }
    return false;
}

function findSquareForPieceId(pieceId: number): number {
    for (let sq = 0; sq < 64; sq++) {
        const p = engine.board[sq] ?? null;
        if (p !== null && p.id === pieceId) {
            return sq;
        }
    }
    return -1;
}

function pickBoardSquareUnderPointer(): number {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w <= 0 || h <= 0) return -1;

    pointerNDC.set((input.pointer.x / w) * 2 - 1, 1 - (input.pointer.y / h) * 2);
    raycaster.setFromCamera(pointerNDC, camera);

    // Check active board pieces and tiles together, preferring the closest non-tray hit
    const hits = raycaster.intersectObjects([piecesGroup, ...boardModels.tiles], true);
    for (let i = 0; i < hits.length; i++) {
        const hit = hits[i];
        if (hit === undefined) continue;
        const pieceId = meshObjectToPieceId.get(hit.object);
        if (pieceId !== undefined) {
            const sq = findSquareForPieceId(pieceId);
            if (sq >= 0) return sq;
            continue;
        }
        const tileSq = tileObjectToSquare.get(hit.object);
        if (tileSq !== undefined) {
            return tileSq;
        }
    }
    return -1;
}

function swingCameraToSide(side: PieceColor): void {
    camStartX = camera.position.x;
    camStartY = camera.position.y;
    camStartZ = camera.position.z;
    camEndX = 0;
    camEndY = 2.78;
    camEndZ = side === "w" ? 2.28 : -2.28;
    camSwingElapsed = 0;
    camSwingActive = true;
}

// Wire HUD action callbacks
gameActions.onNewGame = (): void => {
    engine.reset();
    selectedSquare = -1;
    dragOriginSquare = -1;
    legalMovesForSelection = [];
    pendingPromotionMoves = [];
    rebuildAllVisualsImmediate();
    syncMarkers();
    syncHudStore();
    scheduleAIIfNeeded();
};

gameActions.onUndo = (): void => {
    if (!engine.canUndo() || pendingPromotionMoves.length > 0) return;
    aiDelayRemaining = -1;
    selectedSquare = -1;
    dragOriginSquare = -1;
    legalMovesForSelection = [];

    // Undo back to the player's turn (2 plies if AI already replied, 1 ply if AI was still thinking)
    engine.undo();
    if (engine.turn !== playerColor && engine.canUndo()) {
        engine.undo();
    }

    rebuildAllVisualsImmediate();
    syncMarkers();
    syncHudStore();
    scheduleAIIfNeeded();
};

gameActions.onCycleDifficulty = (): void => {
    difficulty = difficulty === "casual" ? "club" : difficulty === "club" ? "master" : "casual";
    syncHudStore();
};

gameActions.onToggleSide = (): void => {
    if (pendingPromotionMoves.length > 0) return;
    playerColor = playerColor === "w" ? "b" : "w";
    selectedSquare = -1;
    dragOriginSquare = -1;
    legalMovesForSelection = [];
    swingCameraToSide(playerColor);
    syncMarkers();
    syncHudStore();
    scheduleAIIfNeeded();
};

gameActions.onChoosePromotion = (kind: PieceKind): void => {
    const chosen = pendingPromotionMoves.find((m) => m.promotion === kind) ?? pendingPromotionMoves[0];
    if (chosen !== undefined) {
        applyMoveWithVisuals(chosen);
    }
};

gameActions.onCancelPromotion = (): void => {
    pendingPromotionMoves = [];
    syncHudStore();
};

// Initial board setup
rebuildAllVisualsImmediate();
syncMarkers();
syncHudStore();

export function updateChessGame(dt: number): void {
    visualClock += dt;

    // Camera side-flip glide
    if (camSwingActive) {
        camSwingElapsed += dt;
        const raw = Math.min(1, camSwingElapsed / CAM_SWING_DURATION);
        const eased = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
        // Swing smoothly around an arc so camera doesn't pass directly overhead at singular pole
        const arcOffset = Math.sin(eased * Math.PI) * 1.65 * (camEndZ < camStartZ ? 1 : -1);
        camera.position.set(
            camStartX + (camEndX - camStartX) * eased + arcOffset,
            camStartY + (camEndY - camStartY) * eased,
            camStartZ + (camEndZ - camStartZ) * eased,
        );
        camera.lookAt(orbit.target);
        if (raw >= 1) {
            camSwingActive = false;
        }
    }

    // Hover & click/drag picking when it's the player's turn
    const canPlayerInteract =
        pendingPromotionMoves.length === 0 &&
        engine.turn === playerColor &&
        engine.getOutcome().kind === "ongoing";

    const hoveredSq = canPlayerInteract ? pickBoardSquareUnderPointer() : -1;

    if (canPlayerInteract && hoveredSq >= 0) {
        const hovPiece = engine.board[hoveredSq] ?? null;
        const isOwnPiece = hovPiece !== null && hovPiece.color === playerColor;
        const isLegalTarget = legalMovesForSelection.some((m) => m.to === hoveredSq);
        if ((isOwnPiece || isLegalTarget) && hoveredSq !== selectedSquare) {
            const hPos = squareToWorldXZ(hoveredSq);
            hoverRing.position.set(hPos.x, BOARD_SURFACE_Y + 0.002, hPos.z);
            hoverRing.visible = true;
        } else {
            hoverRing.visible = false;
        }
    } else {
        hoverRing.visible = false;
    }

    if (canPlayerInteract && input.pointer.justPressed(0)) {
        if (hoveredSq >= 0) {
            if (selectedSquare >= 0 && hoveredSq !== selectedSquare && tryAttemptMoveTo(hoveredSq)) {
                // Move executed or promotion opened
            } else {
                const clickedPiece = engine.board[hoveredSq] ?? null;
                if (clickedPiece !== null && clickedPiece.color === playerColor) {
                    if (hoveredSq === selectedSquare) {
                        dragOriginSquare = hoveredSq;
                    } else {
                        selectPlayerSquare(hoveredSq);
                        dragOriginSquare = hoveredSq;
                    }
                } else {
                    selectedSquare = -1;
                    dragOriginSquare = -1;
                    legalMovesForSelection = [];
                    syncMarkers();
                }
            }
        } else {
            selectedSquare = -1;
            dragOriginSquare = -1;
            legalMovesForSelection = [];
            syncMarkers();
        }
    }

    if (canPlayerInteract && input.pointer.justReleased(0)) {
        if (dragOriginSquare >= 0 && hoveredSq >= 0 && hoveredSq !== dragOriginSquare) {
            selectedSquare = dragOriginSquare;
            legalMovesForSelection = engine.getLegalMovesFrom(dragOriginSquare);
            tryAttemptMoveTo(hoveredSq);
        }
        dragOriginSquare = -1;
    }

    // AI response timer
    if (aiDelayRemaining >= 0) {
        aiDelayRemaining -= dt;
        if (aiDelayRemaining < 0) {
            const outcome = engine.getOutcome();
            if (outcome.kind === "ongoing" && engine.turn !== playerColor) {
                const aiMove = chooseAIMove(engine, difficulty);
                if (aiMove !== null) {
                    applyMoveWithVisuals(aiMove);
                }
            }
        }
    }

    // Animate piece hops & gentle lift on selected piece
    const selectedPieceId = selectedSquare >= 0 ? (engine.board[selectedSquare]?.id ?? -1) : -1;

    visualsById.forEach((vis) => {
        if (vis.animating) {
            vis.animElapsed += dt;
            const t = Math.min(1, vis.animElapsed / vis.animDuration);
            const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
            vis.curX = vis.fromX + (vis.toX - vis.fromX) * eased;
            vis.curZ = vis.fromZ + (vis.toZ - vis.fromZ) * eased;
            const baseLinearY = vis.fromY + (vis.toY - vis.fromY) * eased;
            vis.curY = baseLinearY + Math.sin(eased * Math.PI) * vis.hopHeight;
            vis.mesh.position.set(vis.curX, vis.curY, vis.curZ);
            if (t >= 1) {
                vis.animating = false;
                vis.curX = vis.toX;
                vis.curY = vis.toY;
                vis.curZ = vis.toZ;
                vis.mesh.position.set(vis.toX, vis.toY, vis.toZ);
            }
        } else if (!vis.inTray) {
            const targetLift = vis.id === selectedPieceId ? 0.04 + Math.sin(visualClock * 4.2) * 0.006 : 0;
            const desiredY = BOARD_SURFACE_Y + targetLift;
            vis.curY += (desiredY - vis.curY) * Math.min(1, dt * 16);
            vis.mesh.position.set(vis.curX, vis.curY, vis.curZ);
        }
    });

    // Subtle idle float on legal move gems & pulse on check ring
    for (let i = 0; i < moveDotPool.length; i++) {
        const dot = moveDotPool[i];
        if (dot !== undefined && dot.visible) {
            dot.position.y = BOARD_SURFACE_Y + 0.022 + Math.sin(visualClock * 3.8 + i * 0.5) * 0.005;
            dot.rotation.y = visualClock * 1.1;
        }
    }
    if (checkRing.visible) {
        const pulse = 1 + Math.sin(visualClock * 6.0) * 0.05;
        checkRing.scale.set(pulse, 1, pulse);
    }
}
