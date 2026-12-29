import { AudioListener, Camera } from "three";
import { audio, AudioBuffer } from "clay";

let selectClip: AudioBuffer | null = null;
let moveClip: AudioBuffer | null = null;
let captureClip: AudioBuffer | null = null;
let checkClip: AudioBuffer | null = null;
let victoryClip: AudioBuffer | null = null;

function buildWoodTap(
    listener: AudioListener,
    durationSec: number,
    startFreq: number,
    endFreq: number,
    clickGain: number,
    bodyGain: number,
): AudioBuffer {
    const rate = 24000;
    const count = Math.floor(rate * durationSec);
    const buffer = listener.context.createBuffer(1, count, rate);
    const data = buffer.getChannelData(0);
    let phase = 0;
    for (let i = 0; i < count; i++) {
        const t = i / rate;
        const progress = i / count;
        const freq = startFreq + (endFreq - startFreq) * Math.min(1, progress * 2.4);
        phase += (2 * Math.PI * freq) / rate;
        const bodyEnv = Math.exp(-t * 34);
        const clickEnv = Math.exp(-t * 190);
        const overtone = Math.sin(phase * 2.35) * 0.35;
        const noise = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        data[i] = (Math.sin(phase) + overtone) * bodyEnv * bodyGain + noise * clickEnv * clickGain;
    }
    return buffer;
}

function buildDoubleKnock(listener: AudioListener): AudioBuffer {
    const rate = 24000;
    const count = Math.floor(rate * 0.16);
    const buffer = listener.context.createBuffer(1, count, rate);
    const data = buffer.getChannelData(0);
    let phase1 = 0;
    let phase2 = 0;
    const secondStart = Math.floor(rate * 0.032);

    for (let i = 0; i < count; i++) {
        const t = i / rate;
        phase1 += (2 * Math.PI * 145) / rate;
        let sample = Math.sin(phase1) * Math.exp(-t * 42) * 0.24;

        if (i >= secondStart) {
            const t2 = (i - secondStart) / rate;
            const freq2 = 230 - Math.min(110, t2 * 900);
            phase2 += (2 * Math.PI * freq2) / rate;
            const noise = (Math.sin(i * 78.233) * 19341.123) % 1;
            sample += Math.sin(phase2) * Math.exp(-t2 * 28) * 0.34 + noise * Math.exp(-t2 * 160) * 0.16;
        }
        data[i] = sample;
    }
    return buffer;
}

function buildChime(listener: AudioListener, notes: readonly number[], noteSpacingSec: number, totalSec: number): AudioBuffer {
    const rate = 24000;
    const count = Math.floor(rate * totalSec);
    const buffer = listener.context.createBuffer(1, count, rate);
    const data = buffer.getChannelData(0);

    for (let n = 0; n < notes.length; n++) {
        const freq = notes[n] ?? 440;
        const startIdx = Math.floor(n * noteSpacingSec * rate);
        for (let i = startIdx; i < count; i++) {
            const t = (i - startIdx) / rate;
            const env = Math.exp(-t * 6.5) * Math.min(1, t * 120);
            const sample =
                (Math.sin(2 * Math.PI * freq * t) * 0.75 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.25) *
                env *
                0.16;
            data[i] = (data[i] ?? 0) + sample;
        }
    }
    return buffer;
}

export function initChessAudio(camera: Camera): void {
    const listener = new AudioListener();
    camera.add(listener);

    selectClip = buildWoodTap(listener, 0.06, 360, 220, 0.08, 0.16);
    moveClip = buildWoodTap(listener, 0.11, 235, 118, 0.14, 0.32);
    captureClip = buildDoubleKnock(listener);
    checkClip = buildChime(listener, [587.33, 880.0], 0.075, 0.42);
    victoryClip = buildChime(listener, [523.25, 659.25, 783.99, 1046.5], 0.085, 0.75);
}

export function playSelectSound(): void {
    if (selectClip !== null) audio.playOneShot(selectClip, 0.65);
}

export function playMoveSound(): void {
    if (moveClip !== null) audio.playOneShot(moveClip, 0.85);
}

export function playCaptureSound(): void {
    if (captureClip !== null) audio.playOneShot(captureClip, 0.92);
}

export function playCheckSound(): void {
    if (checkClip !== null) audio.playOneShot(checkClip, 0.8);
}

export function playVictorySound(): void {
    if (victoryClip !== null) audio.playOneShot(victoryClip, 0.85);
}
