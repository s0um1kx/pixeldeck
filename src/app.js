import { AudioManager } from './core/AudioManager.js';
import { PetController } from './core/PetController.js';
import { StatusHeader } from './core/StatusHeader.js';
import { GameEngine } from './GameEngine.js';

import { GridStack } from './games/GridStack/GridStack.js';
import { CosmicGrid } from './games/CosmicGrid/CosmicGrid.js';
import { ByteEater } from './games/ByteEater/ByteEater.js';
import { BlockBouncer } from './games/BlockBouncer/BlockBouncer.js';
import { StarShield } from './games/StarShield/StarShield.js';

import { M01Scene } from './m01/scene.js';
import { OLED_THEMES } from './m01/screenCanvas.js';
import { PRE_GAME_CARDS } from './PreGameCard.js';

const audio = new AudioManager();
const pet = new PetController();
new StatusHeader();

const clockMirror = document.getElementById('live-clock');
const batteryMirror = document.getElementById('live-battery');
const petAvatarMirror = document.getElementById('pet-avatar');
const contextLinkEl = document.getElementById('context-link');
const dockThemeBtn = document.getElementById('dock-theme');
const dockSfxBtn = document.getElementById('dock-sfx');
const dockHelpBtn = document.getElementById('dock-help');
const guideCardEl = document.getElementById('guide-card');
const guidePowerBtn = document.getElementById('guide-power');
const guideDismissBtn = document.getElementById('guide-dismiss');
const guideCloseBtn = document.getElementById('guide-close');
const dockAngleBtns = Array.from(document.querySelectorAll('.dock-btn[data-angle]'));

const GUIDE_STORAGE_KEY = 'pixeldeck_m01_guide_seen';
let isFirstVisit = true;
try {
    isFirstVisit = localStorage.getItem(GUIDE_STORAGE_KEY) !== '1';
} catch (e) {
    isFirstVisit = true;
}

// Offscreen 400x160 canvas rendered by existing GameEngine
const gameCanvas = document.createElement('canvas');
const gameEngine = new GameEngine(gameCanvas, audio);

let audioUnlocked = false;
function unlockAudio() {
    if (audioUnlocked) return;
    if (audio.isMusicOn && !audio.bgmInterval) {
        audio.startBGM();
    } else if (!audio.audioCtx) {
        audio.initAudioContext();
    } else if (audio.audioCtx.state === 'suspended') {
        audio.audioCtx.resume().catch(() => {});
    }
    if (audio.audioCtx && audio.audioCtx.state === 'running') {
        audioUnlocked = true;
        window.removeEventListener('click', unlockAudio);
        window.removeEventListener('touchend', unlockAudio);
        window.removeEventListener('keydown', unlockAudio);
    }
}
window.addEventListener('click', unlockAudio);
window.addEventListener('touchend', unlockAudio);
window.addEventListener('keydown', unlockAudio);

// ==========================================================================
// State & Menus (Preserves All Existing Games, Audio, Legal, and Blog Views)
// ==========================================================================
const THEME_IDS = ['mono', 'olive', 'amber', 'cyan'];
const ROM_CARTS = [
    { label: 'M-01 OS', gameIdx: -1 },
    { label: 'GRIDSTACK', gameIdx: 0 },
    { label: 'COSMIC GRID', gameIdx: 1 },
    { label: 'BYTE EATER', gameIdx: 2 }
];

const gamesRegistry = [
    { name: 'GridStack', cls: GridStack },
    { name: 'Cosmic Grid', cls: CosmicGrid },
    { name: 'Byte Eater', cls: ByteEater },
    { name: 'BlockBouncer', cls: BlockBouncer },
    { name: 'StarShield', cls: StarShield }
];

const backNavigationMap = {
    'games': 'main-menu',
    'library': 'main-menu',
    'apps': 'main-menu',
    'settings': 'main-menu',
    'audio': 'settings',
    'controls': 'settings',
    'theme': 'settings',
    'blog': 'library',
    'contact': 'apps',
    'about': 'apps',
    'careers': 'about',
    'legal': 'library',
    'privacy': 'legal',
    'terms': 'legal',
    'license': 'legal'
};

const state = {
    view: 'main-menu',
    menuIdx: 0,
    subIdx: 0,
    legalIdx: 0,
    audioIdx: 0,
    themeIdx: 0,
    // Start powered off on a visitor's first load so they discover the red power lever
    leverPos: isFirstVisit ? 0 : 1, // 0 = off/sleep, 1 = normal, 2 = turbo 2x
    romIdx: 0,
    mascotBoostUntil: 0,
    activeGameName: ''
};

function setGuideVisible(visible, markSeen = false) {
    if (!guideCardEl) return;
    guideCardEl.hidden = !visible;
    dockHelpBtn?.classList.toggle('is-active', visible);
    if (markSeen) {
        try {
            localStorage.setItem(GUIDE_STORAGE_KEY, '1');
        } catch (e) {}
    }
}

function powerOnFromGuide() {
    unlockAudio();
    if (state.leverPos === 0) {
        state.leverPos = 1;
        audio.playSFX('select');
        if (audio.isMusicOn && !audio.bgmInterval) audio.startBGM();
    }
    setGuideVisible(false, true);
    syncUI();
}

function getThemeId() {
    return THEME_IDS[state.themeIdx];
}

function getScreenSnapshot() {
    const theme = getThemeId();
    const sleeping = state.leverPos === 0;
    const turbo = state.leverPos === 2;
    const clock = clockMirror ? clockMirror.textContent : '';
    const battery = batteryMirror ? batteryMirror.textContent : '';

    if (state.view === 'game-active') {
        const card = PRE_GAME_CARDS[state.activeGameName];
        let footerLeft = 'X: PAUSE';
        let footerRight = 'B: EXIT';
        if (gameEngine.state === 'CARD') {
            footerLeft = card && card.comingSoon ? 'COMING SOON' : 'A: START';
            footerRight = 'B: BACK';
        } else if (gameEngine.paused) {
            footerLeft = 'X: RESUME';
        } else if (gameEngine.state === 'GAME_OVER') {
            footerLeft = 'B: EXIT';
            footerRight = 'M-01';
        }
        return {
            theme,
            sleeping,
            turbo,
            clock,
            battery,
            view: state.view,
            headerTitle: state.activeGameName.toUpperCase(),
            footerLeft,
            footerRight,
            gameCanvas
        };
    }

    const base = {
        theme,
        sleeping,
        turbo,
        clock,
        battery,
        view: state.view,
        headerTitle: state.view === 'main-menu' ? 'PIXELDECK OS' : `M-01 // ${state.view.toUpperCase()}`,
        footerLeft: state.view === 'main-menu' ? 'A: OPEN' : 'B: BACK',
        footerRight: 'M-01'
    };

    switch (state.view) {
        case 'main-menu':
            return { ...base, listItems: ['GAMES', 'LIBRARY', 'APPS', 'SETTINGS'], activeIndex: state.menuIdx };
        case 'games':
            return { ...base, listItems: gamesRegistry.map(g => g.name), activeIndex: state.subIdx };
        case 'library':
            return { ...base, listItems: ['Blog & News', 'Legal Notice'], activeIndex: state.subIdx };
        case 'apps':
            return { ...base, listItems: ['Contact Us', 'About Us'], activeIndex: state.subIdx };
        case 'settings':
            return { ...base, listItems: ['Audio', 'Controls', 'Theme'], activeIndex: state.subIdx };
        case 'about':
            return { ...base, listItems: ['Careers', 'Legal Notice'], activeIndex: state.subIdx };
        case 'legal':
            return { ...base, listItems: ['Privacy Policy', 'Terms of Service', 'MIT License'], activeIndex: state.legalIdx };
        case 'theme':
            return { ...base, listItems: THEME_IDS.map(id => OLED_THEMES[id].name), activeIndex: state.themeIdx };
        case 'audio': {
            const musicState = audio.isMusicOn ? '[■] ON   [ ] OFF' : '[ ] ON   [■] OFF';
            const sfxState = audio.isSFXOn ? '[■] ON   [ ] OFF' : '[ ] ON   [■] OFF';
            const blocks = Math.round((audio.masterVolume / 100) * 10);
            const bar = '█'.repeat(blocks) + '░'.repeat(10 - blocks);
            return {
                ...base,
                footerLeft: 'L/R: TOGGLE',
                textLines: [
                    'AUDIO SETTINGS',
                    `${state.audioIdx === 0 ? '•' : ' '} Music (BGM) : ${musicState}`,
                    `${state.audioIdx === 1 ? '•' : ' '} Sound (SFX) : ${sfxState}`,
                    `${state.audioIdx === 2 ? '•' : ' '} Master Vol  : ${bar} ${audio.masterVolume}%`
                ]
            };
        }
        case 'controls':
            return {
                ...base,
                textLines: [
                    'CONTROL SCHEME',
                    'Thumb Disc : Arrow / WASD',
                    'Action [A] : Z Key',
                    'Back   [B] : X / ESC',
                    'Pause  [X] : Enter / Space',
                    'Theme  [Y] : C / Shift',
                    'Flip  Unit : Tab  |  Scroll: [ ]'
                ]
            };
        case 'blog':
            return {
                ...base,
                textLines: [
                    'OFFICIAL BLOG',
                    'Read dev logs, community notes,',
                    'and M-01 hardware updates:',
                    './blog/index.html'
                ]
            };
        case 'contact':
            return {
                ...base,
                textLines: [
                    'CONTACT US',
                    'Support Desk:',
                    'soumik.workmail@gmail.com'
                ]
            };
        case 'careers':
            return {
                ...base,
                textLines: [
                    'CAREERS',
                    'Looking for pixels. Developer,',
                    'artist, or designer?',
                    'soumik.workmail@gmail.com'
                ]
            };
        case 'privacy':
            return {
                ...base,
                textLines: ['PRIVACY POLICY', 'Open local policy document:', './legal/privacy.html']
            };
        case 'terms':
            return {
                ...base,
                textLines: ['TERMS OF SERVICE', 'Open local terms document:', './legal/terms.html']
            };
        case 'license':
            return {
                ...base,
                textLines: ['MIT LICENSE', 'Open local MIT license:', './legal/license.html']
            };
        default:
            return base;
    }
}

function updateContextLink() {
    if (!contextLinkEl) return;
    const map = {
        blog: { href: './blog/index.html', label: 'Open Blog Page' },
        privacy: { href: './legal/privacy.html', label: 'Open Privacy Policy' },
        terms: { href: './legal/terms.html', label: 'Open Terms of Service' },
        license: { href: './legal/license.html', label: 'Open MIT License' }
    };
    const entry = map[state.view];
    if (entry) {
        contextLinkEl.href = entry.href;
        contextLinkEl.textContent = entry.label;
        contextLinkEl.hidden = false;
    } else {
        contextLinkEl.hidden = true;
    }
}

function syncUI() {
    const theme = OLED_THEMES[getThemeId()];
    document.body.dataset.theme = getThemeId();
    if (dockThemeBtn) dockThemeBtn.textContent = theme.short;
    if (dockSfxBtn) {
        dockSfxBtn.textContent = audio.isSFXOn ? 'SFX' : 'MUTE';
        dockSfxBtn.classList.toggle('is-muted', !audio.isSFXOn);
    }
    gameEngine.fixedStepMs = state.leverPos === 2 ? 1000 / 90 : 1000 / 60;
    m01.setLeverPosition(state.leverPos);
    m01.setMagRomLabel(ROM_CARTS[state.romIdx].label);
    updateContextLink();
}

function setActiveDockAngle(name) {
    dockAngleBtns.forEach(b => b.classList.toggle('is-active', b.dataset.angle === name));
}

function wakeIfSleeping() {
    if (state.leverPos !== 0) return false;
    state.leverPos = 1;
    audio.playSFX('select');
    if (audio.isMusicOn && !audio.bgmInterval) audio.startBGM();
    setGuideVisible(false, true);
    syncUI();
    return true;
}

function changeView(targetView) {
    state.view = targetView;
    if (targetView === 'games' || targetView === 'library' || targetView === 'apps' || targetView === 'settings' || targetView === 'about') {
        state.subIdx = 0;
    } else if (targetView === 'legal') {
        state.legalIdx = 0;
    } else if (targetView === 'audio') {
        state.audioIdx = 0;
    } else if (targetView === 'main-menu') {
        state.romIdx = 0;
    }
    pet.triggerReaction('nav', targetView);
    syncUI();
}

function launchGame(idx) {
    const game = gamesRegistry[idx];
    if (!game) return;
    state.view = 'game-active';
    state.activeGameName = game.name;
    const matched = ROM_CARTS.findIndex(r => r.gameIdx === idx);
    if (matched >= 0) state.romIdx = matched;
    gameEngine.launchCard(game.name, game.cls);
    pet.triggerReaction('nav', state.view);
    syncUI();
}

function handleGameInput(action) {
    const res = gameEngine.handleInput(action);
    if (res === 'EXIT') {
        gameEngine.stop();
        changeView('games');
    }
}

function moveVertical(dir) {
    if (wakeIfSleeping()) return;
    pet.triggerReaction('press', state.view);
    if (state.view === 'game-active') {
        handleGameInput(dir < 0 ? 'UP' : 'DOWN');
        return;
    }
    audio.playSFX('nav');
    if (state.view === 'main-menu') state.menuIdx = Math.max(0, Math.min(3, state.menuIdx + dir));
    else if (state.view === 'games') state.subIdx = Math.max(0, Math.min(gamesRegistry.length - 1, state.subIdx + dir));
    else if (state.view === 'library' || state.view === 'apps' || state.view === 'about') state.subIdx = Math.max(0, Math.min(1, state.subIdx + dir));
    else if (state.view === 'settings' || state.view === 'legal') {
        if (state.view === 'settings') state.subIdx = Math.max(0, Math.min(2, state.subIdx + dir));
        else state.legalIdx = Math.max(0, Math.min(2, state.legalIdx + dir));
    } else if (state.view === 'audio') state.audioIdx = Math.max(0, Math.min(2, state.audioIdx + dir));
    else if (state.view === 'theme') {
        state.themeIdx = (state.themeIdx + dir + THEME_IDS.length) % THEME_IDS.length;
        syncUI();
    }
}

function adjustAudio(delta) {
    audio.playSFX('nav');
    if (state.audioIdx === 0) {
        audio.isMusicOn = !audio.isMusicOn;
        audio.isMusicOn ? audio.startBGM() : audio.stopBGM();
    } else if (state.audioIdx === 1) {
        audio.isSFXOn = !audio.isSFXOn;
    } else {
        audio.masterVolume = Math.max(0, Math.min(100, audio.masterVolume + delta * 10));
        audio.updateBGMVolume();
    }
    syncUI();
}

function confirmSelection() {
    audio.playSFX('select');
    if (state.view === 'main-menu') {
        changeView(['games', 'library', 'apps', 'settings'][state.menuIdx]);
    } else if (state.view === 'games') {
        launchGame(state.subIdx);
    } else if (state.view === 'library') {
        changeView(state.subIdx === 0 ? 'blog' : 'legal');
    } else if (state.view === 'apps') {
        changeView(state.subIdx === 0 ? 'contact' : 'about');
    } else if (state.view === 'settings') {
        changeView(['audio', 'controls', 'theme'][state.subIdx]);
    } else if (state.view === 'about') {
        changeView(state.subIdx === 0 ? 'careers' : 'legal');
    } else if (state.view === 'legal') {
        changeView(['privacy', 'terms', 'license'][state.legalIdx]);
    } else if (state.view === 'theme') {
        syncUI();
    }
}

function triggerButton(key) {
    unlockAudio();
    if (wakeIfSleeping()) return;
    pet.triggerReaction('press', state.view);

    if (key === 'A') {
        if (state.view === 'game-active') handleGameInput('A');
        else confirmSelection();
    } else if (key === 'B') {
        if (state.view === 'game-active') {
            handleGameInput('B');
            return;
        }
        const back = backNavigationMap[state.view];
        if (back) {
            audio.playSFX('back');
            changeView(back);
        }
    } else if (key === 'X') {
        if (state.view === 'game-active') handleGameInput('START');
        else confirmSelection();
    } else if (key === 'Y' || key === 'L') {
        audio.playSFX('nav');
        state.themeIdx = (state.themeIdx + 1) % THEME_IDS.length;
        syncUI();
    } else if (key === 'R') {
        state.leverPos = state.leverPos === 2 ? 1 : 2;
        audio.playSFX(state.leverPos === 2 ? 'select' : 'back');
        syncUI();
    }
}

function triggerDirection(dir) {
    unlockAudio();
    if (wakeIfSleeping()) return;
    if (dir === 'UP') moveVertical(-1);
    else if (dir === 'DOWN') moveVertical(1);
    else if (dir === 'LEFT') {
        pet.triggerReaction('press', state.view);
        if (state.view === 'game-active') {
            if (!gameEngine.supportsHeld()) handleGameInput('LEFT');
        } else if (state.view === 'audio') adjustAudio(-1);
        else if (state.view === 'theme') {
            audio.playSFX('nav');
            state.themeIdx = (state.themeIdx - 1 + THEME_IDS.length) % THEME_IDS.length;
            syncUI();
        }
    } else if (dir === 'RIGHT') {
        pet.triggerReaction('press', state.view);
        if (state.view === 'game-active') {
            if (!gameEngine.supportsHeld()) handleGameInput('RIGHT');
        } else if (state.view === 'audio') adjustAudio(1);
        else if (state.view === 'theme') {
            audio.playSFX('nav');
            state.themeIdx = (state.themeIdx + 1) % THEME_IDS.length;
            syncUI();
        } else {
            confirmSelection();
        }
    }
}

// ==========================================================================
// Initialize Photorealistic 3D M-01 Scene
// ==========================================================================
const m01 = new M01Scene(document.getElementById('m01-canvas'), {
    onButtonDown(key) {
        triggerButton(key);
    },
    onDirectionDown(dir) {
        if (state.view === 'game-active' && (dir === 'LEFT' || dir === 'RIGHT') && gameEngine.supportsHeld()) {
            unlockAudio();
            if (wakeIfSleeping()) return;
            gameEngine.setHeld(dir, true);
        } else {
            triggerDirection(dir);
        }
    },
    onDirectionUp(dir) {
        if (dir === 'LEFT' || dir === 'RIGHT') {
            gameEngine.setHeld(dir, false);
        }
    },
    onLeverClick() {
        unlockAudio();
        state.leverPos = (state.leverPos + 1) % 3;
        if (state.leverPos === 0) audio.stopBGM();
        else {
            audio.playSFX(state.leverPos === 2 ? 'select' : 'nav');
            if (audio.isMusicOn && !audio.bgmInterval) audio.startBGM();
            setGuideVisible(false, true);
        }
        syncUI();
    },
    onMascotClick() {
        unlockAudio();
        if (wakeIfSleeping()) return;
        state.mascotBoostUntil = performance.now() + 1400;
        pet.triggerReaction('press', state.view);
        audio.playSFX('select');
    },
    onRomBayClick() {
        unlockAudio();
        if (wakeIfSleeping()) return;
        audio.playSFX('select');
        state.romIdx = (state.romIdx + 1) % ROM_CARTS.length;
        const cart = ROM_CARTS[state.romIdx];
        if (cart.gameIdx === -1) {
            gameEngine.stop();
            changeView('main-menu');
        } else {
            launchGame(cart.gameIdx);
        }
    },
    onWheel(dir) {
        unlockAudio();
        if (state.view === 'audio') {
            state.audioIdx = 2;
            adjustAudio(-dir);
        } else {
            moveVertical(dir);
        }
    },
    onMenuRowClick(idx) {
        unlockAudio();
        if (wakeIfSleeping()) return;
        if (state.view === 'main-menu') state.menuIdx = idx;
        else if (state.view === 'legal') state.legalIdx = idx;
        else if (state.view === 'theme') {
            state.themeIdx = idx;
            audio.playSFX('select');
            syncUI();
            return;
        } else state.subIdx = idx;
        confirmSelection();
    },
    onOrbitDrag() {
        dockAngleBtns.forEach(b => b.classList.remove('is-active'));
    }
});

// Dock buttons
dockAngleBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        audio.playSFX('nav');
        m01.setPreset(btn.dataset.angle);
        setActiveDockAngle(btn.dataset.angle);
    });
});

dockThemeBtn?.addEventListener('click', () => {
    audio.playSFX('nav');
    state.themeIdx = (state.themeIdx + 1) % THEME_IDS.length;
    syncUI();
});

dockSfxBtn?.addEventListener('click', () => {
    audio.isSFXOn = !audio.isSFXOn;
    if (!audio.isSFXOn) {
        audio.isMusicOn = false;
        audio.stopBGM();
    } else {
        audio.playSFX('select');
    }
    syncUI();
});

dockHelpBtn?.addEventListener('click', () => {
    const opening = guideCardEl ? guideCardEl.hidden : false;
    setGuideVisible(opening, false);
});

guidePowerBtn?.addEventListener('click', powerOnFromGuide);
guideDismissBtn?.addEventListener('click', () => setGuideVisible(false, true));
guideCloseBtn?.addEventListener('click', () => setGuideVisible(false, true));

// Keyboard mapping (matches README + M-01 shortcuts)
const KEY_MAP = {
    ArrowUp: { type: 'dir', val: 'UP' },
    w: { type: 'dir', val: 'UP' },
    W: { type: 'dir', val: 'UP' },
    ArrowDown: { type: 'dir', val: 'DOWN' },
    s: { type: 'dir', val: 'DOWN' },
    S: { type: 'dir', val: 'DOWN' },
    ArrowLeft: { type: 'dir', val: 'LEFT' },
    a: { type: 'dir', val: 'LEFT' },
    A: { type: 'dir', val: 'LEFT' },
    ArrowRight: { type: 'dir', val: 'RIGHT' },
    d: { type: 'dir', val: 'RIGHT' },
    D: { type: 'dir', val: 'RIGHT' },
    z: { type: 'btn', val: 'A' },
    Z: { type: 'btn', val: 'A' },
    x: { type: 'btn', val: 'B' },
    X: { type: 'btn', val: 'B' },
    Escape: { type: 'btn', val: 'B' },
    Enter: { type: 'btn', val: 'X' },
    ' ': { type: 'btn', val: 'X' },
    Shift: { type: 'btn', val: 'Y' },
    c: { type: 'btn', val: 'Y' },
    C: { type: 'btn', val: 'Y' }
};

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && guideCardEl && !guideCardEl.hidden && state.leverPos === 0) {
        e.preventDefault();
        setGuideVisible(false, true);
        return;
    }
    if (e.key === 'Tab') {
        e.preventDefault();
        audio.playSFX('nav');
        const next = m01.activePreset === 'rear' ? 'hero-left' : 'rear';
        m01.setPreset(next);
        setActiveDockAngle(next);
        return;
    }
    if (e.key === '[') {
        m01.nudgeWheel(-1);
        moveVertical(-1);
        return;
    }
    if (e.key === ']') {
        m01.nudgeWheel(1);
        moveVertical(1);
        return;
    }
    const mapped = KEY_MAP[e.key];
    if (!mapped) return;
    e.preventDefault();

    if (mapped.type === 'dir') {
        m01.setDiscTilt(mapped.val, true);
        if (state.view === 'game-active' && (mapped.val === 'LEFT' || mapped.val === 'RIGHT') && gameEngine.supportsHeld() && state.leverPos !== 0) {
            if (!e.repeat) gameEngine.setHeld(mapped.val, true);
            return;
        }
        triggerDirection(mapped.val);
    } else {
        m01.pressButton(mapped.val, true);
        triggerButton(mapped.val);
    }
});

window.addEventListener('keyup', (e) => {
    const mapped = KEY_MAP[e.key];
    if (!mapped) return;
    if (mapped.type === 'dir') {
        m01.setDiscTilt(mapped.val, false);
        if (mapped.val === 'LEFT' || mapped.val === 'RIGHT') {
            gameEngine.setHeld(mapped.val, false);
        }
    } else {
        m01.pressButton(mapped.val, false);
    }
});

window.addEventListener('blur', () => {
    gameEngine.setHeld('LEFT', false);
    gameEngine.setHeld('RIGHT', false);
    m01.setDiscTilt(null, false);
    ['A', 'B', 'X', 'Y', 'L', 'R'].forEach(k => m01.pressButton(k, false));
});

// ==========================================================================
// Main Animation Loop (Syncs Live OLED Screen + Mascot + 3D Studio Render)
// ==========================================================================
setGuideVisible(isFirstVisit, false);
syncUI();

function frame(now) {
    const snap = getScreenSnapshot();
    m01.updateScreen(snap);

    const mirrorText = petAvatarMirror ? petAvatarMirror.textContent : '';
    m01.updateMascot(now, {
        sleeping: state.leverPos === 0,
        happy: state.mascotBoostUntil > now || mirrorText.includes('^'),
        blink: mirrorText.includes('-_•'),
        game: state.view === 'game-active',
        turbo: state.leverPos === 2
    });

    m01.renderFrame(now);
    requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
