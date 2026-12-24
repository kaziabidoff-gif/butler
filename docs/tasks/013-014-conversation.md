# 013 Hands-free conversation, 014 Evening push

Status: in progress. Branch `feat/conversation`. Not to be merged, deployed or pushed.

## 013 How it works

One tap starts a conversation: listen, think, speak, listen again.

- **End of speech** is found in the browser from the sound level (`apps/web/src/butler/talk/vad.ts`). The noise floor is the quietest level in the last 2.5 s. `SILENCE_MS` (900) ends a turn. A clip with under 0.25 s of speech is dropped. Only the speech is uploaded, with 0.3 s before and 0.2 s after.
- **One microphone stream** for the whole conversation. Its track is switched off while the app thinks and speaks.
- **Memory** of the last 6 turns lives only in the Durable Object's memory, keyed by a conversation id the app makes. It is never written down.
- **Answers** arrive as a stream of lines, so the first sentence is spoken while the rest is written. Due today, tomorrow, this week and overdue are answered by code.
- **Ends** on "that's all", "stop" or "goodbye", on End, after 30 s of silence, after 10 minutes, or when the app is hidden. Every way closes the microphone. "Thank you" alone is ignored.
- **Limits** stay: 6 recordings a minute, the daily AI limit, 1.1 MB, 30 s a turn.
- **Timing** of each step is shown under the answer, so it can be read on the real phone. Nothing is stored.

## 014

The evening push also names tasks due later that night: "Mr. Fool, tonight: ... Tomorrow: ... Overdue: ...".
