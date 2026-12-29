import { Vector3 } from "three";
import { expect, type Page } from "clay/test";
import "../main";
import { camera, engine } from "../src/game/chessGame";
import { BOARD_SURFACE_Y, squareToWorldXZ } from "../src/models/chessModels";

function squareScreenPoint(page: Page, sq: number, yOffset = 0.06): { x: number; y: number } {
    const xz = squareToWorldXZ(sq);
    const p = new Vector3(xz.x, BOARD_SURFACE_Y + yOffset, xz.z).project(camera);
    const vp = page.viewportSize();
    return {
        x: ((p.x + 1) * vp.width) / 2,
        y: ((1 - p.y) * vp.height) / 2,
    };
}

export default async function test(page: Page): Promise<void> {
    await page.step(10);
    expect(engine.generateLegalMoves("w").length).toBe(20);
    await page.screenshot({ path: "01_opening.png" });

    // Click White's e2 pawn (square 12) to inspect selection lift & legal move gems
    const e2 = squareScreenPoint(page, 12, 0.14);
    await page.mouse.click(e2.x, e2.y);
    await page.step(12);
    await page.screenshot({ path: "02_selected_e2.png" });

    // Move e2 -> e4 (square 28) and wait for AI Black response
    const e4 = squareScreenPoint(page, 28, 0.01);
    await page.mouse.click(e4.x, e4.y);
    await expect.poll(() => engine.moveSANHistory.length).toBe(2);
    await page.step(26);
    await page.screenshot({ path: "03_after_ai_reply.png" });

    // Play Knight g1 -> f3 (square 6 -> square 21) and wait for AI reply
    const g1 = squareScreenPoint(page, 6, 0.15);
    await page.mouse.click(g1.x, g1.y);
    await page.step(10);
    const f3 = squareScreenPoint(page, 21, 0.01);
    await page.mouse.click(f3.x, f3.y);
    await expect.poll(() => engine.moveSANHistory.length).toBe(4);
    await page.step(26);

    // Play Bishop f1 -> c4 (square 5 -> square 26) and wait for AI reply
    const f1 = squareScreenPoint(page, 5, 0.16);
    await page.mouse.click(f1.x, g1.y);
    await page.step(10);
    const c4 = squareScreenPoint(page, 26, 0.01);
    await page.mouse.click(c4.x, c4.y);
    await expect.poll(() => engine.moveSANHistory.length).toBe(6);
    await page.step(26);
    await page.screenshot({ path: "04_developed_game.png" });

    // Test Undo button (undoes AI reply + player move back to 4 plies)
    await page.getByText("Undo").click();
    await page.step(10);
    expect(engine.moveSANHistory.length).toBe(4);

    // Test flipping side to Black & camera swing (and AI plays White's move!)
    await page.getByText("Side: White").click();
    await expect.poll(() => engine.moveSANHistory.length).toBe(5);
    await page.step(40);
    await page.screenshot({ path: "05_black_perspective.png" });
}
