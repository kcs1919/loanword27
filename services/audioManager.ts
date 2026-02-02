class AudioManager {
  private context: AudioContext | null = null;

  // Singleton accessor
  private getContext(): AudioContext {
    if (!this.context) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      this.context = new Ctx();
    }
    return this.context;
  }

  /**
   * Initialize and unlock the AudioContext on the first user interaction.
   * Plays a tiny silent buffer to "warm up" the audio engine.
   */
  public async unlock(): Promise<void> {
    try {
      const ctx = this.getContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      // Play a silent buffer to bless the context
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      
      console.log("AudioContext unlocked");
    } catch (e) {
      console.warn("Audio unlock failed:", e);
    }
  }

  /**
   * Starts a silent oscillator to hold the audio session open.
   * Returns a function to stop this oscillator.
   */
  public startKeepAlive(): () => void {
    try {
      const ctx = this.getContext();
      if (ctx.state === 'suspended') ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      gain.connect(ctx.destination);

      // 440Hz but virtually silent volume. 
      // Zero volume (0) sometimes causes iOS to optimize it away, so we use a tiny epsilon.
      osc.frequency.value = 440; 
      gain.gain.value = 0.0001; 

      osc.start();

      return () => {
        // Smooth stop to prevent clicking
        try {
            const now = ctx.currentTime;
            gain.gain.setValueAtTime(gain.gain.value, now);
            gain.gain.linearRampToValueAtTime(0, now + 0.1);
            osc.stop(now + 0.1);
            setTimeout(() => {
                osc.disconnect();
                gain.disconnect();
            }, 200);
        } catch(e) {}
      };
    } catch (e) {
      return () => {};
    }
  }

  /**
   * Decodes and plays a Data URI (Base64 WAV/MP3) using Web Audio API.
   */
  public async playDataUri(dataUri: string): Promise<void> {
    const ctx = this.getContext();
    if (ctx.state === 'suspended') await ctx.resume();

    // Convert Base64 Data URI to ArrayBuffer
    const response = await fetch(dataUri);
    const arrayBuffer = await response.arrayBuffer();

    // Decode (handles resampling automatically)
    // Note: We use the promise syntax, but wrap it for safety on older webkits if needed
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);

    return new Promise((resolve, reject) => {
      try {
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(ctx.destination);
        source.onended = () => resolve();
        source.start(0);
      } catch (e) {
        reject(e);
      }
    });
  }
}

export const audioManager = new AudioManager();
