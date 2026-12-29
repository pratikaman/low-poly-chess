import { Mesh, Object3D, Vector2, Vector3 } from "three";
import * as s from "clay/modeling";
import type { PieceColor, PieceKind } from "../chess/types";

export const TILE_MM = 240;
export const TILE_M = TILE_MM / 1000;
export const BOARD_SURFACE_Y = 0.072;
export const TRAY_SURFACE_Y = 0.038;

const WHITE_PIECE_COLOR = 0xf5efe4;
const BLACK_PIECE_COLOR = 0x262d3a;
const WHITE_TRIM_COLOR = 0xd8cbb6;
const BLACK_TRIM_COLOR = 0x3b4559;

const LIGHT_TILE_COLOR = 0xdfc6a2;
const DARK_TILE_COLOR = 0x6f4b33;
const FRAME_WOOD_COLOR = 0x462d1e;
const TRAY_WOOD_COLOR = 0x3b2518;
const BRASS_COLOR = 0xd4a84f;

export type BoardModels = {
    readonly root: Object3D;
    readonly tiles: Object3D[];
};

export type PieceTemplates = {
    readonly white: Map<PieceKind, Object3D>;
    readonly black: Map<PieceKind, Object3D>;
};

export type MarkerTemplates = {
    readonly moveDot: Object3D;
    readonly captureRing: Object3D;
    readonly selectedRing: Object3D;
    readonly lastMoveRing: Object3D;
    readonly checkRing: Object3D;
    readonly hoverRing: Object3D;
};

export function setShadows(root: Object3D, cast: boolean, receive: boolean): void {
    root.traverse((obj) => {
        if (obj instanceof Mesh) {
            obj.castShadow = cast;
            obj.receiveShadow = receive;
        }
    });
}

export function squareToWorldXZ(square: number): { x: number; z: number } {
    const file = square % 8;
    const rank = Math.floor(square / 8);
    const x = (file - 3.5) * TILE_M;
    const z = (3.5 - rank) * TILE_M;
    return { x, z };
}

function applyPieceLook(part: s.Part, color: PieceColor): void {
    s.shade(part, 0);
    if (color === "w") {
        s.material(part, "plastic", {
            color: WHITE_PIECE_COLOR,
            roughness: 0.34,
            metallic: 0.04,
        });
    } else {
        s.material(part, "plastic", {
            color: BLACK_PIECE_COLOR,
            roughness: 0.36,
            metallic: 0.14,
        });
    }
}

function makeBaseCollar(name: string, radiusMm: number, color: PieceColor): s.Part {
    const trim = s.cylinder(name, radiusMm * 2 + 4, 8);
    s.shade(trim, 0);
    s.material(trim, "plastic", {
        color: color === "w" ? WHITE_TRIM_COLOR : BLACK_TRIM_COLOR,
        roughness: 0.45,
        metallic: 0.08,
    });
    return trim;
}

function buildPawn(color: PieceColor): Object3D {
    let mesh: Object3D = new Object3D();
    s.detail(8, () => {
        const profile = [
            new Vector2(0, 8),
            new Vector2(70, 8),
            new Vector2(70, 18),
            new Vector2(58, 30),
            new Vector2(60, 40),
            new Vector2(44, 54),
            new Vector2(27, 130),
            new Vector2(44, 140),
            new Vector2(44, 150),
            new Vector2(24, 158),
            new Vector2(0, 158),
        ];
        const body = s.revolve(`pawn_${color}`, profile);
        const head = s.at(s.sphere(`pawnHead_${color}`, 78), { z: 148 });
        s.join(body, head);
        applyPieceLook(body, color);

        const trim = makeBaseCollar(`pawnTrim_${color}`, 70, color);
        const root = s.group(`pawnGroup_${color}`, trim, body);
        mesh = root.mesh.clone();
        s.remove(root);
    });
    setShadows(mesh, true, true);
    return mesh;
}

function buildRook(color: PieceColor): Object3D {
    let mesh: Object3D = new Object3D();
    s.detail(8, () => {
        const profile = [
            new Vector2(0, 8),
            new Vector2(76, 8),
            new Vector2(76, 20),
            new Vector2(64, 32),
            new Vector2(66, 42),
            new Vector2(52, 58),
            new Vector2(43, 180),
            new Vector2(58, 198),
            new Vector2(58, 272),
            new Vector2(0, 272),
        ];
        const body = s.revolve(`rook_${color}`, profile);
        const well = s.at(s.cylinder(`rookWell_${color}`, 74, 38), { z: 244 });
        const notchX = s.at(s.box(`rookNotchX_${color}`, 144, 26, 34), { z: 246 });
        const notchY = s.at(s.box(`rookNotchY_${color}`, 26, 144, 34), { z: 246 });
        s.cut(body, well, notchX, notchY);
        applyPieceLook(body, color);

        const trim = makeBaseCollar(`rookTrim_${color}`, 76, color);
        const root = s.group(`rookGroup_${color}`, trim, body);
        mesh = root.mesh.clone();
        s.remove(root);
    });
    setShadows(mesh, true, true);
    return mesh;
}

function buildKnight(color: PieceColor): Object3D {
    let mesh: Object3D = new Object3D();
    s.detail(8, () => {
        const baseProfile = [
            new Vector2(0, 8),
            new Vector2(78, 8),
            new Vector2(78, 20),
            new Vector2(66, 32),
            new Vector2(68, 42),
            new Vector2(52, 58),
            new Vector2(46, 72),
            new Vector2(0, 72),
        ];
        const pedestal = s.revolve(`knightBase_${color}`, baseProfile);

        const silhouette = s.poly([
            new Vector2(-46, 62),
            new Vector2(40, 62),
            new Vector2(52, 118),
            new Vector2(34, 174),
            new Vector2(70, 188),
            new Vector2(82, 212),
            new Vector2(42, 254),
            new Vector2(16, 280),
            new Vector2(-24, 274),
            new Vector2(-56, 226),
            new Vector2(-62, 150),
        ]);
        const bust = s.extrude(`knightBust_${color}`, silhouette, 58, { both: true });
        s.chamfer(bust, 10);
        // Rotate upright: profile +Y becomes +Z (up), profile +X points along +Y or -Y after rz
        // Model +Y points along scene -Z (towards Black), Model -Y points along scene +Z (towards White)
        const facingRz = color === "w" ? 90 : -90;
        s.at(bust, { rx: 90, rz: facingRz });

        const earOffsetY = color === "w" ? 1 : -1;
        const earL = s.at(s.cone(`earL_${color}`, 22, 44, 0), {
            x: -16,
            y: 12 * earOffsetY,
            z: 270,
            rx: -8 * earOffsetY,
            ry: -10,
        });
        const earR = s.at(s.cone(`earR_${color}`, 22, 44, 0), {
            x: 16,
            y: 12 * earOffsetY,
            z: 270,
            rx: -8 * earOffsetY,
            ry: 10,
        });

        s.join(pedestal, bust, earL, earR);
        applyPieceLook(pedestal, color);

        const trim = makeBaseCollar(`knightTrim_${color}`, 78, color);
        const root = s.group(`knightGroup_${color}`, trim, pedestal);
        mesh = root.mesh.clone();
        s.remove(root);
    });
    setShadows(mesh, true, true);
    return mesh;
}

function buildBishop(color: PieceColor): Object3D {
    let mesh: Object3D = new Object3D();
    s.detail(8, () => {
        const profile = [
            new Vector2(0, 8),
            new Vector2(76, 8),
            new Vector2(76, 20),
            new Vector2(64, 32),
            new Vector2(66, 42),
            new Vector2(50, 58),
            new Vector2(28, 162),
            new Vector2(48, 174),
            new Vector2(48, 186),
            new Vector2(32, 196),
            new Vector2(50, 232),
            new Vector2(42, 272),
            new Vector2(14, 306),
            new Vector2(18, 316),
            new Vector2(10, 328),
            new Vector2(0, 330),
        ];
        const body = s.revolve(`bishop_${color}`, profile);
        const mitreCut = s.at(s.box(`mitreSlot_${color}`, 90, 14, 62), {
            x: 28,
            z: 248,
            ry: -32,
        });
        s.cut(body, mitreCut);
        applyPieceLook(body, color);

        const trim = makeBaseCollar(`bishopTrim_${color}`, 76, color);
        const root = s.group(`bishopGroup_${color}`, trim, body);
        mesh = root.mesh.clone();
        s.remove(root);
    });
    setShadows(mesh, true, true);
    return mesh;
}

function buildQueen(color: PieceColor): Object3D {
    let mesh: Object3D = new Object3D();
    s.detail(8, () => {
        const profile = [
            new Vector2(0, 8),
            new Vector2(82, 8),
            new Vector2(82, 21),
            new Vector2(70, 34),
            new Vector2(72, 44),
            new Vector2(54, 62),
            new Vector2(30, 188),
            new Vector2(50, 202),
            new Vector2(50, 214),
            new Vector2(35, 226),
            new Vector2(64, 298),
            new Vector2(46, 306),
            new Vector2(38, 332),
            new Vector2(16, 344),
            new Vector2(0, 346),
        ];
        const body = s.revolve(`queen_${color}`, profile);
        const crownPlane = new s.Frame(new Vector3(0, 0, 292));
        const spikeFrames = s.ring(8, 52, 0, 360, crownPlane);
        const spikes = s.atEach(s.cone(`queenSpike_${color}`, 22, 44, 0), spikeFrames);
        const orb = s.at(s.sphere(`queenOrb_${color}`, 32), { z: 338 });
        s.join(body, orb, ...spikes);
        applyPieceLook(body, color);

        const trim = makeBaseCollar(`queenTrim_${color}`, 82, color);
        const root = s.group(`queenGroup_${color}`, trim, body);
        mesh = root.mesh.clone();
        s.remove(root);
    });
    setShadows(mesh, true, true);
    return mesh;
}

function buildKing(color: PieceColor): Object3D {
    let mesh: Object3D = new Object3D();
    s.detail(8, () => {
        const profile = [
            new Vector2(0, 8),
            new Vector2(86, 8),
            new Vector2(86, 22),
            new Vector2(74, 35),
            new Vector2(76, 45),
            new Vector2(58, 64),
            new Vector2(34, 198),
            new Vector2(56, 212),
            new Vector2(56, 226),
            new Vector2(40, 238),
            new Vector2(68, 308),
            new Vector2(54, 336),
            new Vector2(24, 348),
            new Vector2(0, 348),
        ];
        const body = s.revolve(`king_${color}`, profile);
        const crossV = s.at(s.chamfer(s.box(`kingCrossV_${color}`, 26, 26, 82), 4), { z: 338 });
        const crossH = s.at(s.chamfer(s.box(`kingCrossH_${color}`, 74, 26, 26), 4), { z: 370 });
        s.join(body, crossV, crossH);
        applyPieceLook(body, color);

        const trim = makeBaseCollar(`kingTrim_${color}`, 86, color);
        const root = s.group(`kingGroup_${color}`, trim, body);
        mesh = root.mesh.clone();
        s.remove(root);
    });
    setShadows(mesh, true, true);
    return mesh;
}

export function buildPieceTemplates(): PieceTemplates {
    const white = new Map<PieceKind, Object3D>();
    const black = new Map<PieceKind, Object3D>();

    white.set("p", buildPawn("w"));
    white.set("r", buildRook("w"));
    white.set("n", buildKnight("w"));
    white.set("b", buildBishop("w"));
    white.set("q", buildQueen("w"));
    white.set("k", buildKing("w"));

    black.set("p", buildPawn("b"));
    black.set("r", buildRook("b"));
    black.set("n", buildKnight("b"));
    black.set("b", buildBishop("b"));
    black.set("q", buildQueen("b"));
    black.set("k", buildKing("b"));

    return { white, black };
}

export function buildMarkerTemplates(): MarkerTemplates {
    let moveDot: Object3D = new Object3D();
    let captureRing: Object3D = new Object3D();
    let selectedRing: Object3D = new Object3D();
    let lastMoveRing: Object3D = new Object3D();
    let checkRing: Object3D = new Object3D();
    let hoverRing: Object3D = new Object3D();

    s.detail(8, () => {
        // Faceted gem lozenge for legal quiet moves
        const topGem = s.at(s.cone("dotTop", 68, 22, 16), { z: 12 });
        const botGem = s.at(s.cone("dotBot", 68, 12, 24), { z: 12, rx: 180 });
        s.join(topGem, botGem);
        s.shade(topGem, 0);
        s.material(topGem, "plastic", {
            color: 0x38d996,
            roughness: 0.25,
            emission: 0.22,
        });
        moveDot = topGem.mesh.clone();
        s.remove(topGem);

        // Faceted octagonal ring for legal captures
        const capTube = s.tube("capRing", 214, 174, 14);
        s.shade(capTube, 0);
        s.material(capTube, "plastic", {
            color: 0xf25c54,
            roughness: 0.3,
            emission: 0.28,
        });
        captureRing = capTube.mesh.clone();
        s.remove(capTube);

        // Square bevelled frame for selected piece
        const selOuter = s.box("selOuter", 224, 224, 10);
        const selInner = s.at(s.box("selInner", 188, 188, 24), { z: -6 });
        s.cut(selOuter, selInner);
        s.shade(selOuter, 0);
        s.material(selOuter, "plastic", {
            color: 0xf6c453,
            roughness: 0.28,
            emission: 0.3,
        });
        selectedRing = selOuter.mesh.clone();
        s.remove(selOuter);

        // Soft warm highlight frame for last move squares
        const lastOuter = s.box("lastOuter", 222, 222, 6);
        const lastInner = s.at(s.box("lastInner", 192, 192, 20), { z: -6 });
        s.cut(lastOuter, lastInner);
        s.shade(lastOuter, 0);
        s.material(lastOuter, "plastic", {
            color: 0x70b5f9,
            roughness: 0.35,
            emission: 0.18,
        });
        lastMoveRing = lastOuter.mesh.clone();
        s.remove(lastOuter);

        // Crimson warning ring when a king is in check
        const chkTube = s.tube("checkRing", 224, 166, 16);
        s.shade(chkTube, 0);
        s.material(chkTube, "plastic", {
            color: 0xff3b30,
            roughness: 0.25,
            emission: 0.45,
        });
        checkRing = chkTube.mesh.clone();
        s.remove(chkTube);

        // Subtle square frame on hover
        const hovOuter = s.box("hovOuter", 226, 226, 5);
        const hovInner = s.at(s.box("hovInner", 204, 204, 18), { z: -5 });
        s.cut(hovOuter, hovInner);
        s.shade(hovOuter, 0);
        s.material(hovOuter, "plastic", {
            color: 0xfff3d1,
            roughness: 0.4,
            emission: 0.15,
        });
        hoverRing = hovOuter.mesh.clone();
        s.remove(hovOuter);
    });

    setShadows(moveDot, true, false);
    setShadows(captureRing, false, false);
    setShadows(selectedRing, false, false);
    setShadows(lastMoveRing, false, false);
    setShadows(checkRing, false, false);
    setShadows(hoverRing, false, false);

    return {
        moveDot,
        captureRing,
        selectedRing,
        lastMoveRing,
        checkRing,
        hoverRing,
    };
}

function buildLowPolyPine(name: string, scaleFactor: number): s.Part {
    const trunk = s.cylinder(`${name}_trunk`, 84 * scaleFactor, 240 * scaleFactor);
    s.shade(trunk, 0);
    s.material(trunk, "plastic", { color: 0x6b4730, roughness: 0.8 });

    const tier1 = s.at(s.cone(`${name}_t1`, 380 * scaleFactor, 320 * scaleFactor, 0), { z: 180 * scaleFactor });
    const tier2 = s.at(s.cone(`${name}_t2`, 300 * scaleFactor, 280 * scaleFactor, 0), { z: 340 * scaleFactor });
    const tier3 = s.at(s.cone(`${name}_t3`, 210 * scaleFactor, 230 * scaleFactor, 0), { z: 490 * scaleFactor });
    s.join(tier1, tier2, tier3);
    s.shade(tier1, 0);
    s.material(tier1, "plastic", { color: 0x4d7c57, roughness: 0.72 });

    return s.group(name, trunk, tier1);
}

function buildLowPolyRock(name: string, diameter: number, height: number, tint: number): s.Part {
    const rock = s.cone(name, diameter, height, diameter * 0.42);
    s.chamfer(rock, diameter * 0.14, "top");
    s.shade(rock, 0);
    s.material(rock, "plastic", { color: tint, roughness: 0.85 });
    return rock;
}

export function buildBoardAndDiorama(): BoardModels {
    const root = new Object3D();
    root.name = "chessDiorama";
    const tiles: Object3D[] = [];

    s.detail(8, () => {
        // Carved wooden outer board frame (sits on tabletop at Z = 0, top rim at Z = 68 mm)
        const frame = s.chamfer(s.box("boardFrame", 2220, 2220, 68), 22, "top");
        const bedCut = s.at(s.box("boardBed", 1936, 1936, 30), { z: 48 });
        s.cut(frame, bedCut);
        s.shade(frame, 0);
        s.material(frame, "plastic", { color: FRAME_WOOD_COLOR, roughness: 0.56 });

        // 4 subtle brass corner inlays on the board frame
        const corners: s.Part[] = [];
        const cornerOffsets = [
            [-1015, -1015],
            [1015, -1015],
            [-1015, 1015],
            [1015, 1015],
        ];
        for (let i = 0; i < cornerOffsets.length; i++) {
            const pair = cornerOffsets[i];
            const cx = pair !== undefined ? (pair[0] ?? 0) : 0;
            const cy = pair !== undefined ? (pair[1] ?? 0) : 0;
            const inlay = s.at(s.chamfer(s.box(`brass_${i}`, 84, 84, 8), 6, "top"), {
                x: cx,
                y: cy,
                z: 63,
            });
            s.shade(inlay, 0);
            s.material(inlay, "metal", {
                color: BRASS_COLOR,
                roughness: 0.32,
                metallic: 0.45,
            });
            corners.push(inlay);
        }

        // Side wooden capture trays (left & right of the board)
        const leftTray = s.at(s.chamfer(s.box("leftTray", 460, 1920, 48), 14, "top"), { x: -1440, z: 0 });
        const leftTrayPocket = s.at(s.box("leftPocket", 392, 1840, 24), { x: -1440, z: 38 });
        s.cut(leftTray, leftTrayPocket);
        s.shade(leftTray, 0);
        s.material(leftTray, "plastic", { color: TRAY_WOOD_COLOR, roughness: 0.62 });

        const rightTray = s.at(s.chamfer(s.box("rightTray", 460, 1920, 48), 14, "top"), { x: 1440, z: 0 });
        const rightTrayPocket = s.at(s.box("rightPocket", 392, 1840, 24), { x: 1440, z: 38 });
        s.cut(rightTray, rightTrayPocket);
        s.shade(rightTray, 0);
        s.material(rightTray, "plastic", { color: TRAY_WOOD_COLOR, roughness: 0.62 });

        // Faceted octagonal stone-and-meadow courtyard island beneath the board (Z <= 0)
        const stoneTable = s.at(s.cylinder("stoneTable", 4300, 120), { z: -120 });
        s.chamfer(stoneTable, 40, "top");
        s.shade(stoneTable, 0);
        s.material(stoneTable, "plastic", { color: 0x8b857c, roughness: 0.82 });

        const meadowRing = s.at(s.cone("meadowTop", 6600, 180, 7400), { z: -300 });
        s.shade(meadowRing, 0);
        s.material(meadowRing, "plastic", { color: 0x6f9965, roughness: 0.84 });

        const cliffUnderside = s.at(s.cone("cliffUnder", 2800, 1500, 7200), { z: -1800 });
        s.shade(cliffUnderside, 0);
        s.material(cliffUnderside, "plastic", { color: 0x6a635b, roughness: 0.88 });

        const boardAssembly = s.group(
            "boardStatic",
            frame,
            ...corners,
            leftTray,
            rightTray,
            stoneTable,
            meadowRing,
            cliffUnderside,
        );
        const staticMesh = boardAssembly.mesh.clone();
        s.remove(boardAssembly);
        setShadows(staticMesh, true, true);
        root.add(staticMesh);

        // Two shared tile prototypes (light & dark), cloned across the 64 squares
        const lightProtoPart = s.chamfer(s.box("lightTileProto", 236, 236, 24), 5, "top");
        s.shade(lightProtoPart, 0);
        s.material(lightProtoPart, "plastic", { color: LIGHT_TILE_COLOR, roughness: 0.52 });
        const lightProto = lightProtoPart.mesh.clone();
        s.remove(lightProtoPart);

        const darkProtoPart = s.chamfer(s.box("darkTileProto", 236, 236, 24), 5, "top");
        s.shade(darkProtoPart, 0);
        s.material(darkProtoPart, "plastic", { color: DARK_TILE_COLOR, roughness: 0.56 });
        const darkProto = darkProtoPart.mesh.clone();
        s.remove(darkProtoPart);

        for (let square = 0; square < 64; square++) {
            const file = square % 8;
            const rank = Math.floor(square / 8);
            const isLight = (file + rank) % 2 !== 0;
            const tileMesh = (isLight ? lightProto : darkProto).clone();
            const pos = squareToWorldXZ(square);
            tileMesh.position.set(pos.x, 0.048, pos.z);
            tileMesh.name = `tile_${square}`;
            setShadows(tileMesh, false, true);
            root.add(tileMesh);
            tiles.push(tileMesh);
        }
    });

    // Low-poly 6-sided pines & rocks around the outer meadow rim so the island feels alive
    s.detail(6, () => {
        const props: s.Part[] = [];
        const treePlacements = [
            { x: -2450, y: 1850, sc: 0.95, rz: 15 },
            { x: -2750, y: 1350, sc: 0.72, rz: 42 },
            { x: 2500, y: 1780, sc: 0.88, rz: -20 },
            { x: 2700, y: -1550, sc: 0.78, rz: 33 },
            { x: -2550, y: -1720, sc: 0.84, rz: -12 },
        ];
        for (let i = 0; i < treePlacements.length; i++) {
            const tp = treePlacements[i];
            if (tp !== undefined) {
                const pine = buildLowPolyPine(`pine_${i}`, tp.sc);
                s.at(pine, { x: tp.x, y: tp.y, z: -120, rz: tp.rz });
                props.push(pine);
            }
        }

        const rockPlacements = [
            { x: -2150, y: 2150, d: 340, h: 210, c: 0x7d7870, rz: 18 },
            { x: 2250, y: 2100, d: 290, h: 175, c: 0x8a847b, rz: 50 },
            { x: 2450, y: -1950, d: 360, h: 220, c: 0x76716a, rz: -28 },
            { x: -2250, y: -2050, d: 280, h: 165, c: 0x888279, rz: 12 },
        ];
        for (let i = 0; i < rockPlacements.length; i++) {
            const rp = rockPlacements[i];
            if (rp !== undefined) {
                const rock = buildLowPolyRock(`rock_${i}`, rp.d, rp.h, rp.c);
                s.at(rock, { x: rp.x, y: rp.y, z: -120, rz: rp.rz });
                props.push(rock);
            }
        }

        const scenery = s.group("meadowProps", ...props);
        const sceneryMesh = scenery.mesh.clone();
        s.remove(scenery);
        setShadows(sceneryMesh, true, true);
        root.add(sceneryMesh);
    });

    return { root, tiles };
}
