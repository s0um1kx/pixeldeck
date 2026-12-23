import * as THREE from '../../vendor/three.module.min.js';
import {
    createAnodizedAluminumMaps,
    createButtonLegendTexture,
    createDiamondKnurlMaps,
    createEtchedTextTexture,
    createGlowTexture,
    createMagRomTexture,
    createRearComplianceTexture,
    createSoftShadowTexture,
    createSpeakerGrilleTexture,
    createSpunAluminumMaps
} from './textures.js';
import { MascotPillRenderer, OledScreenRenderer } from './screenCanvas.js';

const W = 9.0;
const H = 9.1;
const HW = W / 2;
const HH = H / 2;
const R = 0.42;
const CHAMFER = 1.38;

/**
 * Chamfered rounded-rectangle profile matching the M-01 silhouette
 */
function createShellShape(inset = 0) {
    const xL = -HW + inset;
    const xR = HW - inset;
    const yB = -HH + inset;
    const yT = HH - inset;
    const r = Math.max(0.08, R - inset);
    const c = Math.max(0.3, CHAMFER - inset * 0.42);

    const s = new THREE.Shape();
    // Start right after top-left chamfer on top edge
    s.moveTo(xL + c, yT);
    s.lineTo(xR - r, yT);
    s.absarc(xR - r, yT - r, r, Math.PI / 2, 0, true);
    s.lineTo(xR, yB + r);
    s.absarc(xR - r, yB + r, r, 0, -Math.PI / 2, true);
    s.lineTo(xL + r, yB);
    s.absarc(xL + r, yB + r, r, -Math.PI / 2, -Math.PI, true);
    s.lineTo(xL, yT - c);
    s.lineTo(xL + c, yT);
    return s;
}

/**
 * Rounded rectangle / stadium shape helper
 */
function createRoundedRectShape(w, h, r) {
    const hw = w / 2;
    const hh = h / 2;
    const cr = Math.min(r, hw, hh);
    const s = new THREE.Shape();
    s.moveTo(-hw + cr, hh);
    s.lineTo(hw - cr, hh);
    s.absarc(hw - cr, hh - cr, cr, Math.PI / 2, 0, true);
    s.lineTo(hw, -hh + cr);
    s.absarc(hw - cr, -hh + cr, cr, 0, -Math.PI / 2, true);
    s.lineTo(-hw + cr, -hh);
    s.absarc(-hw + cr, -hh + cr, cr, -Math.PI / 2, -Math.PI, true);
    s.lineTo(-hw, hh - cr);
    s.absarc(-hw + cr, hh - cr, cr, Math.PI, Math.PI / 2, true);
    return s;
}

/**
 * Smooth studio softbox HDR-like reflection environment using PMREMGenerator
 */
function buildStudioEnvironment(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x282624);

    const addPanel = (w, h, color, intensity, pos, target = [0, 0, 0]) => {
        const mat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(color).multiplyScalar(intensity),
            side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
        mesh.position.set(pos[0], pos[1], pos[2]);
        mesh.lookAt(target[0], target[1], target[2]);
        envScene.add(mesh);
    };

    // Large warm-white overhead softbox
    addPanel(24, 16, 0xfffdf9, 1.55, [0, 14, 4]);
    // Key right vertical strip light (highlights chamfer, right bevel, and diamond knurling)
    addPanel(4.8, 22, 0xffffff, 2.35, [13, 2, 7]);
    // Soft left fill card
    addPanel(14, 18, 0xf2eee7, 1.05, [-14, 4, 8]);
    // Subtle front-top bounce card (creates clean glass gloss streak across OLED)
    addPanel(18, 5.5, 0xffffff, 1.35, [-4, 10, 13]);
    // Warm studio cyclorama bounce underneath (lights bottom bevel + USB-C port)
    addPanel(26, 20, 0xd8d3ca, 0.72, [0, -13, 2]);
    // Rear rim strip so backplate & grip curve catch soft contour highlights
    addPanel(20, 14, 0xfaf7f2, 1.15, [-6, 8, -14]);
    addPanel(5, 18, 0xffffff, 1.55, [12, 1, -12]);

    const envRT = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return envRT.texture;
}

export class M01Scene {
    constructor(canvas, callbacks = {}) {
        this.canvas = canvas;
        this.callbacks = callbacks;

        this.renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance'
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.24;

        const maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());

        this.scene = new THREE.Scene();
        this.scene.environment = buildStudioEnvironment(this.renderer);

        this.camera = new THREE.PerspectiveCamera(29, 1, 0.1, 100);
        this.camera.position.set(0, -0.25, 24.4);
        this.camera.lookAt(0, -0.35, 0);

        // Balanced studio key/fill/rim lights
        const keyLight = new THREE.DirectionalLight(0xfffcf7, 1.85);
        keyLight.position.set(9, 13, 12);
        this.scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0xf1f3f7, 0.98);
        fillLight.position.set(-11, 5, 9);
        this.scene.add(fillLight);

        const rearRim = new THREE.DirectionalLight(0xfaf6ee, 1.15);
        rearRim.position.set(-5, 10, -13);
        this.scene.add(rearRim);

        const bottomBounce = new THREE.DirectionalLight(0xe6dfd4, 0.85);
        bottomBounce.position.set(0, -12, 8);
        this.scene.add(bottomBounce);

        this.scene.add(new THREE.HemisphereLight(0xf9f7f2, 0x4b4742, 0.68));

        // Live screen & mascot renderers
        this.oledRenderer = new OledScreenRenderer(maxAniso);
        this.mascotRenderer = new MascotPillRenderer(maxAniso);

        // Procedural PBR maps
        this.aluminumMaps = createAnodizedAluminumMaps(maxAniso);
        this.knurlMaps = createDiamondKnurlMaps(maxAniso);
        this.spunMaps = createSpunAluminumMaps(maxAniso);
        this.speakerMaps = createSpeakerGrilleTexture(maxAniso);
        this.maxAniso = maxAniso;

        // Shared materials
        this.shellMat = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            map: this.aluminumMaps.map,
            bumpMap: this.aluminumMaps.bumpMap,
            bumpScale: 0.012,
            roughnessMap: this.aluminumMaps.roughnessMap,
            roughness: 1.0,
            metalness: 0.52,
            clearcoat: 0.22,
            clearcoatRoughness: 0.36
        });

        this.seamMat = new THREE.MeshStandardMaterial({
            color: 0x060708,
            roughness: 0.88,
            metalness: 0.12
        });

        this.bezelMat = new THREE.MeshStandardMaterial({
            color: 0x101115,
            roughness: 0.42,
            metalness: 0.38
        });

        this.redLeverMat = new THREE.MeshPhysicalMaterial({
            color: 0xd9241e,
            bumpMap: this.aluminumMaps.bumpMap,
            bumpScale: 0.008,
            roughness: 0.24,
            metalness: 0.65,
            clearcoat: 0.62,
            clearcoatRoughness: 0.18
        });

        this.silverScrewMat = new THREE.MeshStandardMaterial({
            color: 0x8f949e,
            metalness: 0.88,
            roughness: 0.28
        });

        this.btnCapMat = new THREE.MeshPhysicalMaterial({
            color: 0x2a2c32,
            bumpMap: this.aluminumMaps.bumpMap,
            bumpScale: 0.01,
            roughness: 0.48,
            metalness: 0.26,
            clearcoat: 0.18,
            clearcoatRoughness: 0.4
        });

        // Root pivot group
        this.floatGroup = new THREE.Group();
        this.deviceGroup = new THREE.Group();
        this.floatGroup.add(this.deviceGroup);
        this.scene.add(this.floatGroup);

        // Soft studio floating shadow plane positioned clearly under the device
        const shadowMat = new THREE.MeshBasicMaterial({
            map: createSoftShadowTexture(),
            transparent: true,
            depthWrite: false,
            opacity: 0.96
        });
        this.shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 5.2), shadowMat);
        this.shadowMesh.rotation.x = -Math.PI / 2;
        this.shadowMesh.position.set(0, -5.7, 0);
        this.scene.add(this.shadowMesh);

        // Interactive raycast targets
        this.hitTargets = [];
        this.buttonMeshes = {};
        this.buttonPress = { A: 0, B: 0, X: 0, Y: 0, L: 0, R: 0 };
        this.discTiltTarget = { x: 0, y: 0 };
        this.discTiltCurrent = { x: 0, y: 0 };
        this.leverAngleTarget = 0;
        this.leverAngleCurrent = 0;
        this.wheelAngleTarget = 0;
        this.wheelAngleCurrent = 0;

        this.buildChassis();
        this.buildRearGrip();
        this.buildSideControls();
        this.buildTopAndBottomPorts();
        this.buildFrontPanel();
        this.buildRearPanel();

        // Camera orbit state — calibrated to match all 4 studio renders
        this.presets = {
            'front':      { rx: 0,     ry: 0,       rz: 0,     zoom: 23.6 },
            'hero-left':  { rx: 0.10,  ry: -0.26,   rz: -0.05, zoom: 24.4 },
            'hero-right': { rx: -0.24, ry: -0.58,   rz: -0.06, zoom: 23.8 },
            'side':       { rx: 0.0,   ry: -1.5708, rz: 0,     zoom: 20.6 },
            'rear':       { rx: 0.10,  ry: 3.40,    rz: -0.05, zoom: 24.4 }
        };
        this.activePreset = 'hero-left';
        this.targetRot = { ...this.presets['hero-left'] };
        this.currentRot = { ...this.presets['hero-left'] };
        this.currentZoom = this.presets['hero-left'].zoom;
        this.targetZoom = this.presets['hero-left'].zoom;
        this.isFlat = false;

        this.raycaster = new THREE.Raycaster();
        this.pointer = new THREE.Vector2();
        this.latestSnapshot = null;

        this.setupInteractions();
        this.resize();
        window.addEventListener('resize', () => this.resize());
    }

    registerHit(mesh, name, extra = {}) {
        mesh.userData = { hitName: name, ...extra };
        this.hitTargets.push(mesh);
        return mesh;
    }

    buildChassis() {
        const bevelSize = 0.065;
        const bevelThick = 0.075;
        const shellShape = createShellShape(bevelSize);

        // Inner dark parting seam core slightly inset to create authentic CNC clamshell groove
        const coreGeo = new THREE.ExtrudeGeometry(createShellShape(0.055), {
            depth: 0.20,
            bevelEnabled: false,
            curveSegments: 24
        });
        coreGeo.translate(0, 0, -0.10);
        this.deviceGroup.add(new THREE.Mesh(coreGeo, this.seamMat));

        // Front clamshell half: outer front face lands precisely at z = +0.775
        const frontGeo = new THREE.ExtrudeGeometry(shellShape, {
            depth: 0.60,
            bevelEnabled: true,
            bevelThickness: bevelThick,
            bevelSize,
            bevelSegments: 8,
            curveSegments: 24
        });
        frontGeo.translate(0, 0, 0.10);
        this.deviceGroup.add(new THREE.Mesh(frontGeo, this.shellMat));

        // Rear clamshell half: outer back face lands precisely at z = -0.775
        const rearGeo = new THREE.ExtrudeGeometry(shellShape, {
            depth: 0.60,
            bevelEnabled: true,
            bevelThickness: bevelThick,
            bevelSize,
            bevelSegments: 8,
            curveSegments: 24
        });
        rearGeo.translate(0, 0, -0.70);
        this.deviceGroup.add(new THREE.Mesh(rearGeo, this.shellMat));

        // Exact front/rear Z coordinates for flush component mounting
        this.frontZ = 0.775;
        this.backZ = -0.775;
    }

    buildRearGrip() {
        // Sculpted ergonomic lower grip cross-section in (u=Z, v=Y), extruded along X
        // Smooth concave S-curve shoulder ramp matching reference render #1 & #3
        const gripProfile = new THREE.Shape();
        gripProfile.moveTo(-0.68, -4.34);
        gripProfile.lineTo(-1.02, -4.34);
        gripProfile.quadraticCurveTo(-1.26, -4.34, -1.26, -4.02);
        gripProfile.lineTo(-1.26, -1.04);
        gripProfile.quadraticCurveTo(-1.26, -0.66, -1.06, -0.52);
        gripProfile.bezierCurveTo(-0.88, -0.40, -0.76, -0.34, -0.68, -0.16);
        gripProfile.closePath();

        const gripLen = W - 0.52; // leaves smooth bevel thickness on left/right flanks
        const gripGeo = new THREE.ExtrudeGeometry(gripProfile, {
            depth: gripLen,
            bevelEnabled: true,
            bevelThickness: 0.18,
            bevelSize: 0.14,
            bevelSegments: 10,
            curveSegments: 24
        });
        // Rotate so shape X (depth Z) maps to world Z, shape Y stays world Y, extrusion along world X
        gripGeo.rotateY(-Math.PI / 2);
        gripGeo.translate(gripLen / 2, 0, 0);

        const gripMesh = new THREE.Mesh(gripGeo, this.shellMat);
        this.deviceGroup.add(gripMesh);

        // Save exact outer Z surface for laser-etched rear regulatory block
        this.gripBackZ = -1.402;
    }

    buildSideControls() {
        // ---- Right-edge recessed milled pocket + diamond-knurled silver cylindrical scroll wheel ----
        const wheelY = 2.28;
        const pocketMat = new THREE.MeshStandardMaterial({ color: 0x060708, roughness: 0.9, metalness: 0.1 });

        // Recessed dark pocket cavity wrapped around right side seam
        const pocketFrame = new THREE.Mesh(
            new THREE.BoxGeometry(0.50, 2.14, 0.68),
            pocketMat
        );
        pocketFrame.position.set(HW - 0.23, wheelY, 0);
        this.deviceGroup.add(pocketFrame);

        // Thin chamfered inner collar rim
        const collarHole = createRoundedRectShape(0.66, 2.08, 0.06);
        const collarShape = createRoundedRectShape(0.78, 2.22, 0.09);
        collarShape.holes.push(collarHole);
        const rimGeo = new THREE.ExtrudeGeometry(collarShape, {
            depth: 0.05,
            bevelEnabled: true,
            bevelThickness: 0.015,
            bevelSize: 0.015,
            bevelSegments: 3
        });
        rimGeo.rotateY(Math.PI / 2);
        rimGeo.translate(HW - 0.04, wheelY, 0);
        this.deviceGroup.add(new THREE.Mesh(rimGeo, this.bezelMat));

        // Actual 3D machined cylindrical scroll wheel protruding smoothly from the right edge
        const wheelGroup = new THREE.Group();
        wheelGroup.position.set(HW - 0.86, wheelY, 0);

        const knurlMat = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            map: this.knurlMaps.map,
            bumpMap: this.knurlMaps.bumpMap,
            bumpScale: 0.048,
            roughnessMap: this.knurlMaps.roughnessMap,
            roughness: 1.0,
            metalness: 0.94,
            clearcoat: 0.22,
            clearcoatRoughness: 0.22
        });

        const wheelCapMat = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            map: this.spunMaps.map,
            bumpMap: this.spunMaps.bumpMap,
            bumpScale: 0.01,
            roughnessMap: this.spunMaps.roughnessMap,
            roughness: 1.0,
            metalness: 0.94,
            clearcoat: 0.22,
            clearcoatRoughness: 0.24
        });

        // Cylinder axis along Z so circular rim arcs smoothly out the right edge (+X)
        const wheelGeo = new THREE.CylinderGeometry(1.16, 1.16, 0.56, 72, 1, false);
        wheelGeo.rotateX(Math.PI / 2);
        const wheelMesh = new THREE.Mesh(wheelGeo, [knurlMat, wheelCapMat, wheelCapMat]);
        this.registerHit(wheelMesh, 'wheel');
        wheelGroup.add(wheelMesh);

        this.wheelPivot = wheelGroup;
        this.deviceGroup.add(wheelGroup);

        // ---- Top-left chamfered machined pocket + SOLID 3D anodized red lever ----
        const chamferMidX = -HW + CHAMFER * 0.5;
        const chamferMidY = HH - CHAMFER * 0.5;

        // Angled dark trough tucked flush INSIDE the chamfer diagonal (zero sticking-out corners)
        const trough = new THREE.Mesh(
            new THREE.BoxGeometry(1.30, 0.22, 1.02),
            pocketMat
        );
        trough.position.set(chamferMidX + 0.11, chamferMidY - 0.11, 0);
        trough.rotation.z = Math.PI / 4;
        this.deviceGroup.add(trough);

        // 3D lever pivot assembly anchored cleanly inside the chamfer pocket
        this.leverPivot = new THREE.Group();
        this.leverPivot.position.set(chamferMidX + 0.36, chamferMidY - 0.36, 0);

        const leverShape = createRoundedRectShape(0.42, 1.62, 0.12);
        const leverGeo = new THREE.ExtrudeGeometry(leverShape, {
            depth: 1.16,
            bevelEnabled: true,
            bevelThickness: 0.055,
            bevelSize: 0.04,
            bevelSegments: 5,
            curveSegments: 16
        });
        // Center lever thickness around Z=0 and anchor bottom shaft near pivot origin
        leverGeo.translate(0, 0.56, -0.58);
        const leverMesh = new THREE.Mesh(leverGeo, this.redLeverMat);
        this.registerHit(leverMesh, 'lever');
        this.leverPivot.add(leverMesh);

        // Small brushed metallic pivot pin on front & back of lever base
        const pinGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.32, 24);
        pinGeo.rotateX(Math.PI / 2);
        const pin = new THREE.Mesh(pinGeo, this.silverScrewMat);
        pin.position.set(0, 0, 0);
        this.leverPivot.add(pin);

        // Normal angle matches the 45-deg chamfer diagonal
        this.leverAngleTarget = 0.72;
        this.leverAngleCurrent = 0.72;
        this.leverPivot.rotation.z = 0.72;
        this.deviceGroup.add(this.leverPivot);
    }

    buildTopAndBottomPorts() {
        // ---- Top edge glowing white LED bar ----
        const ledSlot = new THREE.Mesh(
            new THREE.BoxGeometry(1.36, 0.08, 0.30),
            this.seamMat
        );
        ledSlot.position.set(-0.22, HH - 0.01, 0);
        this.deviceGroup.add(ledSlot);

        this.topLedMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0xffffff,
            emissiveIntensity: 2.2,
            roughness: 0.22,
            metalness: 0.0
        });
        const ledGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.18, 0.14, 0.07), {
            depth: 0.09,
            bevelEnabled: true,
            bevelThickness: 0.025,
            bevelSize: 0.02,
            bevelSegments: 4
        });
        ledGeo.rotateX(Math.PI / 2);
        const ledMesh = new THREE.Mesh(ledGeo, this.topLedMat);
        ledMesh.position.set(-0.22, HH + 0.055, -0.045);
        this.deviceGroup.add(ledMesh);

        // ---- Bottom edge USB-C recessed cavity + flanking machined Torx screws ----
        const usbcRimGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.06, 0.34, 0.17), {
            depth: 0.05,
            bevelEnabled: true,
            bevelThickness: 0.015,
            bevelSize: 0.015,
            bevelSegments: 3
        });
        usbcRimGeo.rotateX(Math.PI / 2);
        const usbcRim = new THREE.Mesh(usbcRimGeo, this.bezelMat);
        usbcRim.position.set(0, -HH - 0.015, 0);
        this.deviceGroup.add(usbcRim);

        const usbcVoidGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.86, 0.22, 0.11), {
            depth: 0.06,
            bevelEnabled: false
        });
        usbcVoidGeo.rotateX(Math.PI / 2);
        const usbcVoid = new THREE.Mesh(usbcVoidGeo, new THREE.MeshBasicMaterial({ color: 0x030304 }));
        usbcVoid.position.set(0, -HH - 0.022, 0);
        this.deviceGroup.add(usbcVoid);

        const tongue = new THREE.Mesh(
            new THREE.BoxGeometry(0.54, 0.05, 0.05),
            new THREE.MeshStandardMaterial({ color: 0x676b74, metalness: 0.78, roughness: 0.35 })
        );
        tongue.position.set(0, -HH - 0.032, 0);
        this.deviceGroup.add(tongue);

        for (const sx of [-1.05, 1.05]) {
            this.addTorxScrew(sx, -HH - 0.008, 0, 'bottom');
        }
    }

    addTorxScrew(x, y, z, face = 'rear') {
        const group = new THREE.Group();
        group.position.set(x, y, z);

        const head = new THREE.Mesh(
            new THREE.CylinderGeometry(0.115, 0.115, 0.03, 24),
            this.silverScrewMat
        );
        const slot = new THREE.Mesh(
            new THREE.CylinderGeometry(0.058, 0.058, 0.036, 6),
            this.seamMat
        );
        group.add(head, slot);

        if (face === 'rear') {
            group.rotation.x = Math.PI / 2;
        } else if (face === 'bottom') {
            // default cylinder axis is Y (correct for bottom edge)
        }
        this.deviceGroup.add(group);
    }

    addSeamGroove(w, h, x, y, z) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.016), this.seamMat);
        mesh.position.set(x, y, z);
        this.deviceGroup.add(mesh);
    }

    buildFrontPanel() {
        const fz = this.frontZ;

        // Architectural vertical parting seams matching M-01 render #2
        this.addSeamGroove(0.032, 1.72, -2.08, 3.64, fz + 0.002);
        this.addSeamGroove(0.032, 3.24, -2.08, -2.86, fz + 0.002);

        // Glowing red square status LED
        const ledWell = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.28, 0.02),
            this.seamMat
        );
        ledWell.position.set(-1.54, 3.66, fz + 0.004);
        this.deviceGroup.add(ledWell);

        this.statusLedMat = new THREE.MeshStandardMaterial({
            color: 0xc90d07,
            emissive: 0xff160d,
            emissiveIntensity: 1.35,
            roughness: 0.16,
            metalness: 0.05
        });
        const ledDotGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.20, 0.20, 0.04), {
            depth: 0.025,
            bevelEnabled: true,
            bevelThickness: 0.008,
            bevelSize: 0.008,
            bevelSegments: 2
        });
        const statusLedMesh = new THREE.Mesh(ledDotGeo, this.statusLedMat);
        statusLedMesh.position.set(-1.54, 3.66, fz + 0.008);
        this.deviceGroup.add(statusLedMesh);

        this.statusLedHalo = new THREE.Mesh(
            new THREE.PlaneGeometry(0.62, 0.62),
            new THREE.MeshBasicMaterial({
                map: createGlowTexture('rgba(255, 36, 26, 0.92)', 'rgba(255, 18, 12, 0.30)'),
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                opacity: 0.72
            })
        );
        this.statusLedHalo.position.set(-1.54, 3.66, fz + 0.044);
        this.deviceGroup.add(this.statusLedHalo);

        // Secondary pill-shaped OLED mascot display (top right)
        const pillX = 2.82;
        const pillY = 3.66;
        const pillW = 2.38;
        const pillH = 0.94;
        const pillBezelShape = createRoundedRectShape(pillW + 0.14, pillH + 0.14, (pillH + 0.14) / 2);
        const pillHole = createRoundedRectShape(pillW, pillH, pillH / 2);
        pillBezelShape.holes.push(pillHole);
        const pillBezelGeo = new THREE.ExtrudeGeometry(pillBezelShape, {
            depth: 0.035,
            bevelEnabled: true,
            bevelThickness: 0.015,
            bevelSize: 0.015,
            bevelSegments: 4,
            curveSegments: 24
        });
        const pillBezel = new THREE.Mesh(pillBezelGeo, this.bezelMat);
        pillBezel.position.set(pillX, pillY, fz - 0.002);
        this.deviceGroup.add(pillBezel);

        const pillScreenGeo = new THREE.ShapeGeometry(createRoundedRectShape(pillW, pillH, pillH / 2), 24);
        // Normalize shape UVs to 0..1 cleanly for CanvasTexture
        normalizeShapeUVs(pillScreenGeo, pillW, pillH);
        const pillScreenMat = new THREE.MeshBasicMaterial({ map: this.mascotRenderer.texture });
        const pillScreen = new THREE.Mesh(pillScreenGeo, pillScreenMat);
        pillScreen.position.set(pillX, pillY, fz + 0.008);
        this.registerHit(pillScreen, 'mascot');
        this.deviceGroup.add(pillScreen);

        const pillGlassGeo = new THREE.ShapeGeometry(createRoundedRectShape(pillW, pillH, pillH / 2), 24);
        const glassMat = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.10,
            roughness: 0.04,
            metalness: 0.05,
            clearcoat: 1.0,
            clearcoatRoughness: 0.03,
            reflectivity: 0.95,
            depthWrite: false
        });
        const pillGlass = new THREE.Mesh(pillGlassGeo, glassMat);
        pillGlass.position.set(pillX, pillY, fz + 0.022);
        this.deviceGroup.add(pillGlass);

        // Main wide edge-to-edge recessed OLED screen
        const scrW = 8.16;
        const scrH = 3.90;
        const scrY = 0.78;

        const frameShape = createRoundedRectShape(scrW + 0.16, scrH + 0.16, 0.22);
        frameShape.holes.push(createRoundedRectShape(scrW, scrH, 0.15));
        const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
            depth: 0.04,
            bevelEnabled: true,
            bevelThickness: 0.018,
            bevelSize: 0.016,
            bevelSegments: 4,
            curveSegments: 16
        });
        const scrFrame = new THREE.Mesh(frameGeo, this.bezelMat);
        scrFrame.position.set(0, scrY, fz - 0.004);
        this.deviceGroup.add(scrFrame);

        const scrGeo = new THREE.ShapeGeometry(createRoundedRectShape(scrW, scrH, 0.15), 16);
        normalizeShapeUVs(scrGeo, scrW, scrH);
        const scrMat = new THREE.MeshBasicMaterial({ map: this.oledRenderer.texture });
        this.screenMesh = new THREE.Mesh(scrGeo, scrMat);
        this.screenMesh.position.set(0, scrY, fz + 0.008);
        this.registerHit(this.screenMesh, 'screen');
        this.deviceGroup.add(this.screenMesh);

        const scrGlassGeo = new THREE.ShapeGeometry(createRoundedRectShape(scrW, scrH, 0.15), 16);
        const scrGlass = new THREE.Mesh(scrGlassGeo, glassMat);
        scrGlass.position.set(0, scrY, fz + 0.028);
        this.deviceGroup.add(scrGlass);

        // ---- Lower-left spun-aluminum concave circular thumb-disc ----
        const discX = -3.14;
        const discY = -2.84;

        // Recessed dark circular well ring
        const wellGeo = new THREE.TorusGeometry(0.92, 0.08, 16, 48);
        const wellRing = new THREE.Mesh(wellGeo, this.seamMat);
        wellRing.position.set(discX, discY, fz + 0.01);
        this.deviceGroup.add(wellRing);

        const wellBack = new THREE.Mesh(new THREE.CircleGeometry(0.92, 48), this.seamMat);
        wellBack.position.set(discX, discY, fz + 0.004);
        this.deviceGroup.add(wellBack);

        // Real parabolic concave lathe-turned aluminum disc
        const pts = [];
        const steps = 20;
        const discR = 0.84;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const radius = t * discR;
            // Smooth concave dish dipping -0.10 inward at center, rolled outer edge lip
            const dish = Math.pow(t, 1.85) * 0.115;
            const lip = t > 0.92 ? -Math.pow((t - 0.92) / 0.08, 2) * 0.035 : 0;
            pts.push(new THREE.Vector2(Math.max(0.001, radius), dish + lip));
        }
        const discGeo = new THREE.LatheGeometry(pts, 64);
        discGeo.rotateX(Math.PI / 2);
        // Planar top-down UVs so concentric lathe texture centers identically
        const posAttr = discGeo.attributes.position;
        const uvs = new Float32Array(posAttr.count * 2);
        for (let i = 0; i < posAttr.count; i++) {
            uvs[i * 2] = posAttr.getX(i) / (discR * 2) + 0.5;
            uvs[i * 2 + 1] = posAttr.getY(i) / (discR * 2) + 0.5;
        }
        discGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        discGeo.computeVertexNormals();

        const discMat = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            map: this.spunMaps.map,
            bumpMap: this.spunMaps.bumpMap,
            bumpScale: 0.012,
            roughnessMap: this.spunMaps.roughnessMap,
            roughness: 1.0,
            metalness: 0.9,
            clearcoat: 0.2,
            clearcoatRoughness: 0.28,
            side: THREE.DoubleSide
        });

        this.discPivot = new THREE.Group();
        this.discPivot.position.set(discX, discY, fz + 0.03);
        const discMesh = new THREE.Mesh(discGeo, discMat);
        this.registerHit(discMesh, 'disc');
        this.discPivot.add(discMesh);
        this.deviceGroup.add(this.discPivot);

        // ---- Lower-center concentric drilled speaker grille + etched brand mark ----
        const spkMat = new THREE.MeshStandardMaterial({
            map: this.speakerMaps.map,
            bumpMap: this.speakerMaps.bumpMap,
            bumpScale: 0.04,
            transparent: true,
            roughness: 0.85,
            metalness: 0.1,
            depthWrite: false
        });
        const spkPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 1.78), spkMat);
        spkPlane.position.set(-0.28, -2.68, fz + 0.012);
        this.deviceGroup.add(spkPlane);

        const brandTex = createEtchedTextTexture([
            { text: 'PIXELDECK M-01', y: 80, font: '600 62px "Inter", system-ui, sans-serif', letterSpacing: '9px', color: 'rgba(235, 238, 244, 0.62)' }
        ], 1024, 160, this.maxAniso);
        const brandMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(2.65, 0.42),
            new THREE.MeshBasicMaterial({ map: brandTex, transparent: true, depthWrite: false })
        );
        brandMesh.position.set(-0.28, -3.98, fz + 0.012);
        this.deviceGroup.add(brandMesh);

        // ---- Lower-right diamond X / Y / A / B matte domed buttons ----
        const clusterX = 2.86;
        const clusterY = -2.86;
        const btnOffset = 0.78;
        const btnDefs = [
            { key: 'X', x: 0, y: btnOffset },
            { key: 'Y', x: -btnOffset, y: 0 },
            { key: 'A', x: btnOffset, y: 0 },
            { key: 'B', x: 0, y: -btnOffset }
        ];

        // Slightly domed lathe button cap profile
        const capPts = [
            new THREE.Vector2(0.001, 0.115),
            new THREE.Vector2(0.18, 0.112),
            new THREE.Vector2(0.28, 0.10),
            new THREE.Vector2(0.325, 0.072),
            new THREE.Vector2(0.34, 0.0),
            new THREE.Vector2(0.34, -0.04)
        ];
        const capGeo = new THREE.LatheGeometry(capPts, 36);
        capGeo.rotateX(Math.PI / 2);

        btnDefs.forEach(def => {
            const bx = clusterX + def.x;
            const by = clusterY + def.y;

            const well = new THREE.Mesh(
                new THREE.TorusGeometry(0.365, 0.032, 12, 32),
                this.seamMat
            );
            well.position.set(bx, by, fz + 0.008);
            this.deviceGroup.add(well);

            const btnGroup = new THREE.Group();
            btnGroup.position.set(bx, by, fz + 0.005);

            const cap = new THREE.Mesh(capGeo, this.btnCapMat);
            btnGroup.add(cap);

            // Slightly generous invisible raycast pad so clicks anywhere on the button cap or label fire reliably
            const hitPad = new THREE.Mesh(
                new THREE.CircleGeometry(0.44, 24),
                new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
            );
            hitPad.position.set(0, 0, 0.13);
            this.registerHit(hitPad, 'button', { key: def.key });
            btnGroup.add(hitPad);

            const legend = new THREE.Mesh(
                new THREE.PlaneGeometry(0.46, 0.46),
                new THREE.MeshBasicMaterial({
                    map: createButtonLegendTexture(def.key, this.maxAniso),
                    transparent: true,
                    depthWrite: false
                })
            );
            legend.position.set(0, 0, 0.122);
            btnGroup.add(legend);

            this.buttonMeshes[def.key] = btnGroup;
            this.deviceGroup.add(btnGroup);
        });
    }

    buildRearPanel() {
        const bz = this.backZ;

        // Architectural hairline seam grooves on upper anodized backplate
        this.addSeamGroove(W - 0.52, 0.028, 0, 2.26, bz - 0.002);
        this.addSeamGroove(0.028, 4.46, 1.48, 2.26, bz - 0.002);
        this.addSeamGroove(0.028, 4.46, -1.96, 2.26, bz - 0.002);

        // 3 machined Torx micro-screws matching reference render #1
        // Note: rear faces -Z, so +X is left when looking from behind
        this.addTorxScrew(3.86, 3.92, bz - 0.004, 'rear');
        this.addTorxScrew(3.86, 0.60, bz - 0.004, 'rear');
        this.addTorxScrew(-3.86, 0.60, bz - 0.004, 'rear');

        // Flush clickable Magnetic ROM Bay door in center upper backplate
        const bayW = 2.66;
        const bayH = 2.48;
        const bayY = 2.24;

        const bayFrameShape = createRoundedRectShape(bayW + 0.12, bayH + 0.12, 0.24);
        bayFrameShape.holes.push(createRoundedRectShape(bayW, bayH, 0.18));
        const bayRimGeo = new THREE.ExtrudeGeometry(bayFrameShape, {
            depth: 0.03,
            bevelEnabled: false,
            curveSegments: 16
        });
        const bayRim = new THREE.Mesh(bayRimGeo, this.seamMat);
        bayRim.position.set(0.24, bayY, bz - 0.015);
        this.deviceGroup.add(bayRim);

        const bayDoorGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(bayW, bayH, 0.18), {
            depth: 0.04,
            bevelEnabled: true,
            bevelThickness: 0.015,
            bevelSize: 0.015,
            bevelSegments: 3,
            curveSegments: 16
        });
        const bayDoor = new THREE.Mesh(bayDoorGeo, this.shellMat);
        bayDoor.position.set(0.24, bayY, bz - 0.04);
        this.registerHit(bayDoor, 'rom-bay');
        this.deviceGroup.add(bayDoor);

        // Small thumb-slot notch on the right edge of the bay (in rear view = -X)
        const notch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.68, 0.06), this.seamMat);
        notch.position.set(0.24 - bayW / 2 - 0.02, bayY, bz - 0.03);
        this.deviceGroup.add(notch);

        this.magRomTex = createMagRomTexture('M-01 OS', this.maxAniso);
        this.magRomMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(bayW * 0.88, bayH * 0.88),
            new THREE.MeshBasicMaterial({ map: this.magRomTex, transparent: true, depthWrite: false })
        );
        this.magRomMesh.rotation.y = Math.PI;
        this.magRomMesh.position.set(0.24, bayY, bz - 0.058);
        this.registerHit(this.magRomMesh, 'rom-bay');
        this.deviceGroup.add(this.magRomMesh);

        // Flush L & R shoulder triggers nestled cleanly on the upper grip ridge
        const trigDefs = [
            { key: 'L', x: 2.94, label: 'L' },
            { key: 'R', x: -2.94, label: 'R' }
        ];
        trigDefs.forEach(def => {
            const trigGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.94, 0.42, 0.12), {
                depth: 0.22,
                bevelEnabled: true,
                bevelThickness: 0.04,
                bevelSize: 0.03,
                bevelSegments: 4
            });
            const trigGroup = new THREE.Group();
            trigGroup.position.set(def.x, -0.06, bz - 0.24);
            const trigMesh = new THREE.Mesh(trigGeo, this.btnCapMat);
            this.registerHit(trigMesh, 'button', { key: def.key });
            trigGroup.add(trigMesh);

            const labelTex = createEtchedTextTexture([
                { text: def.label, y: 80, font: '600 76px "Inter", system-ui, sans-serif', color: 'rgba(240, 242, 248, 0.72)' }
            ], 256, 160, this.maxAniso);
            const labelPlane = new THREE.Mesh(
                new THREE.PlaneGeometry(0.46, 0.28),
                new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, depthWrite: false })
            );
            labelPlane.rotation.y = Math.PI;
            labelPlane.position.set(0, 0, -0.044);
            trigGroup.add(labelPlane);

            this.buttonMeshes[def.key] = trigGroup;
            this.deviceGroup.add(trigGroup);
        });

        // Laser-etched rear lower grip markings (mounted cleanly outside sculpted grip bulge)
        const rearTextTex = createRearComplianceTexture(this.maxAniso);
        const rearTextMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(6.8, 1.7),
            new THREE.MeshBasicMaterial({ map: rearTextTex, transparent: true, depthWrite: false })
        );
        rearTextMesh.rotation.y = Math.PI;
        rearTextMesh.position.set(0, -3.12, this.gripBackZ - 0.004);
        this.deviceGroup.add(rearTextMesh);
    }

    setMagRomLabel(label) {
        if (!this.magRomMesh) return;
        const oldTex = this.magRomTex;
        this.magRomTex = createMagRomTexture(label, this.maxAniso);
        this.magRomMesh.material.map = this.magRomTex;
        this.magRomMesh.material.needsUpdate = true;
        if (oldTex) oldTex.dispose();
    }

    setPreset(name) {
        const p = this.presets[name];
        if (!p) return;
        this.activePreset = name;
        this.isFlat = name === 'front' || name === 'side';
        this.targetRot = { rx: p.rx, ry: p.ry, rz: p.rz };
        this.targetZoom = p.zoom;
    }

    setLeverPosition(pos) {
        // 0 = sleep (angled up-left), 1 = normal (45 deg), 2 = turbo (nearly vertical)
        this.leverAngleTarget = pos === 0 ? 1.06 : pos === 2 ? 0.34 : 0.72;
        if (this.topLedMat) {
            this.topLedMat.emissiveIntensity = pos === 0 ? 0 : pos === 2 ? 2.8 : 2.2;
            this.topLedMat.emissive.setHex(pos === 2 ? 0xffebe6 : 0xffffff);
            this.topLedMat.color.setHex(pos === 0 ? 0x45474e : 0xffffff);
        }
        if (this.statusLedMat) {
            this.statusLedMat.emissiveIntensity = pos === 0 ? 0 : pos === 2 ? 1.8 : 1.35;
            this.statusLedMat.color.setHex(pos === 0 ? 0x3a1c1a : 0xc90d07);
        }
        if (this.statusLedHalo) {
            this.statusLedHalo.material.opacity = pos === 0 ? 0 : 0.72;
        }
        this.leverPos = pos;
    }

    nudgeWheel(delta) {
        this.wheelAngleTarget += delta * 0.34;
    }

    pressButton(key, isDown = true) {
        if (key in this.buttonPress) {
            this.buttonPress[key] = isDown ? 1 : 0;
        }
    }

    setDiscTilt(dir, isDown = true) {
        if (!isDown) {
            this.discTiltTarget = { x: 0, y: 0 };
            return;
        }
        if (dir === 'UP') this.discTiltTarget = { x: -0.15, y: 0 };
        else if (dir === 'DOWN') this.discTiltTarget = { x: 0.15, y: 0 };
        else if (dir === 'LEFT') this.discTiltTarget = { x: 0, y: -0.15 };
        else if (dir === 'RIGHT') this.discTiltTarget = { x: 0, y: 0.15 };
    }

    updateScreen(snapshot) {
        this.latestSnapshot = snapshot;
        this.oledRenderer.render(snapshot);
    }

    updateMascot(now, mood) {
        this.mascotRenderer.render(now, mood);
    }

    getRaycastHit(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hits = this.raycaster.intersectObjects(this.hitTargets, false);
        return hits.length > 0 ? hits[0] : null;
    }

    setupInteractions() {
        let pointerDown = false;
        let dragging = false;
        let dragWheel = false;
        let lastX = 0;
        let lastY = 0;
        let startX = 0;
        let startY = 0;
        let wheelAccum = 0;
        let activeHoldKey = null;
        let activeDiscDir = null;
        let dragStartRot = null;

        this.canvas.addEventListener('pointerdown', (e) => {
            pointerDown = true;
            dragging = false;
            dragWheel = false;
            startX = lastX = e.clientX;
            startY = lastY = e.clientY;
            wheelAccum = 0;
            this.canvas.setPointerCapture(e.pointerId);

            const hit = this.getRaycastHit(e.clientX, e.clientY);
            if (!hit) {
                dragStartRot = { ...this.targetRot };
                return;
            }
            const info = hit.object.userData;
            if (info.hitName === 'wheel') {
                dragWheel = true;
                this.canvas.style.cursor = 'ns-resize';
            } else if (info.hitName === 'button') {
                activeHoldKey = info.key;
                this.pressButton(info.key, true);
                this.callbacks.onButtonDown?.(info.key);
            } else if (info.hitName === 'disc') {
                const local = this.discPivot.worldToLocal(hit.point.clone());
                if (Math.abs(local.x) > Math.abs(local.y)) {
                    activeDiscDir = local.x > 0 ? 'RIGHT' : 'LEFT';
                } else {
                    activeDiscDir = local.y > 0 ? 'UP' : 'DOWN';
                }
                this.setDiscTilt(activeDiscDir, true);
                this.callbacks.onDirectionDown?.(activeDiscDir);
            } else {
                dragStartRot = { ...this.targetRot };
            }
        });

        this.canvas.addEventListener('pointermove', (e) => {
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;

            if (!pointerDown) {
                const hit = this.getRaycastHit(e.clientX, e.clientY);
                if (!hit) this.canvas.style.cursor = 'grab';
                else if (hit.object.userData.hitName === 'wheel') this.canvas.style.cursor = 'ns-resize';
                else this.canvas.style.cursor = 'pointer';
                return;
            }

            if (dragWheel) {
                const step = e.clientY - lastY;
                wheelAccum += step;
                if (Math.abs(wheelAccum) >= 12) {
                    const dir = wheelAccum > 0 ? 1 : -1;
                    this.nudgeWheel(dir);
                    this.callbacks.onWheel?.(dir);
                    wheelAccum = 0;
                }
                lastY = e.clientY;
                return;
            }

            if (dragStartRot && !activeHoldKey && !activeDiscDir && Math.hypot(dx, dy) >= 5) {
                dragging = true;
                this.isFlat = false;
                this.activePreset = 'custom';
                this.canvas.style.cursor = 'grabbing';
                this.targetRot.ry = dragStartRot.ry + dx * 0.0085;
                this.targetRot.rx = Math.max(-0.95, Math.min(0.95, dragStartRot.rx + dy * 0.007));
                this.targetRot.rz = 0;
                this.callbacks.onOrbitDrag?.();
            }
            lastX = e.clientX;
            lastY = e.clientY;
        });

        const release = (e) => {
            if (!pointerDown) return;
            pointerDown = false;
            this.canvas.style.cursor = 'grab';

            if (activeHoldKey) {
                this.pressButton(activeHoldKey, false);
                this.callbacks.onButtonUp?.(activeHoldKey);
                activeHoldKey = null;
            } else if (activeDiscDir) {
                this.setDiscTilt(activeDiscDir, false);
                this.callbacks.onDirectionUp?.(activeDiscDir);
                activeDiscDir = null;
            } else if (!dragging && !dragWheel) {
                const hit = this.getRaycastHit(e.clientX, e.clientY);
                if (hit) {
                    const info = hit.object.userData;
                    if (info.hitName === 'lever') this.callbacks.onLeverClick?.();
                    else if (info.hitName === 'mascot') this.callbacks.onMascotClick?.();
                    else if (info.hitName === 'rom-bay') this.callbacks.onRomBayClick?.();
                    else if (info.hitName === 'screen' && this.latestSnapshot) {
                        const row = this.oledRenderer.hitTestMenuRow(hit.uv, this.latestSnapshot);
                        if (row >= 0) this.callbacks.onMenuRowClick?.(row);
                    }
                }
            }

            dragging = false;
            dragWheel = false;
            dragStartRot = null;
        };

        this.canvas.addEventListener('pointerup', release);
        this.canvas.addEventListener('pointercancel', release);

        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const hit = this.getRaycastHit(e.clientX, e.clientY);
            if (hit && hit.object.userData.hitName === 'wheel') {
                const dir = e.deltaY > 0 ? 1 : -1;
                this.nudgeWheel(dir);
                this.callbacks.onWheel?.(dir);
            } else {
                const nextZoom = (this.targetZoom || this.currentZoom) + e.deltaY * 0.008;
                this.targetZoom = Math.max(13.5, Math.min(28, nextZoom));
            }
        }, { passive: false });
    }

    resize() {
        const w = this.canvas.clientWidth || window.innerWidth;
        const h = this.canvas.clientHeight || window.innerHeight;
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        // Scale viewing distance cleanly on narrow/portrait viewports
        this.aspectScale = w / h < 0.85 ? 1.38 : 1.0;
        this.camera.updateProjectionMatrix();
    }

    renderFrame(now) {
        const ease = 0.095;
        this.currentRot.rx += (this.targetRot.rx - this.currentRot.rx) * ease;
        this.currentRot.ry += (this.targetRot.ry - this.currentRot.ry) * ease;
        this.currentRot.rz += (this.targetRot.rz - this.currentRot.rz) * ease;

        const targetZ = (this.targetZoom || 22.8) * (this.aspectScale || 1.0);
        this.currentZoom += (targetZ - this.currentZoom) * 0.09;
        this.camera.position.z = this.currentZoom;

        this.deviceGroup.rotation.set(this.currentRot.rx, this.currentRot.ry, this.currentRot.rz, 'YXZ');

        // Gentle studio hover float when not locked flat
        const floatY = this.isFlat ? 0.12 : 0.18 + Math.sin(now / 1100) * 0.14;
        this.floatGroup.position.y = floatY;

        // Ground shadow breathes subtly with float height and yaw angle
        const yawSin = Math.sin(this.currentRot.ry);
        this.shadowMesh.position.x = yawSin * 0.35;
        this.shadowMesh.scale.set(
            1 - Math.abs(yawSin) * 0.32 - (floatY - 0.12) * 0.12,
            1 - (floatY - 0.12) * 0.10,
            1
        );
        this.shadowMesh.material.opacity = 0.96 - (floatY - 0.12) * 0.25;

        // Lever mechanical swing
        this.leverAngleCurrent += (this.leverAngleTarget - this.leverAngleCurrent) * 0.2;
        if (this.leverPivot) this.leverPivot.rotation.z = this.leverAngleCurrent;

        // Scroll wheel cylinder rotation
        this.wheelAngleCurrent += (this.wheelAngleTarget - this.wheelAngleCurrent) * 0.2;
        if (this.wheelPivot) this.wheelPivot.rotation.z = this.wheelAngleCurrent;

        // Thumb-disc tilt
        this.discTiltCurrent.x += (this.discTiltTarget.x - this.discTiltCurrent.x) * 0.25;
        this.discTiltCurrent.y += (this.discTiltTarget.y - this.discTiltCurrent.y) * 0.25;
        if (this.discPivot) {
            this.discPivot.rotation.x = this.discTiltCurrent.x;
            this.discPivot.rotation.y = this.discTiltCurrent.y;
        }

        // Physical button travel
        for (const [k, grp] of Object.entries(this.buttonMeshes)) {
            const isRear = k === 'L' || k === 'R';
            const baseZ = isRear ? this.backZ - 0.24 : this.frontZ + 0.005;
            const travel = isRear ? 0.06 : -0.055;
            const targetZPos = baseZ + (this.buttonPress[k] || 0) * travel;
            grp.position.z += (targetZPos - grp.position.z) * 0.35;
        }

        // Turbo pulse on status LED
        if (this.leverPos === 2 && this.statusLedMat) {
            const p = 0.5 + 0.5 * Math.sin(now / 120);
            this.statusLedMat.emissiveIntensity = 0.65 + p * 1.15;
            if (this.statusLedHalo) this.statusLedHalo.material.opacity = 0.22 + p * 0.62;
        }

        this.renderer.render(this.scene, this.camera);
    }
}

/**
 * Remaps ShapeGeometry vertex UVs into clean [0, 1] x [0, 1] range centered on shape origin
 */
function normalizeShapeUVs(geo, width, height) {
    const pos = geo.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
        uvs[i * 2] = pos.getX(i) / width + 0.5;
        uvs[i * 2 + 1] = pos.getY(i) / height + 0.5;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}
