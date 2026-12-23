export class AudioManager {
    constructor() {
        this.audioCtx = null;
        this.bgmGainNode = null;
        this.bgmInterval = null;
        this.isMusicOn = true;
        this.isSFXOn = true;
        this.masterVolume = 60;
    }

    initAudioContext() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        if (!this.audioCtx) {
            this.audioCtx = new AudioCtx();
        }
        if (this.audioCtx.state === 'suspended') {
            this.audioCtx.resume().catch(() => {});
        }
        return true;
    }

    playSFX(type) {
        if (!this.isSFXOn) return;
        const effectiveVol = (this.masterVolume / 100) * 0.15;
        if (effectiveVol <= 0) return;

        const presets = {
            nav: { start: 320, end: 160, dur: 0.05 },
            select: { start: 440, end: 880, dur: 0.08 },
            back: { start: 520, end: 260, dur: 0.08 }
        };
        const preset = presets[type];
        if (!preset || !this.initAudioContext()) return;

        const now = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();

        osc.type = 'square';
        gain.gain.setValueAtTime(effectiveVol, now);
        osc.frequency.setValueAtTime(preset.start, now);
        osc.frequency.exponentialRampToValueAtTime(preset.end, now + preset.dur);
        gain.gain.exponentialRampToValueAtTime(0.001, now + preset.dur);

        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + preset.dur);
    }

    startBGM() {
        if (!this.isMusicOn) return;
        if (!this.initAudioContext()) return;
        this.stopBGM();

        const notes = [261.63, 329.63, 392.00, 523.25, 392.00, 329.63];
        let noteIdx = 0;

        this.bgmGainNode = this.audioCtx.createGain();
        this.bgmGainNode.gain.setValueAtTime((this.masterVolume / 100) * 0.05, this.audioCtx.currentTime);
        this.bgmGainNode.connect(this.audioCtx.destination);

        this.bgmInterval = setInterval(() => {
            if (!this.isMusicOn || this.masterVolume <= 0 || !this.audioCtx || this.audioCtx.state !== 'running') {
                return;
            }
            const now = this.audioCtx.currentTime;
            const osc = this.audioCtx.createOscillator();
            const noteGain = this.audioCtx.createGain();
            osc.type = 'triangle';
            osc.frequency.value = notes[noteIdx];

            noteGain.gain.setValueAtTime((this.masterVolume / 100) * 0.04, now);
            noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

            osc.connect(noteGain);
            noteGain.connect(this.bgmGainNode);

            osc.start(now);
            osc.stop(now + 0.18);

            noteIdx = (noteIdx + 1) % notes.length;
        }, 200);
    }

    stopBGM() {
        if (this.bgmInterval) {
            clearInterval(this.bgmInterval);
            this.bgmInterval = null;
        }
        if (this.bgmGainNode) {
            this.bgmGainNode.disconnect();
            this.bgmGainNode = null;
        }
    }

    updateBGMVolume() {
        if (this.bgmGainNode && this.audioCtx) {
            this.bgmGainNode.gain.setValueAtTime((this.masterVolume / 100) * 0.05, this.audioCtx.currentTime);
        }
    }
}