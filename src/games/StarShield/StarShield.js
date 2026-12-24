const DARK = '#1a2405';
const LIGHT = '#8b9d2e';

const MAX_INTERCEPTORS = 3;
const CITY_COUNT = 6;
const WAVE_LULL_FRAMES = 120; // 2s at 60Hz fixed timestep
const KILL_SCORE = 25;
const CITY_BONUS = 100;

export class StarShield {
    constructor(width, height, audioManager) {
        this.width = width;
        this.height = height;
        this.audio = audioManager;

        this.hudTop = 14;
        this.groundY = height - 16;
        this.marginX = 8;
        this.minCrossY = this.hudTop + 8;
        this.maxCrossY = this.groundY - 12;

        this.cities = [];
        this.initCities();

        this.crosshair = {
            x: Math.floor(width / 2),
            y: Math.floor((this.minCrossY + this.maxCrossY) / 2),
            speedX: 4,
            stepY: 6
        };

        this.held = { LEFT: false, RIGHT: false };
        this.interceptors = [];
        this.enemies = [];
        this.explosions = [];

        this.score = 0;
        this.wave = 1;
        this.spawnQueue = 0;
        this.spawnTimer = 0;
        this.lullTimer = 0;
        this.waveBanner = '';
        this.isGameOver = false;
        this.isVictory = false;

        this.startWave(1);
    }

    initCities() {
        this.cities = [];
        const usable = this.width - 48;
        const step = usable / (CITY_COUNT - 1);
        for (let i = 0; i < CITY_COUNT; i++) {
            this.cities.push({
                x: Math.round(24 + i * step),
                y: this.groundY,
                alive: true
            });
        }
    }

    startWave(waveNum) {
        this.wave = waveNum;
        this.spawnQueue = 6 + waveNum * 3;
        this.spawnTimer = 28;
        this.lullTimer = 0;
        this.waveBanner = '';
    }

    getSpawnInterval() {
        return Math.max(22, 68 - this.wave * 6);
    }

    getEnemySpeed() {
        return Math.min(2.2, 0.95 + (this.wave - 1) * 0.16);
    }

    getAliveCities() {
        return this.cities.filter(c => c.alive);
    }

    findNearestCity(tx) {
        let best = null;
        let bestDist = Infinity;
        for (const c of this.cities) {
            if (!c.alive) continue;
            const d = Math.abs(c.x - tx);
            if (d < bestDist) {
                bestDist = d;
                best = c;
            }
        }
        return best;
    }

    setHeld(action, isHeld) {
        if (action !== 'LEFT' && action !== 'RIGHT') return;
        const next = Boolean(isHeld);
        if (next && !this.held[action]) {
            this.moveCrosshair(action);
        }
        this.held[action] = next;
    }

    moveCrosshair(action) {
        if (this.isGameOver) return;
        const maxX = this.width - this.marginX;
        if (action === 'LEFT') {
            this.crosshair.x = Math.max(this.marginX, this.crosshair.x - this.crosshair.speedX);
        } else if (action === 'RIGHT') {
            this.crosshair.x = Math.min(maxX, this.crosshair.x + this.crosshair.speedX);
        } else if (action === 'UP') {
            this.crosshair.y = Math.max(this.minCrossY, this.crosshair.y - this.crosshair.stepY);
        } else if (action === 'DOWN') {
            this.crosshair.y = Math.min(this.maxCrossY, this.crosshair.y + this.crosshair.stepY);
        }
    }

    fireInterceptor() {
        if (this.isGameOver) return false;
        if (this.interceptors.length >= MAX_INTERCEPTORS) return false;
        const silo = this.findNearestCity(this.crosshair.x);
        if (!silo) return false;

        const startX = silo.x;
        const startY = this.groundY - 6;
        const targetX = this.crosshair.x;
        const targetY = this.crosshair.y;
        const dx = targetX - startX;
        const dy = targetY - startY;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const speed = 6;

        this.interceptors.push({
            startX,
            startY,
            x: startX,
            y: startY,
            targetX,
            targetY,
            vx: (dx / dist) * speed,
            vy: (dy / dist) * speed,
            speed
        });
        this.audio.playSFX('select');
        return true;
    }

    spawnExplosion(x, y, maxRadius = 18, duration = 40) {
        this.explosions.push({
            x,
            y,
            radius: 2,
            maxRadius,
            age: 0,
            duration
        });
    }

    spawnEnemyMissile() {
        const alive = this.getAliveCities();
        if (alive.length === 0) return false;
        const target = alive[Math.floor(Math.random() * alive.length)];
        const startX = 16 + Math.random() * (this.width - 32);
        const startY = this.hudTop + 2;
        const endX = target.x;
        const endY = this.groundY - 2;
        const dx = endX - startX;
        const dy = endY - startY;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const speed = this.getEnemySpeed();

        this.enemies.push({
            startX,
            startY,
            x: startX,
            y: startY,
            targetX: endX,
            targetY: endY,
            targetCity: target,
            vx: (dx / dist) * speed,
            vy: (dy / dist) * speed,
            speed,
            alive: true
        });
        return true;
    }

    destroyCity(city) {
        if (!city || !city.alive) return;
        city.alive = false;
        this.spawnExplosion(city.x, this.groundY - 4, 20, 32);
        this.audio.playSFX('back');
        if (this.getAliveCities().length === 0) {
            this.isGameOver = true;
            this.isVictory = false;
        }
    }

    handleInput(action) {
        if (this.isGameOver) return;
        if (action === 'LEFT' || action === 'RIGHT' || action === 'UP' || action === 'DOWN') {
            this.moveCrosshair(action);
        } else if (action === 'A') {
            this.fireInterceptor();
        }
    }

    update() {
        if (this.isGameOver) return;

        if (this.held.LEFT) this.moveCrosshair('LEFT');
        if (this.held.RIGHT) this.moveCrosshair('RIGHT');

        // 1. Update interceptors & detonate on arrival
        for (let i = this.interceptors.length - 1; i >= 0; i--) {
            const m = this.interceptors[i];
            const distLeft = Math.hypot(m.targetX - m.x, m.targetY - m.y);
            if (distLeft <= m.speed) {
                this.spawnExplosion(m.targetX, m.targetY, 18, 40);
                this.interceptors.splice(i, 1);
                this.audio.playSFX('nav');
            } else {
                m.x += m.vx;
                m.y += m.vy;
            }
        }

        // 2. Update active explosions (expand then shrink)
        for (let i = this.explosions.length - 1; i >= 0; i--) {
            const e = this.explosions[i];
            e.age++;
            if (e.age >= e.duration) {
                this.explosions.splice(i, 1);
            } else {
                const half = e.duration / 2;
                const phase = e.age <= half ? e.age / half : (e.duration - e.age) / half;
                e.radius = Math.max(2, e.maxRadius * phase);
            }
        }

        // 3. Update enemy missiles & check blast chain reactions / city hits
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const em = this.enemies[i];
            if (!em.alive) {
                this.enemies.splice(i, 1);
                continue;
            }

            let blasted = false;
            for (const exp of this.explosions) {
                if (Math.hypot(em.x - exp.x, em.y - exp.y) <= exp.radius) {
                    em.alive = false;
                    this.score += KILL_SCORE;
                    this.spawnExplosion(em.x, em.y, 11, 24);
                    this.audio.playSFX('nav');
                    blasted = true;
                    break;
                }
            }
            if (blasted) {
                this.enemies.splice(i, 1);
                continue;
            }

            em.x += em.vx;
            em.y += em.vy;

            if (em.y >= em.targetY) {
                this.enemies.splice(i, 1);
                if (em.targetCity && em.targetCity.alive) {
                    this.destroyCity(em.targetCity);
                } else {
                    this.spawnExplosion(em.x, this.groundY - 2, 14, 26);
                }
            }
        }

        if (this.isGameOver) return;

        // 4. Wave spawning & 2s lull between waves
        if (this.lullTimer > 0) {
            this.lullTimer--;
            if (this.lullTimer === 0) {
                this.startWave(this.wave + 1);
            }
            return;
        }

        if (this.spawnQueue > 0) {
            this.spawnTimer--;
            if (this.spawnTimer <= 0) {
                this.spawnEnemyMissile();
                this.spawnQueue--;
                this.spawnTimer = this.getSpawnInterval();
            }
        } else if (this.enemies.length === 0) {
            const surviving = this.getAliveCities().length;
            const bonus = surviving * CITY_BONUS;
            this.score += bonus;
            this.waveBanner = `WAVE ${this.wave} CLEAR +${bonus}`;
            this.lullTimer = WAVE_LULL_FRAMES;
            this.audio.playSFX('select');
        }
    }

    drawCity(ctx, city) {
        const cx = city.x;
        const gy = city.y;
        ctx.fillStyle = DARK;

        if (!city.alive) {
            // Destroyed rubble mound
            ctx.fillRect(cx - 10, gy - 2, 20, 2);
            ctx.fillRect(cx - 7, gy - 4, 4, 2);
            ctx.fillRect(cx - 1, gy - 5, 3, 3);
            ctx.fillRect(cx + 4, gy - 3, 4, 1);
            return;
        }

        // Base plinth + chunky city/silo silhouette + center dome + antenna
        ctx.fillRect(cx - 11, gy - 3, 22, 3);
        ctx.fillRect(cx - 9, gy - 7, 5, 4);
        ctx.fillRect(cx + 4, gy - 6, 5, 3);
        ctx.fillRect(cx - 4, gy - 9, 8, 6);
        ctx.fillRect(cx - 3, gy - 11, 6, 2);
        ctx.fillRect(cx, gy - 13, 1, 2);
        // Tiny hollow window slits for monochrome texture
        ctx.fillStyle = LIGHT;
        ctx.fillRect(cx - 2, gy - 7, 1, 2);
        ctx.fillRect(cx + 1, gy - 7, 1, 2);
        ctx.fillStyle = DARK;
    }

    drawCrosshair(ctx) {
        const cx = Math.floor(this.crosshair.x);
        const cy = Math.floor(this.crosshair.y);
        ctx.fillStyle = DARK;
        ctx.fillRect(cx - 6, cy, 4, 1);
        ctx.fillRect(cx + 3, cy, 4, 1);
        ctx.fillRect(cx, cy - 6, 1, 4);
        ctx.fillRect(cx, cy + 3, 1, 4);
        ctx.fillRect(cx, cy, 1, 1);
    }

    render(ctx) {
        ctx.fillStyle = DARK;
        ctx.strokeStyle = DARK;
        ctx.textBaseline = 'top';
        ctx.font = 'bold 8px monospace';

        // Top HUD bar
        ctx.textAlign = 'left';
        ctx.fillText(`SCORE:${this.score}`, 8, 4);

        ctx.textAlign = 'center';
        ctx.fillText(`WAVE:${this.wave}`, this.width / 2, 4);

        const ready = MAX_INTERCEPTORS - this.interceptors.length;
        ctx.textAlign = 'right';
        ctx.fillText(`SHOTS:${ready}/${MAX_INTERCEPTORS}`, this.width - 8, 4);

        ctx.fillRect(6, this.hudTop, this.width - 12, 1);

        // Bottom HUD strip placeholder drawn after masking explosion bleed below ground
        // Enemy missile trails & heads
        ctx.lineWidth = 1;
        for (const em of this.enemies) {
            ctx.beginPath();
            ctx.moveTo(Math.floor(em.startX), Math.floor(em.startY));
            ctx.lineTo(Math.floor(em.x), Math.floor(em.y));
            ctx.stroke();
            ctx.fillRect(Math.floor(em.x) - 1, Math.floor(em.y) - 1, 3, 3);
        }

        // Interceptor trails, tips, and target markers
        for (const m of this.interceptors) {
            ctx.beginPath();
            ctx.moveTo(Math.floor(m.startX), Math.floor(m.startY));
            ctx.lineTo(Math.floor(m.x), Math.floor(m.y));
            ctx.stroke();
            ctx.fillRect(Math.floor(m.x) - 1, Math.floor(m.y) - 1, 2, 2);
            // Tiny target X
            const tx = Math.floor(m.targetX);
            const ty = Math.floor(m.targetY);
            ctx.fillRect(tx - 1, ty - 1, 1, 1);
            ctx.fillRect(tx + 1, ty - 1, 1, 1);
            ctx.fillRect(tx - 1, ty + 1, 1, 1);
            ctx.fillRect(tx + 1, ty + 1, 1, 1);
        }

        // Expanding / shrinking explosions (distinct monochrome ring + core)
        for (const e of this.explosions) {
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
            ctx.fillStyle = DARK;
            ctx.fill();
            if (e.radius > 4) {
                ctx.beginPath();
                ctx.arc(e.x, e.y, Math.max(1, e.radius - 3), 0, Math.PI * 2);
                ctx.strokeStyle = LIGHT;
                ctx.stroke();
                ctx.strokeStyle = DARK;
            }
        }

        // Mask any ground-impact blast below the ground horizon and redraw ground + HUD cleanly
        ctx.fillStyle = LIGHT;
        ctx.fillRect(0, this.groundY + 2, this.width, this.height - this.groundY - 2);
        ctx.fillStyle = DARK;
        ctx.fillRect(0, this.groundY, this.width, 2);
        for (const c of this.cities) this.drawCity(ctx, c);

        ctx.textAlign = 'left';
        ctx.fillText(`CITIES:${this.getAliveCities().length}/${CITY_COUNT}`, 8, this.height - 10);

        // Player aiming crosshair
        this.drawCrosshair(ctx);

        // Draw wave banner above explosions in a crisp framed badge
        if (this.waveBanner) {
            const bw = 148;
            const bh = 18;
            const bx = Math.floor((this.width - bw) / 2);
            const by = 48;
            ctx.fillStyle = DARK;
            ctx.fillRect(bx, by, bw, bh);
            ctx.fillStyle = LIGHT;
            ctx.textAlign = 'center';
            ctx.fillText(this.waveBanner, this.width / 2, by + 5);
        }
    }
}
