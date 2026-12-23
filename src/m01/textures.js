import * as THREE from '../../vendor/three.module.min.js';

function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
}

// Fast deterministic PRNG so PBR grain is repeatable and crisp
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Tileable bead-blasted anodized dark aluminum PBR maps (albedo + bump + roughness)
 */
export function createAnodizedAluminumMaps(anisotropy = 8) {
    const size = 512;
    const rand = mulberry32(40119);

    const bumpCanvas = makeCanvas(size, size);
    const bCtx = bumpCanvas.getContext('2d');
    const bImg = bCtx.createImageData(size, size);

    const roughCanvas = makeCanvas(size, size);
    const rCtx = roughCanvas.getContext('2d');
    const rImg = rCtx.createImageData(size, size);

    const colorCanvas = makeCanvas(size, size);
    const cCtx = colorCanvas.getContext('2d');
    const cImg = cCtx.createImageData(size, size);

    for (let i = 0; i < size * size; i++) {
        const n1 = rand();
        const n2 = rand();
        const grain = (n1 + n2) * 0.5; // bell-curved bead blast
        const fine = (rand() - 0.5) * 18;

        const bv = Math.max(0, Math.min(255, Math.round(112 + grain * 42 + fine)));
        const rv = Math.max(0, Math.min(255, Math.round(92 + grain * 30 + fine * 0.4))); // satin ~0.36-0.48
        const cv = Math.max(0, Math.min(255, Math.round(62 + grain * 13 + fine * 0.18)));

        const idx = i * 4;
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;

        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
        rImg.data[idx + 3] = 255;

        cImg.data[idx] = cv;
        cImg.data[idx + 1] = cv + 1;
        cImg.data[idx + 2] = cv + 4;
        cImg.data[idx + 3] = 255;
    }

    bCtx.putImageData(bImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    cCtx.putImageData(cImg, 0, 0);

    const setup = (canvas, isColor = false) => {
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(3.5, 3.5);
        tex.anisotropy = anisotropy;
        if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    };

    return {
        map: setup(colorCanvas, true),
        bumpMap: setup(bumpCanvas, false),
        roughnessMap: setup(roughCanvas, false)
    };
}

/**
 * Machined stainless/aluminum diamond knurling PBR maps for the scroll wheel cylinder
 */
export function createDiamondKnurlMaps(anisotropy = 8) {
    const w = 1024;
    const h = 256;

    const colorCanvas = makeCanvas(w, h);
    const cCtx = colorCanvas.getContext('2d');
    const cImg = cCtx.createImageData(w, h);

    const bumpCanvas = makeCanvas(w, h);
    const bCtx = bumpCanvas.getContext('2d');
    const bImg = bCtx.createImageData(w, h);

    const roughCanvas = makeCanvas(w, h);
    const rCtx = roughCanvas.getContext('2d');
    const rImg = rCtx.createImageData(w, h);

    // Match cylinder circumference-to-width ratio (~13:1) so diamonds are true crisp 45° squares
    const freqX = 104;
    const freqY = 8;
    const rand = mulberry32(9902);

    for (let y = 0; y < h; y++) {
        const v = y / h;
        // Soft chamfer fade at wheel outer edges
        const edgeFade = Math.min(1, Math.min(v / 0.08, (1 - v) / 0.08));
        for (let x = 0; x < w; x++) {
            const u = x / w;
            const d1 = Math.abs(Math.sin((u * freqX + v * freqY) * Math.PI));
            const d2 = Math.abs(Math.sin((u * freqX - v * freqY) * Math.PI));
            // Sharp pyramid facets with subtle flattened crest
            const pyramid = Math.min(1, Math.pow(Math.min(d1, d2), 0.72) * 1.18);
            const hVal = pyramid * edgeFade;
            const micro = (rand() - 0.5) * 0.04;

            const shade = Math.max(0, Math.min(255, Math.round((0.26 + hVal * 0.62 + micro) * 255)));
            const bump = Math.max(0, Math.min(255, Math.round((hVal + micro) * 255)));
            const rough = Math.max(0, Math.min(255, Math.round((0.52 - hVal * 0.24 + micro) * 255)));

            const idx = (y * w + x) * 4;
            cImg.data[idx] = shade;
            cImg.data[idx + 1] = Math.min(255, shade + 2);
            cImg.data[idx + 2] = Math.min(255, shade + 5);
            cImg.data[idx + 3] = 255;

            bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bump;
            bImg.data[idx + 3] = 255;

            rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
            rImg.data[idx + 3] = 255;
        }
    }

    cCtx.putImageData(cImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const wrap = (canvas, isColor = false) => {
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.anisotropy = anisotropy;
        if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    };

    return {
        map: wrap(colorCanvas, true),
        bumpMap: wrap(bumpCanvas, false),
        roughnessMap: wrap(roughCanvas, false)
    };
}

/**
 * Spun concentric lathe-turned brushed aluminum maps for the concave thumb-disc
 */
export function createSpunAluminumMaps(anisotropy = 8) {
    const size = 512;
    const cx = size / 2;
    const cy = size / 2;
    const rand = mulberry32(7731);

    const colorCanvas = makeCanvas(size, size);
    const cCtx = colorCanvas.getContext('2d');
    const cImg = cCtx.createImageData(size, size);

    const bumpCanvas = makeCanvas(size, size);
    const bCtx = bumpCanvas.getContext('2d');
    const bImg = bCtx.createImageData(size, size);

    const roughCanvas = makeCanvas(size, size);
    const rCtx = roughCanvas.getContext('2d');
    const rImg = rCtx.createImageData(size, size);

    // Precompute concentric lathe ring heights
    const maxR = Math.ceil(Math.hypot(cx, cy)) + 2;
    const ringProfile = new Float32Array(maxR);
    for (let r = 0; r < maxR; r++) {
        ringProfile[r] =
            Math.sin(r * 1.45) * 0.25 +
            Math.sin(r * 3.1) * 0.14 +
            (rand() - 0.5) * 0.45;
    }

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const dx = x - cx;
            const dy = y - cy;
            const dist = Math.hypot(dx, dy);
            const rIdx = Math.min(maxR - 1, Math.floor(dist));
            const rFrac = dist - rIdx;
            const ring = ringProfile[rIdx] * (1 - rFrac) + ringProfile[Math.min(maxR - 1, rIdx + 1)] * rFrac;

            // Classic machined radial anisotropic butterfly reflection
            const angle = Math.atan2(dy, dx);
            const aniso = Math.pow(Math.abs(Math.cos(angle * 2 + 0.55)), 1.65);
            const normDist = Math.min(1, dist / (size * 0.48));
            const rim = normDist > 0.88 ? (normDist - 0.88) / 0.12 : 0;

            const base = 0.66 + aniso * 0.24 + ring * 0.045 - rim * 0.14;
            const cv = Math.max(0, Math.min(255, Math.round(base * 255)));
            const bv = Math.max(0, Math.min(255, Math.round((0.5 + ring * 0.38) * 255)));
            const rv = Math.max(0, Math.min(255, Math.round((0.28 + (1 - aniso) * 0.16 + Math.abs(ring) * 0.08) * 255)));

            const idx = (y * size + x) * 4;
            cImg.data[idx] = cv;
            cImg.data[idx + 1] = Math.min(255, cv + 2);
            cImg.data[idx + 2] = Math.min(255, cv + 5);
            cImg.data[idx + 3] = 255;

            bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
            bImg.data[idx + 3] = 255;

            rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
            rImg.data[idx + 3] = 255;
        }
    }

    cCtx.putImageData(cImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const makeTex = (canvas, isColor = false) => {
        const tex = new THREE.CanvasTexture(canvas);
        tex.anisotropy = anisotropy;
        if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    };

    return {
        map: makeTex(colorCanvas, true),
        bumpMap: makeTex(bumpCanvas, false),
        roughnessMap: makeTex(roughCanvas, false)
    };
}

/**
 * Drilled concentric speaker grille hole array (alpha + bump so it sits seamlessly on shell)
 */
export function createSpeakerGrilleTexture(anisotropy = 8) {
    const size = 512;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    const b = makeCanvas(size, size);
    const bCtx = b.getContext('2d');
    bCtx.fillStyle = '#c8c8c8';
    bCtx.fillRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const rings = [
        { r: 0, count: 1, hr: 11.5 },
        { r: 42, count: 6, hr: 11.2 },
        { r: 84, count: 12, hr: 10.6 },
        { r: 126, count: 18, hr: 9.8 },
        { r: 168, count: 24, hr: 8.8 },
        { r: 210, count: 30, hr: 7.4 }
    ];

    for (const ring of rings) {
        for (let i = 0; i < ring.count; i++) {
            const a = (i / ring.count) * Math.PI * 2;
            const x = cx + Math.cos(a) * ring.r;
            const y = cy + Math.sin(a) * ring.r;

            // Subtle chamfered rim around each drilled hole
            const rimGrad = ctx.createRadialGradient(x, y, ring.hr * 0.85, x, y, ring.hr * 1.32);
            rimGrad.addColorStop(0, 'rgba(6, 7, 9, 1)');
            rimGrad.addColorStop(0.6, 'rgba(18, 20, 24, 0.72)');
            rimGrad.addColorStop(1, 'rgba(18, 20, 24, 0)');
            ctx.fillStyle = rimGrad;
            ctx.beginPath();
            ctx.arc(x, y, ring.hr * 1.32, 0, Math.PI * 2);
            ctx.fill();

            // Deep dark bore
            ctx.fillStyle = '#050608';
            ctx.beginPath();
            ctx.arc(x, y, ring.hr, 0, Math.PI * 2);
            ctx.fill();

            // Matching recessed bump hole
            bCtx.fillStyle = '#000000';
            bCtx.beginPath();
            bCtx.arc(x, y, ring.hr * 1.05, 0, Math.PI * 2);
            bCtx.fill();
        }
    }

    const map = new THREE.CanvasTexture(c);
    map.anisotropy = anisotropy;
    map.colorSpace = THREE.SRGBColorSpace;
    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.anisotropy = anisotropy;

    return { map, bumpMap };
}

/**
 * Crisp white pad-printed legend texture for domed matte X / Y / A / B button caps
 */
export function createButtonLegendTexture(label, anisotropy = 8) {
    const size = 256;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(232, 235, 240, 0.86)';
    ctx.font = '500 108px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, size / 2, size / 2 + 4);

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = anisotropy;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Crisp laser-etched decal texture for front brand mark or rear regulatory block
 */
export function createEtchedTextTexture(lines, width = 1024, height = 160, anisotropy = 8) {
    const c = makeCanvas(width, height);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(222, 226, 232, 0.62)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    lines.forEach(line => {
        ctx.font = line.font;
        ctx.fillStyle = line.color || 'rgba(222, 226, 232, 0.62)';
        if (line.letterSpacing && 'letterSpacing' in ctx) {
            ctx.letterSpacing = line.letterSpacing;
        }
        ctx.fillText(line.text, width / 2, line.y);
    });

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = anisotropy;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Soft studio ground shadow radial decal
 */
export function createSoftShadowTexture() {
    const size = 512;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 18, size / 2, size / 2, size * 0.46);
    g.addColorStop(0, 'rgba(18, 16, 13, 0.48)');
    g.addColorStop(0.38, 'rgba(18, 16, 13, 0.25)');
    g.addColorStop(0.72, 'rgba(18, 16, 13, 0.07)');
    g.addColorStop(1, 'rgba(18, 16, 13, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(c);
    return tex;
}

/**
 * Soft additive glow halo sprite for LEDs
 */
export function createGlowTexture(inner = 'rgba(255, 42, 32, 0.85)', mid = 'rgba(255, 24, 16, 0.28)') {
    const size = 128;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size * 0.48);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, mid);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Crisp laser-etched rear lower grip block (title + CE / FC / Recycle / WEEE icons + serial)
 */
export function createRearComplianceTexture(anisotropy = 8) {
    const w = 1024;
    const h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(226, 229, 234, 0.62)';
    ctx.strokeStyle = 'rgba(226, 229, 234, 0.56)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '500 32px "Inter", system-ui, sans-serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
    ctx.fillText('PIXELDECK M-01 // DESIGNED BY PIXELDECK', w / 2, 74);

    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.font = '700 30px "Inter", system-ui, sans-serif';
    ctx.fillText('CE   FC', w / 2 - 44, 134);

    // Subtle recycling triangle mark
    ctx.save();
    ctx.translate(w / 2 + 48, 134);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(13, 10);
    ctx.lineTo(-13, 10);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Small crossed-bin WEEE mark
    ctx.save();
    ctx.translate(w / 2 + 92, 134);
    ctx.lineWidth = 2.6;
    ctx.strokeRect(-9, -11, 18, 22);
    ctx.beginPath();
    ctx.moveTo(-13, -13);
    ctx.lineTo(13, 13);
    ctx.moveTo(13, -13);
    ctx.lineTo(-13, 13);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(210, 214, 222, 0.44)';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
    ctx.fillText('2026-M01-S0UM1K', w / 2, 188);

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = anisotropy;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Rear MAG-ROM bay door graphic
 */
export function createMagRomTexture(label = 'M-01 OS', anisotropy = 8) {
    const w = 512;
    const h = 480;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'rgba(232, 236, 244, 0.56)';
    ctx.font = '600 28px "JetBrains Mono", monospace';
    ctx.fillText('MAG-ROM', w / 2, 162);

    ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
    ctx.font = '700 48px "DotGothic16", "JetBrains Mono", monospace';
    ctx.fillText(label, w / 2, 240);

    ctx.fillStyle = 'rgba(255, 108, 98, 0.9)';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText('TAP TO SWAP', w / 2, 316);

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = anisotropy;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}
