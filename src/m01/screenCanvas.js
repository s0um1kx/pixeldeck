import * as THREE from '../../vendor/three.module.min.js';

const GAME_W = 400;
const GAME_H = 160;

export const OLED_THEMES = {
    mono: {
        name: 'Mono OLED',
        short: 'OLED',
        bg: '#050608',
        fg: '#f6f7f9',
        dim: '#9297a5',
        accent: '#ff453a',
        rule: 'rgba(246, 247, 249, 0.34)',
        pixelGrid: 'rgba(0, 0, 0, 0.24)',
        gameInvert: true,
        tintRGB: [246, 247, 249]
    },
    olive: {
        name: 'Classic Olive',
        short: 'DMG',
        bg: '#8b9d2e',
        fg: '#152004',
        dim: '#33460e',
        accent: '#152004',
        rule: 'rgba(21, 32, 4, 0.42)',
        pixelGrid: 'rgba(21, 32, 4, 0.08)',
        gameInvert: false,
        tintRGB: [21, 32, 4]
    },
    amber: {
        name: 'Amber CRT',
        short: 'CRT',
        bg: '#100902',
        fg: '#ffbb47',
        dim: '#b37a1f',
        accent: '#ffe8b5',
        rule: 'rgba(255, 187, 71, 0.38)',
        pixelGrid: 'rgba(0, 0, 0, 0.28)',
        gameInvert: true,
        tintRGB: [255, 187, 71]
    },
    cyan: {
        name: 'Cyber Cyan',
        short: 'CYAN',
        bg: '#041218',
        fg: '#5af6ff',
        dim: '#389eb3',
        accent: '#ffffff',
        rule: 'rgba(90, 246, 255, 0.36)',
        pixelGrid: 'rgba(0, 0, 0, 0.28)',
        gameInvert: true,
        tintRGB: [90, 246, 255]
    }
};

/**
 * Renders the crisp live 1024x490 wide OLED screen (menus, info, settings, and live game canvas blit)
 */
export class OledScreenRenderer {
    constructor(anisotropy = 8) {
        this.width = 1024;
        this.height = 490;
        this.canvas = document.createElement('canvas');
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        this.ctx = this.canvas.getContext('2d');

        // Offscreen buffer for clean theme recoloring of the widescreen game canvas
        this.tintBuffer = document.createElement('canvas');
        this.tintBuffer.width = GAME_W;
        this.tintBuffer.height = GAME_H;
        this.tintCtx = this.tintBuffer.getContext('2d', { willReadFrequently: true });

        this.texture = new THREE.CanvasTexture(this.canvas);
        this.texture.anisotropy = anisotropy;
        this.texture.minFilter = THREE.LinearFilter;
        this.texture.magFilter = THREE.LinearFilter;
        this.texture.colorSpace = THREE.SRGBColorSpace;
    }

    drawRule(ctx, y, color) {
        ctx.fillStyle = color;
        ctx.fillRect(46, y, this.width - 140, 3);
        ctx.fillRect(this.width - 82, y, 14, 3);
        ctx.fillRect(this.width - 60, y, 14, 3);
    }

    render(snapshot) {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
        const t = OLED_THEMES[snapshot.theme] || OLED_THEMES.mono;

        if (snapshot.sleeping) {
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, w, h);
            this.texture.needsUpdate = true;
            return;
        }

        ctx.fillStyle = t.bg;
        ctx.fillRect(0, 0, w, h);

        const isPlaying = snapshot.view === 'game-active';

        // Header row
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = t.fg;
        ctx.font = isPlaying
            ? '400 32px "DotGothic16", "JetBrains Mono", monospace'
            : '400 38px "DotGothic16", "JetBrains Mono", monospace';
        ctx.fillText(snapshot.headerTitle, 46, isPlaying ? 34 : 50);

        // Right-aligned live status (Turbo 2X badge + clock + battery)
        ctx.textAlign = 'right';
        ctx.font = '500 20px "JetBrains Mono", monospace';
        ctx.fillStyle = t.dim;
        const statusStr = `${snapshot.clock}  ${snapshot.battery}`;
        ctx.fillText(statusStr, w - 46, isPlaying ? 34 : 50);

        if (snapshot.turbo) {
            const tw = ctx.measureText(statusStr).width;
            const bx = w - 46 - tw - 54;
            const by = isPlaying ? 21 : 37;
            ctx.strokeStyle = t.accent;
            ctx.lineWidth = 2;
            ctx.strokeRect(bx, by, 40, 26);
            ctx.fillStyle = t.accent;
            ctx.textAlign = 'center';
            ctx.font = '700 17px "JetBrains Mono", monospace';
            ctx.fillText('2X', bx + 20, by + 13.5);
        }

        this.drawRule(ctx, isPlaying ? 58 : 88, t.rule);

        if (isPlaying && snapshot.gameCanvas) {
            const vpX = 46;
            const vpW = w - 92;
            const vpY = 66;
            const vpH = h - vpY - 48;
            const scale = Math.min(vpW / GAME_W, vpH / GAME_H);
            const targetW = Math.round(GAME_W * scale);
            const targetH = Math.round(GAME_H * scale);
            const targetX = vpX + Math.round((vpW - targetW) / 2);
            const targetY = vpY + Math.round((vpH - targetH) / 2);

            ctx.imageSmoothingEnabled = false;
            if (!t.gameInvert) {
                ctx.drawImage(snapshot.gameCanvas, targetX, targetY, targetW, targetH);
            } else {
                // Convert olive #8b9d2e / #1a2405 pixel buffer crisply to pure OLED theme tones
                this.tintCtx.drawImage(snapshot.gameCanvas, 0, 0, GAME_W, GAME_H);
                const img = this.tintCtx.getImageData(0, 0, GAME_W, GAME_H);
                const d = img.data;
                const [fr, fg, fb] = t.tintRGB;
                const bgRgb = hexToRgb(t.bg);
                for (let i = 0; i < d.length; i += 4) {
                    const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
                    // Invert olive light->black, olive dark->theme fg with smooth crispness
                    const ink = Math.max(0, Math.min(1, (0.52 - lum) / 0.34));
                    d[i] = Math.round(bgRgb[0] + (fr - bgRgb[0]) * ink);
                    d[i + 1] = Math.round(bgRgb[1] + (fg - bgRgb[1]) * ink);
                    d[i + 2] = Math.round(bgRgb[2] + (fb - bgRgb[2]) * ink);
                    d[i + 3] = 255;
                }
                this.tintCtx.putImageData(img, 0, 0);
                ctx.drawImage(this.tintBuffer, targetX, targetY, targetW, targetH);
            }
            ctx.imageSmoothingEnabled = true;

            // Thin subtle frame around the widescreen game viewport
            ctx.strokeStyle = t.rule;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(targetX - 1, targetY - 1, targetW + 2, targetH + 2);
        } else if (snapshot.listItems && snapshot.listItems.length > 0) {
            const isHome = snapshot.view === 'main-menu';
            const startY = isHome ? 150 : 140;
            const rowH = isHome ? 66 : Math.min(58, Math.floor(280 / snapshot.listItems.length));
            ctx.textAlign = 'left';

            snapshot.listItems.forEach((item, i) => {
                const y = startY + i * rowH;
                const active = i === snapshot.activeIndex;
                if (active && !isHome) {
                    ctx.fillStyle = t.themeActiveBg || (snapshot.theme === 'olive' ? 'rgba(21,32,4,0.14)' : 'rgba(255,255,255,0.10)');
                    ctx.fillRect(42, y - rowH * 0.42, w - 84, rowH * 0.84);
                }
                ctx.fillStyle = active ? t.fg : t.dim;
                ctx.font = isHome
                    ? '400 44px "DotGothic16", "JetBrains Mono", monospace'
                    : '400 34px "DotGothic16", "JetBrains Mono", monospace';
                if (active && snapshot.theme !== 'olive') {
                    ctx.shadowColor = t.fg;
                    ctx.shadowBlur = 10;
                }
                const prefix = isHome ? '• ' : active ? '• ' : '  ';
                ctx.fillText(`${prefix}${item}`, 48, y);
                ctx.shadowBlur = 0;
            });
        } else if (snapshot.textLines && snapshot.textLines.length > 0) {
            ctx.textAlign = 'left';
            ctx.fillStyle = t.fg;
            const lineH = 34;
            const totalH = snapshot.textLines.length * lineH;
            const topY = Math.max(128, Math.round((h - 40 - totalH) / 2) + 22);
            snapshot.textLines.forEach((ln, i) => {
                ctx.font = i === 0
                    ? '700 24px "JetBrains Mono", monospace'
                    : '500 22px "JetBrains Mono", monospace';
                ctx.fillStyle = i === 0 ? t.fg : ln.startsWith('http') || ln.startsWith('./') || ln.includes('@') ? t.accent : t.fg;
                ctx.fillText(ln, 56, topY + i * lineH);
            });
        }

        // Bottom rule + key hints
        this.drawRule(ctx, isPlaying ? h - 42 : h - 54, t.rule);
        ctx.font = '500 18px "JetBrains Mono", monospace';
        ctx.fillStyle = t.dim;
        ctx.textAlign = 'left';
        ctx.fillText(snapshot.footerLeft, 46, isPlaying ? h - 22 : h - 28);
        ctx.textAlign = 'right';
        ctx.fillText(snapshot.footerRight, w - 46, isPlaying ? h - 22 : h - 28);

        // Subtle OLED pixel matrix texture
        ctx.fillStyle = t.pixelGrid;
        for (let y = 0; y < h; y += 6) {
            ctx.fillRect(0, y, w, 1.2);
        }

        this.texture.needsUpdate = true;
    }

    /**
     * Hit-test a UV coordinate (0..1) on the OLED screen to click menu rows directly
     */
    hitTestMenuRow(uv, snapshot) {
        if (!snapshot.listItems || snapshot.listItems.length === 0) return -1;
        const py = (1 - uv.y) * this.height;
        const isHome = snapshot.view === 'main-menu';
        const startY = isHome ? 150 : 140;
        const rowH = isHome ? 66 : Math.min(58, Math.floor(280 / snapshot.listItems.length));
        const idx = Math.floor((py - (startY - rowH / 2)) / rowH);
        if (idx >= 0 && idx < snapshot.listItems.length) return idx;
        return -1;
    }
}

/**
 * Crisp 512x200 dot-matrix mascot OLED renderer (matches pill display in reference photos)
 */
export class MascotPillRenderer {
    constructor(anisotropy = 8) {
        this.width = 512;
        this.height = 200;
        this.canvas = document.createElement('canvas');
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        this.ctx = this.canvas.getContext('2d');

        this.texture = new THREE.CanvasTexture(this.canvas);
        this.texture.anisotropy = anisotropy;
        this.texture.minFilter = THREE.LinearFilter;
        this.texture.magFilter = THREE.LinearFilter;
        this.texture.colorSpace = THREE.SRGBColorSpace;
    }

    dot(x, y, r, color) {
        this.ctx.fillStyle = color;
        this.ctx.beginPath();
        this.ctx.arc(x, y, r, 0, Math.PI * 2);
        this.ctx.fill();
    }

    render(now, mood) {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
        if (mood.sleeping) {
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, w, h);
            this.texture.needsUpdate = true;
            return;
        }

        ctx.fillStyle = '#040507';
        ctx.fillRect(0, 0, w, h);

        const isSleeping = false;
        const isHappy = !isSleeping && mood.happy;
        const isBlink = !isSleeping && (mood.blink || (now % 4200) > 4060);
        const isGame = !isSleeping && mood.game;
        const isTurbo = !isSleeping && mood.turbo;

        const lit = isSleeping ? 'rgba(235, 238, 244, 0.20)' : '#f8f9fb';
        const glowColor = isSleeping
            ? 'transparent'
            : isTurbo
              ? 'rgba(255, 130, 118, 0.72)'
              : 'rgba(255, 255, 255, 0.6)';

        ctx.shadowColor = glowColor;
        ctx.shadowBlur = isSleeping ? 0 : isTurbo ? 18 : 12;

        const cx = w / 2;
        const cy = h / 2 + (isGame ? Math.sin(now / 190) * 3 : 0);
        const r = 6.2;

        // Curved outer dot-matrix brackets matching reference photos
        const angles = [-1.02, -0.7, -0.36, 0, 0.36, 0.7, 1.02];
        for (const a of angles) {
            const bx = Math.cos(a) * 144;
            const by = Math.sin(a) * 66;
            this.dot(cx - bx, cy + by, r * 0.94, lit);
            this.dot(cx + bx, cy + by, r * 0.94, lit);
        }

        // Signature 3x2 / 3x3 pixel-grid square eyes
        for (const ox of [-62, 62]) {
            const ex = cx + ox;
            if (isSleeping || isBlink) {
                for (let c = -1; c <= 1; c++) {
                    this.dot(ex + c * 17, cy - 8, r, lit);
                }
            } else if (isHappy) {
                this.dot(ex - 17, cy - 4, r, lit);
                this.dot(ex, cy - 22, r, lit);
                this.dot(ex + 17, cy - 4, r, lit);
            } else if (isGame) {
                for (let c = -1; c <= 1; c++) {
                    this.dot(ex + c * 16.5, cy - 18, r * 1.05, lit);
                    this.dot(ex + c * 16.5, cy - 2, r * 1.05, lit);
                }
            } else {
                for (let row = 0; row < 2; row++) {
                    for (let c = -1; c <= 1; c++) {
                        this.dot(ex + c * 16, cy - 22 + row * 16, r * 0.96, lit);
                    }
                }
            }
        }

        // Mouth bar
        const my = cy + 38;
        if (isHappy) {
            this.dot(cx - 24, my - 7, r * 0.9, lit);
            this.dot(cx - 8, my + 2, r * 0.9, lit);
            this.dot(cx + 8, my + 2, r * 0.9, lit);
            this.dot(cx + 24, my - 7, r * 0.9, lit);
        } else if (isTurbo) {
            for (let c = -2; c <= 2; c++) {
                this.dot(cx + c * 15, my - (c % 2 === 0 ? 3 : -5), r * 0.9, lit);
            }
        } else {
            for (let c = -2; c <= 2; c++) {
                this.dot(cx + c * 15, my, r * 0.88, lit);
            }
        }

        ctx.shadowBlur = 0;
        this.texture.needsUpdate = true;
    }
}

function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}
