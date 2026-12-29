import { Color, DirectionalLight, Fog, HemisphereLight, PCFShadowMap } from "three";
import { renderer, scene, Sky } from "clay";

const SKY_BG = 0xdbe9f6;

renderer.pixelRatio = window.devicePixelRatio;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;

scene.background = new Color(SKY_BG);
scene.fog = new Fog(SKY_BG, 14, 38);

const hemi = new HemisphereLight(0xf4f8ff, 0x8e7c68, 1.15);
scene.add(hemi);

const sun = new DirectionalLight(0xfff1db, 2.25);
sun.position.set(-5.5, 9.5, 5.0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.012;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 26;
sun.shadow.camera.left = -5.5;
sun.shadow.camera.right = 5.5;
sun.shadow.camera.top = 5.5;
sun.shadow.camera.bottom = -5.5;
scene.add(sun);

const rim = new DirectionalLight(0xcfe4ff, 0.75);
rim.position.set(6.0, 5.0, -5.5);
scene.add(rim);

scene.environment = new Sky({ sunPosition: sun.position.clone() });
scene.environmentIntensity = 0.04;
