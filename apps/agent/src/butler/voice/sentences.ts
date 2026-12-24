/** Cuts streamed text into sentences as soon as each one is complete. */

/** A full stop after these does not end a sentence. */
const ABBREVIATION = /(?:\b(?:mr|mrs|ms|dr|st|vs|etc|e\.g|i\.e|a\.m|p\.m)|^\s*\d+)\.$/i;

export function createSentences() {
  let text = "";
  return {
    push(delta: string): string[] {
      text += delta;
      const done: string[] = [];
      // An end is punctuation followed by a space, so "3.30" and an unfinished stream are safe.
      const end = /[.!?]+["')\]]*(?=\s)/g;
      let start = 0;
      for (let match = end.exec(text); match; match = end.exec(text)) {
        const sentence = text.slice(start, end.lastIndex);
        if (ABBREVIATION.test(sentence)) continue;
        done.push(sentence.trim());
        start = end.lastIndex;
      }
      text = text.slice(start);
      return done;
    },
    rest(): string {
      const last = text.trim();
      text = "";
      return last;
    },
  };
}
