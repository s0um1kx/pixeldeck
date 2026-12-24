import { PreGameCardRenderer, PRE_GAME_CARDS } from './PreGameCard.js';

export class GameEngine {
    constructor(canvas, audioManager) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.audio = audioManager;
        
        this.width = canvas.width = 400;
        this.height = canvas.height = 160;

        this.state = 'IDLE'; // IDLE, CARD, PLAYING, GAME_OVER
        this.paused = false;
        this.currentGameKey = null;
        this.currentGameInstance = null;
        this.animationFrameId = null;
        this.lastFrameTime = null;
        this.accumulator = 0;
        this.fixedStepMs = 1000 / 60;
    }

    launchCard(gameKey, gameConstructor) {
        this.currentGameKey = gameKey;
        this.gameConstructor = gameConstructor;
        this.state = 'CARD';
        this.paused = false;
        this.startLoop();
    }

    startGame() {
        if (!this.gameConstructor) return;
        this.currentGameInstance = new this.gameConstructor(this.width, this.height, this.audio);
        this.state = 'PLAYING';
        this.paused = false;
        this.accumulator = 0;
        this.lastFrameTime = null;
    }

    stop() {
        this.state = 'IDLE';
        this.paused = false;
        this.accumulator = 0;
        this.lastFrameTime = null;
        if (this.currentGameInstance && typeof this.currentGameInstance.setHeld === 'function') {
            this.currentGameInstance.setHeld('LEFT', false);
            this.currentGameInstance.setHeld('RIGHT', false);
        }
        this.currentGameInstance = null;
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
        this.ctx.clearRect(0, 0, this.width, this.height);
    }

    supportsHeld() {
        return Boolean(this.currentGameInstance && typeof this.currentGameInstance.setHeld === 'function');
    }

    setHeld(action, isHeld) {
        if (this.state !== 'PLAYING' || this.paused || !this.supportsHeld()) return false;
        this.currentGameInstance.setHeld(action, isHeld);
        return true;
    }

    handleInput(action) {
        if (this.state === 'CARD') {
            const cardConfig = PRE_GAME_CARDS[this.currentGameKey];

            if (action === 'A' || action === 'START') {
                // Prevent starting games marked as coming soon
                if (cardConfig && cardConfig.comingSoon) {
                    return 'CONTINUE';
                }
                this.audio.playSFX('select');
                this.startGame();
            } else if (action === 'B') {
                this.audio.playSFX('back');
                this.stop();
                return 'EXIT';
            }
        } else if (this.state === 'PLAYING' || this.state === 'GAME_OVER') {
            // Allow exit on [B] press during live gameplay, pause, and game over states
            if (action === 'B') {
                this.audio.playSFX('back');
                this.stop();
                return 'EXIT';
            }
            if (this.state === 'PLAYING' && action === 'START') {
                this.paused = !this.paused;
                this.lastFrameTime = null;
                this.accumulator = 0;
                if (this.paused && this.currentGameInstance && typeof this.currentGameInstance.setHeld === 'function') {
                    this.currentGameInstance.setHeld('LEFT', false);
                    this.currentGameInstance.setHeld('RIGHT', false);
                }
                this.audio.playSFX('nav');
                return 'CONTINUE';
            }
            if (this.paused) return 'CONTINUE';
            if (this.currentGameInstance && typeof this.currentGameInstance.handleInput === 'function') {
                this.currentGameInstance.handleInput(action);
            }
        }
        return 'CONTINUE';
    }

    stepFrame(timestamp) {
        if (this.lastFrameTime === null) {
            this.lastFrameTime = timestamp;
        }
        // Clamp delta so returning from a background tab does not fast-forward gameplay
        const delta = Math.min(timestamp - this.lastFrameTime, 100);
        this.lastFrameTime = timestamp;
        this.accumulator += delta;

        while (this.accumulator >= this.fixedStepMs) {
            this.update();
            this.accumulator -= this.fixedStepMs;
        }
    }

    startLoop() {
        this.lastFrameTime = null;
        this.accumulator = 0;
        const loop = (timestamp) => {
            this.stepFrame(timestamp);
            this.render();
            this.animationFrameId = requestAnimationFrame(loop);
        };
        if (this.animationFrameId) cancelAnimationFrame(this.animationFrameId);
        this.animationFrameId = requestAnimationFrame(loop);
    }

    update() {
        if (this.state === 'PLAYING' && !this.paused && this.currentGameInstance) {
            this.currentGameInstance.update();
            if (this.currentGameInstance.isGameOver) {
                this.state = 'GAME_OVER';
            }
        }
    }

    render() {
        this.ctx.fillStyle = '#8b9d2e';
        this.ctx.fillRect(0, 0, this.width, this.height);

        if (this.state === 'CARD') {
            PreGameCardRenderer.render(this.ctx, this.width, this.height, this.currentGameKey);
        } else if ((this.state === 'PLAYING' || this.state === 'GAME_OVER') && this.currentGameInstance) {
            this.currentGameInstance.render(this.ctx);
            if (this.paused) {
                this.renderOverlay('PAUSED', '[START] Resume');
            } else if (this.state === 'GAME_OVER') {
                const title = this.currentGameInstance.isVictory ? 'YOU WIN' : 'GAME OVER';
                this.renderOverlay(title, 'Press [B] to Exit');
            }
        }
    }

    renderOverlay(title, subtitle) {
        const boxW = Math.min(180, this.width - 20);
        const boxH = 60;
        const boxX = Math.floor((this.width - boxW) / 2);
        const boxY = Math.floor((this.height - boxH) / 2);

        this.ctx.fillStyle = 'rgba(26, 36, 5, 0.85)';
        this.ctx.fillRect(boxX, boxY, boxW, boxH);

        this.ctx.fillStyle = '#8b9d2e';
        this.ctx.font = 'bold 12px "Courier New", monospace';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'alphabetic';
        this.ctx.fillText(title, this.width / 2, boxY + 25);
        this.ctx.font = '9px "Courier New", monospace';
        this.ctx.fillText(subtitle, this.width / 2, boxY + 45);
    }
}