import assert from 'node:assert/strict';
import { ByteEater } from './src/games/ByteEater/ByteEater.js';
import { CosmicGrid } from './src/games/CosmicGrid/CosmicGrid.js';
import { GridStack } from './src/games/GridStack/GridStack.js';
import { GameEngine } from './src/GameEngine.js';
import { PRE_GAME_CARDS } from './src/PreGameCard.js';
import { AudioManager } from './src/core/AudioManager.js';
import { StatusHeader } from './src/core/StatusHeader.js';
import { BlockBouncer } from './src/games/BlockBouncer/BlockBouncer.js';
import { StarShield } from './src/games/StarShield/StarShield.js';

const mockAudio = { playSFX() {} };

function makeMockCtx() {
    const drawnText = [];
    return {
        drawnText,
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 0,
        font: '',
        textAlign: '',
        textBaseline: '',
        fillRect() {},
        strokeRect() {},
        clearRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        arc() {},
        stroke() {},
        fill() {},
        fillText(text) {
            drawnText.push(text);
        }
    };
}

function makeMockCanvas(ctx) {
    return {
        width: 0,
        height: 0,
        getContext() {
            return ctx;
        }
    };
}

function stepOneTick(game) {
    game.tickCount = game.getTickInterval() - 1;
    game.update();
}

function makeFullSnake(cols, rows) {
    const snake = [];
    for (let y = 0; y < rows; y++) {
        if (y % 2 === 0) {
            for (let x = 0; x < cols; x++) snake.push({ x, y });
        } else {
            for (let x = cols - 1; x >= 0; x--) snake.push({ x, y });
        }
    }
    return snake;
}

// ByteEater tests
{
    const game = new ByteEater(160, 170, mockAudio);
    game.snake = makeFullSnake(game.playArea.cols, game.playArea.rows);
    assert.equal(game.spawnFood(), false);
    assert.equal(game.food, null);
    assert.equal(game.isVictory, true);
    assert.equal(game.isGameOver, true);
    assert.doesNotThrow(() => game.render(makeMockCtx()));
}

{
    const game = new ByteEater(160, 170, mockAudio);
    const full = makeFullSnake(game.playArea.cols, game.playArea.rows);
    const lastCell = full[0];
    game.snake = full.slice(1);
    game.food = { ...lastCell };
    game.dir = { x: -1, y: 0 };
    game.nextDir = { x: -1, y: 0 };
    stepOneTick(game);
    assert.equal(game.score, 10);
    assert.equal(game.snake.length, game.playArea.cols * game.playArea.rows);
    assert.equal(game.food, null);
    assert.equal(game.isVictory, true);
    assert.equal(game.isGameOver, true);
    assert.doesNotThrow(() => game.render(makeMockCtx()));
}

{
    const game = new ByteEater(160, 170, mockAudio);
    const full = makeFullSnake(game.playArea.cols, game.playArea.rows);
    const onlyFree = full[full.length - 1];
    game.snake = full.slice(0, -1);
    assert.equal(game.spawnFood(), true);
    assert.deepEqual(game.food, onlyFree);
}

{
    const game = new ByteEater(160, 170, mockAudio);
    game.snake = [
        { x: 5, y: 5 },
        { x: 5, y: 4 },
        { x: 4, y: 4 },
        { x: 4, y: 5 }
    ];
    game.food = { x: 1, y: 1 };
    game.dir = { x: -1, y: 0 };
    game.nextDir = { x: -1, y: 0 };
    stepOneTick(game);
    assert.equal(game.isGameOver, false);
    assert.deepEqual(game.snake[0], { x: 4, y: 5 });
    assert.equal(game.snake.length, 4);
}

{
    const game = new ByteEater(160, 170, mockAudio);
    game.snake = [
        { x: 5, y: 5 },
        { x: 6, y: 5 },
        { x: 6, y: 4 },
        { x: 5, y: 4 },
        { x: 4, y: 4 },
        { x: 4, y: 5 },
        { x: 4, y: 6 }
    ];
    game.food = { x: 1, y: 1 };
    game.dir = { x: -1, y: 0 };
    game.nextDir = { x: -1, y: 0 };
    stepOneTick(game);
    assert.equal(game.isGameOver, true);
}

// GridStack tests
{
    const game = new GridStack(160, 170, mockAudio);
    // Negative kick (-3) flush against right wall
    game.currentPiece = { shape: [[1], [1], [1], [1]], x: 9, y: 4 };
    game.handleInput('UP');
    assert.deepEqual(game.currentPiece.shape, [[1, 1, 1, 1]]);
    assert.equal(game.currentPiece.x, 6);

    // Positive kick (+1) when left wall blocks -1 and a placed block blocks 0
    game.grid[4][0] = 1;
    game.currentPiece = { shape: [[0, 1], [0, 1], [1, 1]], x: 0, y: 4 };
    game.handleInput('UP');
    assert.deepEqual(game.currentPiece.shape, [[1, 0, 0], [1, 1, 1]]);
    assert.equal(game.currentPiece.x, 1);
}

{
    const game = new GridStack(160, 170, mockAudio);
    game.grid[game.rows - 1].fill(1);
    game.clearLines();
    assert.equal(game.lines, 1);
    assert.equal(game.score, 100);
    assert.equal(game.grid[game.rows - 1].every(c => c === 0), true);
}

// CosmicGrid tests
{
    const game = new CosmicGrid(160, 170, mockAudio);
    assert.equal(game.player.width, 10);
    assert.equal(game.player.height, 7);
    assert.equal(game.aliens[0].width, 9);
    assert.equal(game.aliens[0].height, 6);
    game.spawnUFO();
    assert.equal(game.ufo.width, 8);
    assert.equal(game.ufo.height, 5);

    // Sub-frame tap moves immediately even if released before update()
    const startX = game.player.x;
    game.setHeld('RIGHT', true);
    game.setHeld('RIGHT', false);
    assert.ok(game.player.x > startX);

    // Continuous hold LEFT and RIGHT clamp at both walls
    const beforeLeft = game.player.x;
    game.setHeld('LEFT', true);
    game.update();
    assert.ok(game.player.x < beforeLeft);
    for (let i = 0; i < 100; i++) game.update();
    assert.equal(game.player.x, 4);
    game.setHeld('LEFT', false);

    game.setHeld('RIGHT', true);
    for (let i = 0; i < 100; i++) game.update();
    assert.equal(game.player.x, game.width - game.player.width - 4);
    game.setHeld('RIGHT', false);
    const clampedRight = game.player.x;
    game.update();
    assert.equal(game.player.x, clampedRight);
}

// PreGameCard tests
{
    assert.equal(PRE_GAME_CARDS['GridStack'].controls.some(c => c.action === 'Hold'), false);
    assert.equal(PRE_GAME_CARDS['Cosmic Grid'].controls.some(c => c.action === 'Deploy Shield'), false);
    assert.equal(PRE_GAME_CARDS['Byte Eater'].controls.some(c => c.action === 'Boost Speed'), false);
    for (const key of ['GridStack', 'Cosmic Grid', 'Byte Eater']) {
        assert.equal(PRE_GAME_CARDS[key].controls.some(c => c.key === '[B Button]' && c.action === 'Exit'), true);
    }
}

// GameEngine tests (fixed timestep, pause, victory overlay)
{
    const ctx = makeMockCtx();
    const engine = new GameEngine(makeMockCanvas(ctx), mockAudio);
    let ticks = 0;
    class DummyGame {
        constructor() {
            this.isGameOver = false;
            this.isVictory = false;
        }
        update() {
            ticks++;
        }
        render() {}
    }
    engine.gameConstructor = DummyGame;
    engine.startGame();

    engine.stepFrame(0);
    assert.equal(ticks, 0);
    engine.stepFrame(5000); // clamped to 100ms -> 5-6 ticks at 60Hz (not 300)
    assert.ok(ticks >= 5 && ticks <= 6, `expected clamped ticks 5-6, got ${ticks}`);
    const pausedTicks = ticks;

    engine.handleInput('START');
    assert.equal(engine.paused, true);
    engine.stepFrame(5050);
    assert.equal(ticks, pausedTicks);
    engine.render();
    assert.ok(ctx.drawnText.includes('PAUSED'));

    engine.handleInput('START');
    assert.equal(engine.paused, false);
    engine.currentGameInstance.isVictory = true;
    engine.currentGameInstance.isGameOver = true;
    engine.update();
    assert.equal(engine.state, 'GAME_OVER');
    ctx.drawnText.length = 0;
    engine.render();
    assert.ok(ctx.drawnText.includes('YOU WIN'));

    engine.handleInput('START'); // no crash in GAME_OVER
    assert.equal(engine.handleInput('B'), 'EXIT');
    assert.equal(engine.currentGameInstance, null);
    assert.equal(engine.supportsHeld(), false);
}

// AudioManager and StatusHeader safety tests
{
    const originalWindow = globalThis.window;
    globalThis.window = {};
    const audio = new AudioManager();
    assert.equal(audio.initAudioContext(), false);
    audio.masterVolume = 0;
    assert.doesNotThrow(() => audio.playSFX('select'));
    audio.masterVolume = 60;
    assert.doesNotThrow(() => audio.playSFX('unknown'));
    assert.doesNotThrow(() => audio.stopBGM());
    globalThis.window = originalWindow;
}

{
    const originalNavigator = globalThis.navigator;
    let rendered = null;
    Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: {
            getBattery: () => Promise.reject(new Error('blocked'))
        }
    });
    const fakeHeader = Object.create(StatusHeader.prototype);
    fakeHeader.renderBattery = (lvl, chg) => {
        rendered = { lvl, chg };
    };
    fakeHeader.initBattery();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(rendered, { lvl: 1.0, chg: false });
    Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: originalNavigator
    });
}

// BlockBouncer tests
{
    const game = new BlockBouncer(400, 160, mockAudio);
    assert.equal(game.bricks.length, 60);
    assert.equal(game.ball.launched, false);

    // Paddle clamp at both walls (including rapid holds)
    game.setHeld('LEFT', true);
    for (let i = 0; i < 120; i++) game.update();
    assert.equal(game.paddle.x, game.margin);
    game.setHeld('LEFT', false);

    game.setHeld('RIGHT', true);
    for (let i = 0; i < 200; i++) game.update();
    assert.equal(game.paddle.x, game.width - game.margin - game.paddle.w);
    game.setHeld('RIGHT', false);

    // A launches ball once; pressing A mid-flight does not reset velocity
    game.handleInput('A');
    assert.equal(game.ball.launched, true);
    const launchVx = game.ball.vx;
    const launchVy = game.ball.vy;
    game.ball.vx = 1.5;
    game.ball.vy = 2;
    game.handleInput('A');
    assert.equal(game.ball.vx, 1.5);
    assert.equal(game.ball.vy, 2);
    assert.notEqual(launchVx, 0);
    assert.ok(launchVy < 0);

    // Top and side wall bounces
    game.ball.x = game.margin - 2;
    game.ball.y = 60;
    game.ball.vx = -3;
    game.ball.vy = 0;
    game.stepBall(-1, 0);
    assert.equal(game.ball.x, game.margin);
    assert.ok(game.ball.vx > 0);

    game.ball.x = game.width - game.margin - game.ball.size + 2;
    game.ball.vx = 3;
    game.stepBall(1, 0);
    assert.ok(game.ball.vx < 0);

    game.ball.x = 120;
    game.ball.y = game.wallTop - 2;
    game.ball.vy = -3;
    game.stepBall(0, -1);
    assert.equal(game.ball.y, game.wallTop);
    assert.ok(game.ball.vy > 0);

    // Brick hit removes brick and adds row score
    const target = game.bricks[0]; // top row = 50 pts
    const beforeScore = game.score;
    game.ball.x = target.x + 2;
    game.ball.y = target.y + target.h - 1;
    game.ball.vx = 1;
    game.ball.vy = -2;
    game.stepBall(0, -1);
    assert.equal(target.alive, false);
    assert.equal(game.score, beforeScore + target.points);

    // Bottom miss decrements lives and resets ball; 0 lives sets isGameOver
    game.ball.y = game.height + 5;
    game.stepBall(0, 1);
    assert.equal(game.lives, 2);
    assert.equal(game.ball.launched, false);
    assert.equal(game.isGameOver, false);

    game.lives = 1;
    game.ball.launched = true;
    game.ball.y = game.height + 5;
    game.stepBall(0, 1);
    assert.equal(game.lives, 0);
    assert.equal(game.isGameOver, true);

    // Clearing all bricks advances level, regenerates bricks, bumps speed, stays endless
    const lvGame = new BlockBouncer(400, 160, mockAudio);
    lvGame.bricks.forEach(br => { br.alive = false; });
    lvGame.ball.launched = true;
    lvGame.ball.x = 100;
    lvGame.ball.y = 80;
    lvGame.ball.vx = 0;
    lvGame.ball.vy = -1;
    lvGame.update();
    assert.equal(lvGame.level, 2);
    assert.ok(lvGame.speedScale > 1);
    assert.equal(lvGame.bricks.every(br => br.alive), true);
    assert.equal(lvGame.isVictory, false);
    assert.doesNotThrow(() => lvGame.render(makeMockCtx()));
}

// StarShield tests
{
    const game = new StarShield(400, 160, mockAudio);
    assert.equal(game.cities.length, 6);
    assert.equal(game.wave, 1);

    // Crosshair clamps inside playfield on all 4 sides
    game.setHeld('LEFT', true);
    for (let i = 0; i < 100; i++) game.update();
    assert.equal(game.crosshair.x, game.marginX);
    game.setHeld('LEFT', false);

    game.setHeld('RIGHT', true);
    for (let i = 0; i < 150; i++) game.update();
    assert.equal(game.crosshair.x, game.width - game.marginX);
    game.setHeld('RIGHT', false);

    for (let i = 0; i < 40; i++) game.handleInput('UP');
    assert.equal(game.crosshair.y, game.minCrossY);
    for (let i = 0; i < 40; i++) game.handleInput('DOWN');
    assert.equal(game.crosshair.y, game.maxCrossY);

    // Interceptor detonates on arrival at target (isolated instance for determinism)
    const dGame = new StarShield(400, 160, mockAudio);
    dGame.crosshair.x = dGame.cities[2].x;
    dGame.crosshair.y = 80;
    assert.equal(dGame.fireInterceptor(), true);
    assert.equal(dGame.interceptors[0].startX, dGame.cities[2].x);
    assert.equal(dGame.fireInterceptor(), true);
    assert.equal(dGame.fireInterceptor(), true);
    assert.equal(dGame.fireInterceptor(), false); // capped at 3
    assert.equal(dGame.interceptors.length, 3);

    const m = dGame.interceptors[0];
    m.x = m.targetX - 1;
    m.y = m.targetY;
    dGame.update();
    assert.equal(dGame.explosions.length, 1);
    assert.equal(dGame.interceptors.length, 2);

    // Enemy inside blast radius is destroyed and awards +25 score
    const exp = dGame.explosions[0];
    dGame.enemies.push({
        startX: exp.x, startY: 16, x: exp.x, y: exp.y,
        targetX: exp.x, targetY: dGame.groundY, targetCity: dGame.cities[2],
        vx: 0, vy: 1, speed: 1, alive: true
    });
    const prevScore = dGame.score;
    dGame.update();
    assert.equal(dGame.score, prevScore + 25);
    assert.equal(dGame.enemies.length, 0);

    // City hit removes that city; destroying all cities sets isGameOver
    dGame.destroyCity(dGame.cities[0]);
    assert.equal(dGame.cities[0].alive, false);
    assert.equal(dGame.isGameOver, false);
    for (let i = 1; i < 6; i++) dGame.destroyCity(dGame.cities[i]);
    assert.equal(dGame.getAliveCities().length, 0);
    assert.equal(dGame.isGameOver, true);

    // Wave transition awards city bonus and increments wave after 2s lull
    const wGame = new StarShield(400, 160, mockAudio);
    wGame.spawnQueue = 0;
    wGame.enemies = [];
    wGame.update();
    assert.equal(wGame.score, 600);
    assert.equal(wGame.lullTimer, 120);
    for (let i = 0; i < 120; i++) wGame.update();
    assert.equal(wGame.wave, 2);
    assert.doesNotThrow(() => wGame.render(makeMockCtx()));
}

console.log('All audit tests passed');
