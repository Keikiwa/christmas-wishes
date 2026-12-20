import { EVENTS } from '../core/events.js';
import scores from './pianoScores.json';

/**
 * 圣诞贺卡音频管理器（支持 4 首高音质纯钢琴轮播 + 自由点歌 + 严格防多轨叠加）
 * - 默认顺序循环播放 config.media.playlist 中的 4 首纯钢琴实录 MP3；
 * - 支持自由切歌（0.4s 平滑淡出 -> 切换 -> 0.4s 平滑淡入）；
 * - 若通过本地定制面板上传自定义 MP3（config.media.bgmSrc），优先播放自定义单曲；
 * - 切后台自动暂停、返回前台轻柔恢复；保留 WebAudio 拆信/风铃/星尘轻拟真音效。
 */
export class AudioManager {
  constructor({ config, eventBus }) {
    this._config = config;
    this._bus = eventBus;

    this._playing = false;
    this._userMuted = false;
    this._wasPlayingBeforeHide = false;
    this._fadeDuration = 0.4;

    this._trackIndex = 0;
    this._audioEl = null;
    this._fadeRaf = null;
    this._sfxCtx = null;
    this._customSrc = config.media?.bgmSrc;
    this._songNodes = new Set();

    this._bindEvents();
  }

  getPlaylist() {
    if (this._config.media?.bgmSrc) {
      return [
        {
          id: 'custom-bgm',
          title: '自定义圣诞歌曲',
          artist: '本地上传',
          src: this._config.media.bgmSrc,
        },
      ];
    }
    return Array.isArray(this._config.media?.playlist) ? this._config.media.playlist : [];
  }

  _bindEvents() {
    this._bus.on(EVENTS.NOTE, note=>this._playNote(note));
    this._bus.on(EVENTS.GIFT_REVEALED, gift=>{
      this._playNote(gift.kind==='music'?{song:true}:{note:gift.index+2});
    });
    this._bus.on(EVENTS.TREE_STATE, ({lights,note})=>{
      const guide = note>=0;
      if (this._guide!==guide) {
        this._guide=guide;
        if (this._playing) this._fadeVolume(this._volume(),.24);
      }
      this._followMusic = lights===2;
      this._syncLights();
    });
    this._bus.on(EVENTS.CARD_REPLAY_REQUESTED,()=>this._endSong());
    this._bus.on(EVENTS.AUDIO_TOGGLE, () => this.toggle());

    this._bus.on(EVENTS.AUDIO_TRACK_SELECT, ({ index }) => {
      this.selectTrack(index);
    });

    this._bus.on(EVENTS.AUDIO_TRACK_NEXT, () => {
      const list = this.getPlaylist();
      if (list.length > 0) {
        this.selectTrack((this._trackIndex + 1) % list.length);
      }
    });

    this._bus.on(EVENTS.STAR_EASTER_EGG_TRIGGER, () => {
      if (this._playing && this._config.media?.enableSubtleSfx) {
        this._playWindChimeSfx();
      }
    });

    this._bus.on(EVENTS.SNOW_BURST_TRIGGER, () => {
      if (this._playing && this._config.media?.enableSubtleSfx) {
        this._playSparkleSfx();
      }
    });

    this._bus.on(EVENTS.CONFIG_UPDATED, (nextConfig) => {
      const prevCustom = this._customSrc;
      this._config = nextConfig;
      this._customSrc = nextConfig.media?.bgmSrc;
      if (prevCustom !== nextConfig.media?.bgmSrc) {
        this._trackIndex = 0;
        if (this._playing) {
          this._playTrackAt(0);
        } else {
          this._audioEl?.removeAttribute('src');
          this._emitState();
        }
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this._endSong();
        this._wasPlayingBeforeHide = this._playing;
        if (this._playing) {
          this._playing = false;
          cancelAnimationFrame(this._fadeRaf);
          this._audioEl.pause();
          this._syncLights();
        }
      } else if (this._wasPlayingBeforeHide && !this._userMuted) {
        this._wasPlayingBeforeHide = false;
        this._resumeCurrent();
      }
    });
  }

  unlockAndPlay() {
    this._userMuted = false;
    this._ensureSfxCtx();
    if (this._config.media?.enableSubtleSfx) {
      this._playUnsealSfx();
    }
    if (this._playing) {
      this._emitState();
      return;
    }
    this._playTrackAt(this._trackIndex);
  }

  toggle() {
    if (this._playing) {
      this._userMuted = true;
      this._pauseWithFade(true);
    } else {
      this._userMuted = false;
      this._resumeCurrent();
    }
  }

  selectTrack(index) {
    const list = this.getPlaylist();
    if (list.length === 0) return;
    const safeIdx = ((Number(index) || 0) % list.length + list.length) % list.length;
    this._userMuted = false;

    if (this._playing && this._audioEl && safeIdx !== this._trackIndex) {
      this._fadeVolume(0, 0.25, () => {
        this._trackIndex = safeIdx;
        this._playTrackAt(safeIdx);
      });
    } else {
      this._trackIndex = safeIdx;
      this._playTrackAt(safeIdx);
    }
  }

  _ensureAudioElement() {
    if (!this._audioEl) {
      this._audioEl = new Audio();
      this._audioEl.preload = 'none';
      this._audioEl.volume = 0;
      this._audioEl.addEventListener('ended', () => {
        const list = this.getPlaylist();
        if (list.length === 0) return;
        this._trackIndex = (this._trackIndex + 1) % list.length;
        this._playTrackAt(this._trackIndex);
      });
    }
    return this._audioEl;
  }

  _playTrackAt(index) {
    const list = this.getPlaylist();
    const track = list[index];
    if (!track?.src) {
      this._playing = false;
      this._emitState();
      return;
    }

    const audio = this._ensureAudioElement();
    const resolvedSrc = track.src.startsWith('data:')
      ? track.src
      : new URL(track.src, window.location.href).href;

    if (audio.src !== resolvedSrc) {
      audio.src = track.src;
      audio.currentTime = 0;
    }
    this._score = scores[track.src];
    if (!this._score && !this._analyser && /^(data:|blob:)/.test(track.src)) {
      const ctx=this._ensureSfxCtx();
      if (ctx) {
        this._analyser=ctx.createAnalyser();
        this._analyser.fftSize=512;
        this._bins=new Uint8Array(this._analyser.frequencyBinCount);
        ctx.createMediaElementSource(audio).connect(this._analyser).connect(ctx.destination);
      }
    }
    audio.volume = 0;

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          this._playing = true;
          this._fadeVolume(this._volume(), this._fadeDuration);
          this._emitState();
        })
        .catch(() => {
          this._playing = false;
          this._emitState();
          this._bus.emit(EVENTS.AUDIO_PLAY_FAILED);
        });
    } else {
      this._playing = true;
      this._fadeVolume(this._volume(), this._fadeDuration);
      this._emitState();
    }
  }

  _resumeCurrent() {
    if (this._audioEl && this._audioEl.src) {
      const p = this._audioEl.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          this._playing = true;
          this._fadeVolume(this._volume(), this._fadeDuration);
          this._emitState();
        }).catch(() => {
          this._playing = false;
          this._emitState();
          this._bus.emit(EVENTS.AUDIO_PLAY_FAILED);
        });
        return;
      }
    }
    this._playTrackAt(this._trackIndex);
  }

  _pauseWithFade(emitChange = true) {
    this._playing = false;
    if (this._audioEl) {
      this._fadeVolume(0, this._fadeDuration, () => {
        if (!this._playing && this._audioEl) {
          this._audioEl.pause();
        }
      });
    }
    if (emitChange) {
      this._emitState();
    }
  }

  _fadeVolume(targetVol, durationSec, onDone) {
    if (!this._audioEl) return;
    if (this._fadeRaf) window.cancelAnimationFrame(this._fadeRaf);
    const startVol = this._audioEl.volume;
    const startTime = performance.now();
    const durMs = Math.max(40, durationSec * 1000);

    const step = (now) => {
      const p = Math.min(1, (now - startTime) / durMs);
      if (this._audioEl) {
        this._audioEl.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * p));
      }
      if (p < 1) {
        this._fadeRaf = window.requestAnimationFrame(step);
      } else {
        this._fadeRaf = null;
        onDone?.();
      }
    };
    this._fadeRaf = window.requestAnimationFrame(step);
  }

  _emitState() {
    this._syncLights();
    const list = this.getPlaylist();
    this._bus.emit(EVENTS.AUDIO_STATE_CHANGED, {
      playing: this._playing,
      trackIndex: this._trackIndex,
      track: list[this._trackIndex] || null,
      playlist: list,
    });
  }

  _syncLights() {
    cancelAnimationFrame(this._beatFrame);
    if (!this._playing || !this._followMusic) {
      this._bus.emit(EVENTS.BEAT,0);
      return;
    }
    const tick = ()=>{
      const t = this._audioEl.currentTime*20;
      let energy=0;
      if (this._score) {
        const i=Math.floor(t), f=t-i;
        energy=((1-f)*parseInt(this._score[i]||'0',16)+f*parseInt(this._score[i+1]||'0',16))/15;
      } else if (this._analyser) {
        this._analyser.getByteFrequencyData(this._bins);
        for(let i=1;i<=12;i++) energy+=this._bins[i]/(12*200);
      }
      this._bus.emit(EVENTS.BEAT,energy);
      this._beatFrame=requestAnimationFrame(tick);
    };
    tick();
  }

  _volume() {
    return this._guide || this._songNodes.size ? .14 : .76;
  }

  _endSong() {
    if (!this._songNodes.size) return;
    for (const osc of this._songNodes) osc.stop();
    this._songNodes.clear();
    if (this._playing) this._fadeVolume(this._volume(),.35);
  }

  _playNote({note,whistle,song}) {
    const ctx=this._ensureSfxCtx();
    if (!ctx) return;
    const pitch=[523.25,587.33,659.25,698.46,783.99,880,987.77,1046.50];
    const at=ctx.currentTime+.008;
    const tone=(hz,start,length,level)=>{
      const osc=ctx.createOscillator(), gain=ctx.createGain();
      osc.frequency.setValueAtTime(hz,start);
      if (whistle) {
        osc.frequency.linearRampToValueAtTime(hz*1.1,start+.085);
        osc.frequency.linearRampToValueAtTime(hz*.99,start+length);
      }
      const attack=whistle ? .08 : .006;
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(level,start+attack);
      if (whistle) gain.gain.setValueAtTime(level,start+length*.6);
      gain.gain.exponentialRampToValueAtTime(.0001,start+length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start+length+.01);
      if (song) {
        this._songNodes.add(osc);
        osc.onended=()=>{
          if(this._songNodes.delete(osc) && !this._songNodes.size && this._playing) {
            this._fadeVolume(this._volume(),.45);
          }
        };
      }
    };
    if (whistle) {
      for (const hz of [415,523,622]) {
        tone(hz,at,.33,.032);
        tone(hz,at+.4,.64,.032);
      }
      return;
    }
    if (song) this._endSong();
    const melody=song ? [0,2,4,7,6,4,2,1,3,5,4,2,0,4,1,2,0] : [note];
    melody.forEach((key,i)=>{
      const t=at+i*.29;
      tone(pitch[key],t,1.35,.105);
      tone(pitch[key]*2.01,t,.62,.036);
      tone(pitch[key]*3.97,t,.25,.019);
      if(song && i%4===0) tone(pitch[[0,2,3,4,0][i/4]]*.5,t,1.68,.07);
    });
    if (song && this._playing) this._fadeVolume(this._volume(),.16);
  }

  _ensureSfxCtx() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this._sfxCtx) this._sfxCtx = new AudioCtx();
    if (this._sfxCtx.state === 'suspended') this._sfxCtx.resume().catch(() => {});
    return this._sfxCtx;
  }

  _playUnsealSfx() {
    const ctx = this._ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 493.88, 587.33, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      g.gain.setValueAtTime(0.0001, now + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.045, now + idx * 0.055 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.55);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.6);
    });
  }

  _playWindChimeSfx() {
    const ctx = this._ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [783.99, 987.77, 1174.66, 1567.98].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      g.gain.setValueAtTime(0.0001, now + idx * 0.07);
      g.gain.exponentialRampToValueAtTime(0.05, now + idx * 0.07 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 0.72);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.78);
    });
  }

  _playSparkleSfx() {
    const ctx = this._ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1046.5, 1318.5, 1567.98].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      g.gain.setValueAtTime(0.0001, now + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.038, now + idx * 0.06 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + 0.42);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.48);
    });
  }
}
