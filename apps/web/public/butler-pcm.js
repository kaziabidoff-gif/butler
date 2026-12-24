// Hands the microphone's samples to the page in small blocks. It writes no sound.
class ButlerPcm extends AudioWorkletProcessor {
  buffer = new Float32Array(2048);
  filled = 0;

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (const sample of input) {
      this.buffer[this.filled++] = sample;
      if (this.filled === this.buffer.length) {
        this.port.postMessage(this.buffer.slice());
        this.filled = 0;
      }
    }
    return true;
  }
}

registerProcessor("butler-pcm", ButlerPcm);
