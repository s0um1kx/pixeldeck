export const PRE_GAME_CARDS = {
    'GridStack': {
        title: 'GRIDSTACK',
        goal: ['Goal: Fill lines to clear them', 'and prevent overflow.'],
        controls: [
            { key: '[D-Pad L/R]', action: 'Move' },
            { key: '[D-Pad Up]', action: 'Rotate' },
            { key: '[D-Pad Down]', action: 'Soft Drop' },
            { key: '[A Button]', action: 'Hard Drop' },
            { key: '[START]', action: 'Pause' },
            { key: '[B Button]', action: 'Exit' }
        ],
        tip: null,
        comingSoon: false
    },
    'Cosmic Grid': {
        title: 'COSMIC GRID',
        goal: ['Goal: Destroy alien waves', 'before they invade.'],
        controls: [
            { key: '[D-Pad L/R]', action: 'Move Ship' },
            { key: '[A Button]', action: 'Fire Laser' },
            { key: '[START]', action: 'Pause' },
            { key: '[B Button]', action: 'Exit' }
        ],
        tip: 'TIP: Shoot UFOs for bonus points!',
        comingSoon: false
    },
    'Byte Eater': {
        title: 'BYTE EATER',
        goal: ['Goal: Eat data bugs & grow', 'without hitting walls.'],
        controls: [
            { key: '[D-Pad]', action: 'Change Dir' },
            { key: '[START]', action: 'Pause' },
            { key: '[B Button]', action: 'Exit' }
        ],
        tip: 'TIP: Avoid biting your own tail!',
        comingSoon: false
    },
    'BlockBouncer': {
        title: 'BLOCKBOUNCER',
        goal: ['Break all bricks with the ball', 'and survive each faster level.'],
        controls: [
            { key: '[D-Pad L/R]', action: 'Move Paddle' },
            { key: '[A Button]', action: 'Launch Ball' },
            { key: '[START]', action: 'Pause' },
            { key: '[B Button]', action: 'Exit' }
        ],
        tip: 'TIP: Hit ball off paddle edges to aim!',
        comingSoon: false
    },
    'StarShield': {
        title: 'STARSHIELD',
        goal: ['Intercept falling missiles', 'before your 6 cities fall.'],
        controls: [
            { key: '[D-Pad L/R]', action: 'Aim Horiz.' },
            { key: '[D-Pad U/D]', action: 'Aim Vert.' },
            { key: '[A Button]', action: 'Fire (max 3)' },
            { key: '[START]', action: 'Pause' },
            { key: '[B Button]', action: 'Exit' }
        ],
        tip: 'TIP: Chain blasts clear tight clusters!',
        comingSoon: false
    }
};

export class PreGameCardRenderer {
    static render(ctx, width, height, gameKey) {
        const config = PRE_GAME_CARDS[gameKey];
        if (!config) return;

        const LCD_BG = '#8b9d2e';
        const LCD_TEXT = '#1a2405';

        ctx.fillStyle = LCD_BG;
        ctx.fillRect(0, 0, width, height);

        ctx.strokeStyle = LCD_TEXT;
        ctx.lineWidth = 1;
        ctx.strokeRect(3, 3, width - 6, height - 6);

        ctx.fillStyle = LCD_TEXT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';

        // Header Title Box across the top
        ctx.strokeRect(7, 7, width - 14, 20);
        ctx.font = 'bold 11px monospace';
        ctx.fillText(`[ ${config.title} ]`, width / 2, 21);

        // Inner Content Box
        ctx.strokeRect(7, 30, width - 14, height - 37);

        if (config.comingSoon) {
            ctx.font = 'bold 12px monospace';
            ctx.fillText('*** COMING SOON ***', width / 2, 68);
            ctx.font = '8px monospace';
            ctx.fillText('This game is currently', width / 2, 86);
            ctx.fillText('under development.', width / 2, 98);

            ctx.font = 'italic 7px monospace';
            ctx.fillText(config.tip, width / 2, 118);

            ctx.font = 'bold 8px monospace';
            ctx.fillText('[B] BACK TO MENU', width / 2, height - 13);
            return;
        }

        // Two-column widescreen body: GOAL (left) + CONTROLS (right)
        const innerPad = 12;
        const colGap = 8;
        const colY = 35;
        const colH = config.tip ? 80 : 94;
        const availW = width - innerPad * 2 - colGap;
        const leftW = Math.floor(availW * 0.46);
        const rightW = availW - leftW;
        const leftX = innerPad;
        const rightX = leftX + leftW + colGap;

        // Left box: Goal
        ctx.strokeRect(leftX, colY, leftW, colH);
        const leftCx = leftX + leftW / 2;
        ctx.textAlign = 'center';
        ctx.font = 'bold 8px monospace';
        ctx.fillText('GOAL', leftCx, colY + 14);
        ctx.font = '8px monospace';
        const goalStartY = colY + Math.floor(colH / 2) - ((config.goal.length - 1) * 6) + 6;
        config.goal.forEach((line, i) => {
            ctx.fillText(line, leftCx, goalStartY + i * 12);
        });

        // Right box: Controls
        ctx.strokeRect(rightX, colY, rightW, colH);
        const rightCx = rightX + rightW / 2;
        ctx.textAlign = 'center';
        ctx.font = 'bold 8px monospace';
        ctx.fillText('CONTROLS', rightCx, colY + 13);

        ctx.font = '7px monospace';
        const rowStep = Math.min(10, Math.floor((colH - 22) / Math.max(1, config.controls.length)));
        let ctrlY = colY + 25;
        config.controls.forEach(ctrl => {
            ctx.textAlign = 'left';
            ctx.fillText(`* ${ctrl.key}`, rightX + 8, ctrlY);
            ctx.textAlign = 'right';
            ctx.fillText(ctrl.action, rightX + rightW - 8, ctrlY);
            ctrlY += rowStep;
        });

        if (config.tip) {
            ctx.textAlign = 'center';
            ctx.font = 'italic 7px monospace';
            ctx.fillText(config.tip, width / 2, colY + colH + 13);
        }

        const blink = Math.floor(Date.now() / 500) % 2 === 0;
        if (blink) {
            ctx.textAlign = 'center';
            ctx.font = 'bold 8px monospace';
            ctx.fillText('[A] START GAME', width / 2, height - 13);
        }
    }
}