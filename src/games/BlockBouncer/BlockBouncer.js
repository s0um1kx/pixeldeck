const DARK = '#1a2405';
const LIGHT = '#8b9d2e';

const ROW_SCORES = [50, 40, 30, 20, 10];
const BASE_VX = 2;
const BASE_VY = -3;
const MAX_SPEED_SCALE = 1.8;
const PADDLE_STEP_VX = [-2, -1, 1, 2];

export class BlockBouncer {
    constructor(width, height, audioManager) {
        this.width = width;
        this.height = height;
        this.audio = audioManager;

        this.margin = 8;
        this.hudBottom = 14;
        this.wallTop = this.hudBottom + 1;

        this.paddle = {
            w: 36,
            h: 4,
            x: Math.floor((width - 36) / 2),
            y: height - 14,
            speed: 3
        };

        this.ball = {
            size: 4,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            launched: false
        };

        this.held = { LEFT: false, RIGHT: false };
        this.particles = [];
        this.bricks = [];

        this.brickRows = 5;
        this.brickCols = 12;
        this.brickGap = 3;
        this.brickH = 7;
        this.brickStartY = 24;

        this.score = 0;
        this.lives = 3;
        this.level = 1;
        this.speedScale = 1;
        this.launchDir = 1;
        this.isGameOver = false;
        this.isVictory = false;

        this.initBricks();
        this.resetBall();
    }

    initBricks() {
        this.bricks = [];
        const usableW = this.width - this.margin * 2;
        const brickW = Math.max(8, Math.floor((usableW - (this.brickCols - 1) * this.brickGap) / this.brickCols));
        const totalW = this.brickCols * brickW + (this.brickCols - 1) * this.brickGap;
        const startX = Math.floor((this.width - totalW) / 2);

        for (let r = 0; r < this.brickRows; r++) {
            const pts = ROW_SCORES[r] ?? 10;
            for (let c = 0; c < this.brickCols; c++) {
                this.bricks.push({
                    x: startX + c * (brickW + this.brickGap),
                    y: this.brickStartY + r * (this.brickH + this.brickGap),
                    w: brickW,
                    h: this.brickH,
                    row: r,
                    points: pts,
                    alive: true
                });
            }
        }
    }

    resetBall() {
        this.ball.launched = false;
        this.ball.vx = 0;
        this.ball.vy = 0;
        this.syncBallToPaddle();
    }

    syncBallToPaddle() {
        this.ball.x = this.paddle.x + Math.floor((this.paddle.w - this.ball.size) / 2);
        this.ball.y = this.paddle.y - this.ball.size;
    }

    spawnBurst(cx, cy) {
        for (let i = 0; i < 6; i++) {
            const angle = (Math.PI * 2 * i) / 6 + Math.random() * 0.4;
            const spd = 0.8 + Math.random() * 1.4;
            this.particles.push({
                x: cx,
                y: cy,
                vx: Math.cos(angle) * spd,
                vy: Math.sin(angle) * spd,
                life: 10
            });
        }
    }

    setHeld(action, isHeld) {
        if (action !== 'LEFT' && action !== 'RIGHT') return;
        const next = Boolean(isHeld);
        if (next && !this.held[action]) {
            this.movePaddle(action);
        }
        this.held[action] = next;
    }

    movePaddle(action) {
        if (this.isGameOver) return;
        const maxX = this.width - this.margin - this.paddle.w;
        if (action === 'LEFT') {
            this.paddle.x = Math.max(this.margin, this.paddle.x - this.paddle.speed);
        } else if (action === 'RIGHT') {
            this.paddle.x = Math.min(maxX, this.paddle.x + this.paddle.speed);
        }
        if (!this.ball.launched) {
            this.syncBallToPaddle();
        }
    }

    handleInput(action) {
        if (this.isGameOver) return;
        if (action === 'LEFT' || action === 'RIGHT') {
            this.movePaddle(action);
        } else if (action === 'A' && !this.ball.launched) {
            this.ball.launched = true;
            this.ball.vx = this.launchDir * BASE_VX * this.speedScale;
            this.ball.vy = BASE_VY * this.speedScale;
            this.launchDir *= -1;
            this.audio.playSFX('select');
        }
    }

    stepBall(stepX, stepY) {
        const b = this.ball;
        const prevY = b.y;
        b.x += stepX;
        b.y += stepY;

        // Left / right walls
        const rightWall = this.width - this.margin - b.size;
        if (b.x <= this.margin) {
            b.x = this.margin;
            b.vx = Math.abs(b.vx);
            this.audio.playSFX('nav');
        } else if (b.x >= rightWall) {
            b.x = rightWall;
            b.vx = -Math.abs(b.vx);
            this.audio.playSFX('nav');
        }

        // Top ceiling under HUD
        if (b.y <= this.wallTop) {
            b.y = this.wallTop;
            b.vy = Math.abs(b.vy);
            this.audio.playSFX('nav');
        }

        // Bottom miss
        if (b.y > this.height) {
            this.lives--;
            this.audio.playSFX('back');
            if (this.lives <= 0) {
                this.lives = 0;
                this.isGameOver = true;
            } else {
                this.resetBall();
            }
            return true;
        }

        // Paddle collision (top aim + side deflection)
        const p = this.paddle;
        if (
            b.x + b.size > p.x &&
            b.x < p.x + p.w &&
            b.y + b.size >= p.y &&
            b.y < p.y + p.h
        ) {
            if (b.vy > 0 && prevY + b.size <= p.y + 3) {
                b.y = p.y - b.size;
                const hitCenter = (b.x + b.size / 2) - (p.x + p.w / 2);
                const norm = Math.max(-1, Math.min(1, hitCenter / (p.w / 2)));
                // Map hit offset into 4 non-zero stepped angles: -2, -1, 1, 2
                const bucket = norm < -0.5 ? 0 : norm < 0 ? 1 : norm < 0.5 ? 2 : 3;
                b.vx = PADDLE_STEP_VX[bucket] * this.speedScale;
                b.vy = BASE_VY * this.speedScale;
                this.audio.playSFX('nav');
            } else {
                // Side hit: push out horizontally and flip vx
                if (b.x + b.size / 2 < p.x + p.w / 2) {
                    b.x = p.x - b.size;
                    b.vx = -Math.abs(b.vx || BASE_VX * this.speedScale);
                } else {
                    b.x = p.x + p.w;
                    b.vx = Math.abs(b.vx || BASE_VX * this.speedScale);
                }
                this.audio.playSFX('nav');
            }
        }

        // Brick collisions (max 1 brick per substep)
        for (let i = 0; i < this.bricks.length; i++) {
            const br = this.bricks[i];
            if (!br.alive) continue;
            if (
                b.x + b.size > br.x &&
                b.x < br.x + br.w &&
                b.y + b.size > br.y &&
                b.y < br.y + br.h
            ) {
                br.alive = false;
                this.score += br.points;
                this.spawnBurst(br.x + br.w / 2, br.y + br.h / 2);
                this.audio.playSFX('select');

                const overlapX = Math.min(b.x + b.size - br.x, br.x + br.w - b.x);
                const overlapY = Math.min(b.y + b.size - br.y, br.y + br.h - b.y);
                if (overlapX < overlapY) {
                    b.vx = -b.vx;
                } else {
                    b.vy = -b.vy;
                }
                break;
            }
        }

        // Prevent vertical or horizontal lock
        if (Math.abs(b.vx) < 0.4) {
            b.vx = (b.vx >= 0 ? 1 : -1) * 1 * this.speedScale;
        }
        if (Math.abs(b.vy) < 0.5) {
            b.vy = (b.vy >= 0 ? 1 : -1) * 1 * this.speedScale;
        }

        return false;
    }

    update() {
        if (this.isGameOver) return;

        if (this.held.LEFT) this.movePaddle('LEFT');
        if (this.held.RIGHT) this.movePaddle('RIGHT');

        // Particle burst update
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const pt = this.particles[i];
            pt.x += pt.vx;
            pt.y += pt.vy;
            pt.life--;
            if (pt.life <= 0) this.particles.splice(i, 1);
        }

        if (!this.ball.launched) {
            this.syncBallToPaddle();
            return;
        }

        // 2 substeps per frame to prevent high-speed tunneling
        const substeps = 2;
        const sx = this.ball.vx / substeps;
        const sy = this.ball.vy / substeps;
        for (let s = 0; s < substeps; s++) {
            const missed = this.stepBall(sx, sy);
            if (missed) break;
        }

        if (!this.isGameOver && this.bricks.every(br => !br.alive)) {
            this.level++;
            this.speedScale = Math.min(MAX_SPEED_SCALE, 1 + (this.level - 1) * 0.1);
            this.initBricks();
            this.resetBall();
            this.audio.playSFX('select');
        }
    }

    drawBrick(ctx, br) {
        const { x, y, w, h, row } = br;
        ctx.fillStyle = DARK;
        ctx.strokeStyle = DARK;
        ctx.lineWidth = 1;

        if (row === 0) {
            // Solid block with inner corner glint
            ctx.fillRect(x, y, w, h);
            ctx.fillStyle = LIGHT;
            ctx.fillRect(x + 2, y + 2, 2, 1);
        } else if (row === 1) {
            // Vertical stripes
            ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
            for (let sx = x + 3; sx < x + w - 2; sx += 3) {
                ctx.fillRect(sx, y + 1, 2, h - 2);
            }
        } else if (row === 2) {
            // Horizontal stripes
            ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
            ctx.fillRect(x + 1, y + 2, w - 2, 1);
            ctx.fillRect(x + 1, y + 4, w - 2, 1);
        } else if (row === 3) {
            // Dotted checkerboard
            ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
            for (let py = y + 2; py < y + h - 1; py += 2) {
                for (let px = x + 2 + ((py % 4 === 0) ? 1 : 0); px < x + w - 2; px += 3) {
                    ctx.fillRect(px, py, 1, 1);
                }
            }
        } else {
            // Crisp hollow outline with center dash
            ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
            ctx.fillRect(x + Math.floor(w / 2) - 3, y + 3, 6, 1);
        }
    }

    render(ctx) {
        ctx.fillStyle = DARK;
        ctx.font = 'bold 8px monospace';
        ctx.textBaseline = 'top';

        // Top HUD strip
        ctx.textAlign = 'left';
        ctx.fillText(`SCORE:${this.score}`, this.margin, 4);

        ctx.textAlign = 'center';
        ctx.fillText(`LV:${this.level}`, this.width / 2, 4);

        ctx.textAlign = 'right';
        ctx.fillText(`LIVES:${this.lives}`, this.width - this.margin, 4);

        // 1px rule line below HUD
        ctx.fillRect(this.margin, this.hudBottom, this.width - this.margin * 2, 1);

        // Side wall rails
        ctx.fillRect(this.margin - 1, this.hudBottom, 1, this.height - this.hudBottom);
        ctx.fillRect(this.width - this.margin, this.hudBottom, 1, this.height - this.hudBottom);

        // Bricks
        for (let i = 0; i < this.bricks.length; i++) {
            if (this.bricks[i].alive) this.drawBrick(ctx, this.bricks[i]);
        }

        // Paddle (with subtle notched edges)
        ctx.fillStyle = DARK;
        ctx.fillRect(Math.floor(this.paddle.x), Math.floor(this.paddle.y), this.paddle.w, this.paddle.h);
        ctx.fillStyle = LIGHT;
        ctx.fillRect(Math.floor(this.paddle.x) + 2, Math.floor(this.paddle.y) + 1, this.paddle.w - 4, 1);

        // Ball
        ctx.fillStyle = DARK;
        ctx.fillRect(Math.floor(this.ball.x), Math.floor(this.ball.y), this.ball.size, this.ball.size);

        // Launch prompt before first serve
        if (!this.ball.launched && !this.isGameOver && Math.floor(Date.now() / 450) % 2 === 0) {
            ctx.textAlign = 'center';
            ctx.font = 'bold 8px monospace';
            ctx.fillText('[A] LAUNCH', this.width / 2, this.paddle.y - 22);
        }

        // Brick burst particles
        this.particles.forEach(pt => {
            ctx.fillRect(Math.floor(pt.x), Math.floor(pt.y), 2, 2);
        });
    }
}
