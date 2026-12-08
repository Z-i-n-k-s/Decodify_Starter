import Phaser from 'phaser';
import { AUDIO_KEY } from '@/config/game';
import { SFX } from '@/content/assets';
import { bus } from '@/core/EventBus';

/**
 * Tiny sound front-end.
 *
 * - Every call is guarded: a missing file or a blocked AudioContext is silent,
 *   never an exception.
 * - Mute is persisted, toggled with `M` from any scene that calls `bindMuteKey`.
 * - Music starts on the first user gesture, so browsers never block it.
 */
class AudioManager {
  muted = false;
  private music?: Phaser.Sound.BaseSound;
  /** The story intro's own track. While it plays, the game music is paused. */
  private storyTrack?: Phaser.Sound.BaseSound;
  private runLoop?: Phaser.Sound.BaseSound;

  constructor() {
    try {
      if (typeof localStorage !== 'undefined') this.muted = localStorage.getItem(AUDIO_KEY) === 'muted';
    } catch {
      // private mode: keep the default
    }
  }

  play(scene: Phaser.Scene, key: string, config: Phaser.Types.Sound.SoundConfig = {}): void {
    if (this.muted || !scene.cache.audio.exists(key)) return;
    try {
      scene.sound.play(key, { volume: 0.5, ...config });
    } catch {
      // audio is decoration; never let it break the game
    }
  }

  /**
   * Sword swish, synthesised (no sound file needed): a short burst of noise
   * through a band-pass filter that sweeps downward.
   */
  whoosh(scene: Phaser.Scene): void {
    if (this.muted) return;
    const manager = scene.sound as Phaser.Sound.WebAudioSoundManager;
    const ctx = manager.context;
    if (!ctx || typeof ctx.createBuffer !== 'function') return;
    try {
      const length = Math.floor(ctx.sampleRate * 0.16);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.2;
      const now = ctx.currentTime;
      filter.frequency.setValueAtTime(2600, now);
      filter.frequency.exponentialRampToValueAtTime(500, now + 0.15);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      source.connect(filter).connect(gain).connect(manager.destination);
      source.start(now);
    } catch {
      // decoration only
    }
  }

  /** Start the background track once. Safe to call from every scene. */
  /** Story intro: pause the game music and loop `key` instead. */
  startStoryMusic(scene: Phaser.Scene, key: string): void {
    if (this.storyTrack || !scene.cache.audio.exists(key)) return;
    if (this.music?.isPlaying) this.music.pause();
    try {
      this.storyTrack = scene.sound.add(key, { loop: true, volume: 0.4 });
      if (!this.muted) this.storyTrack.play();
    } catch {
      this.storyTrack = undefined;
    }
  }

  /** Story over: stop its track and bring the game music back (unless muted). */
  stopStoryMusic(scene: Phaser.Scene): void {
    this.storyTrack?.stop();
    this.storyTrack?.destroy();
    this.storyTrack = undefined;
    if (!this.music) {
      this.startMusic(scene);
      return;
    }
    if (this.muted) return;
    if (this.music.isPaused) this.music.resume();
    else if (!this.music.isPlaying) this.music.play();
  }

  startMusic(scene: Phaser.Scene): void {
    if (this.music || !scene.cache.audio.exists(SFX.music)) return;
    try {
      this.music = scene.sound.add(SFX.music, { loop: true, volume: 0.28 });
      if (!this.muted) this.music.play();
    } catch {
      this.music = undefined;
    }
  }

  /** Footstep loop: on while running on the ground, off otherwise. */
  setRunning(scene: Phaser.Scene, running: boolean): void {
    if (running && !this.muted) {
      if (!this.runLoop && scene.cache.audio.exists(SFX.run)) {
        try {
          this.runLoop = scene.sound.add(SFX.run, { loop: true, volume: 0.22 });
        } catch {
          return;
        }
      }
      if (this.runLoop && !this.runLoop.isPlaying) this.runLoop.play();
    } else if (this.runLoop?.isPlaying) {
      this.runLoop.stop();
    }
  }

  /** Forget scene-bound sounds (the run loop belongs to the game scene). */
  releaseScene(): void {
    this.runLoop?.destroy();
    this.runLoop = undefined;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(AUDIO_KEY, this.muted ? 'muted' : 'on');
    } catch {
      // ignore
    }
    // During the story intro, mute/unmute its track; the game music stays paused.
    const track = this.storyTrack ?? this.music;
    if (track) {
      if (this.muted) track.pause();
      else if (track.isPaused) track.resume();
      else if (!track.isPlaying) track.play();
    }
    if (this.muted) this.runLoop?.stop();
    bus.emit('audio:muted', { muted: this.muted });
    return this.muted;
  }

  bindMuteKey(scene: Phaser.Scene): void {
    scene.input.keyboard?.on('keydown-M', () => this.toggleMute());
  }
}

export const audio = new AudioManager();
