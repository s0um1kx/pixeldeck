import assert from 'node:assert/strict';
import { ByteEater } from './src/games/ByteEater/ByteEater.js';
import { CosmicGrid } from './src/games/CosmicGrid/CosmicGrid.js';
import { GridStack } from './src/games/GridStack/GridStack.js';
import { PocketJumper } from './src/games/PocketJumper/PocketJumper.js';
import { MicroQuest } from './src/games/MicroQuest/MicroQuest.js';
import { GameEngine } from './src/GameEngine.js';
import { PRE_GAME_CARDS } from './src/PreGameCard.js';
import { AudioManager } from './src/core/AudioManager.js';
import { StatusHeader } from './src/core/StatusHeader.js';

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

// PocketJumper tests
{
    const game = new PocketJumper(160, 170, mockAudio);
    // Horizontal clamping at both edges
    game.player = { x: 152, y: 10, vx: 5, vy: 0, w: 8, h: 10, grounded: false };
    game.update();
    assert.equal(game.player.x, 152);
    assert.equal(game.isGameOver, false);

    game.player = { x: 0, y: 10, vx: -5, vy: 0, w: 8, h: 10, grounded: false };
    game.update();
    assert.equal(game.player.x, 0);
    assert.equal(game.isGameOver, false);

    // Flag overlap wins with isVictory
    game.player = { x: 136, y: 45, vx: 0, vy: 0, w: 8, h: 10, grounded: false };
    game.update();
    assert.equal(game.isVictory, true);
    assert.equal(game.isGameOver, true);
}

// MicroQuest tests
{
    const game = new MicroQuest(160, 170, mockAudio);
    game.player = { x: 9, y: 10, hp: 20 };
    game.handleInput('RIGHT');
    assert.equal(game.isVictory, true);
    assert.equal(game.isGameOver, true);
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

console.log('All audit tests passed');
