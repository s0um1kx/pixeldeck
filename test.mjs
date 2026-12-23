import assert from 'node:assert/strict';
import { ByteEater } from './src/games/ByteEater/ByteEater.js';

const mockAudio = { playSFX() {} };
const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textAlign: '',
    textBaseline: '',
    fillRect() {},
    strokeRect() {},
    fillText() {}
};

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

// 1. spawnFood() ends cleanly when every cell is occupied
{
    const game = new ByteEater(160, 170, mockAudio);
    game.snake = makeFullSnake(game.playArea.cols, game.playArea.rows);
    const spawned = game.spawnFood();
    assert.equal(spawned, false);
    assert.equal(game.food, null);
    assert.equal(game.isGameOver, true);
    assert.doesNotThrow(() => game.render(mockCtx));
}

// 2. Eating the last free cell ends cleanly without hanging or crashing render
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
    assert.equal(game.isGameOver, true);
    assert.doesNotThrow(() => game.render(mockCtx));
}

// 3. spawnFood() always lands on the single remaining empty cell
{
    const game = new ByteEater(160, 170, mockAudio);
    const full = makeFullSnake(game.playArea.cols, game.playArea.rows);
    const onlyFree = full[0];
    game.snake = full.slice(1);
    const spawned = game.spawnFood();
    assert.equal(spawned, true);
    assert.deepEqual(game.food, onlyFree);
}

// 4. Moving into the leaving tail tip on a non-eating move is allowed
{
    const game = new ByteEater(160, 170, mockAudio);
    // 2x2 loop: head at (5,5) moving left into tail tip at (4,5)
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

// 5. Moving into a non-tail body segment still ends the game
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

console.log('ByteEater tests passed (5/5)');
