# 013 Hands-free conversation, 014 Evening push

Status: built and tested, 2026-12-24. Branch `feat/conversation`. Not to be merged, deployed or pushed.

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

## 013b The star follows me across pages

- The conversation is held in `AppShell` (`butler/talk/Conversation.tsx`), above the pages.
- There is one star element. It is moved between Today's large place and a strip above the tab bar, and glides 350 ms by transform (a fade with Reduce Motion). The full-screen voice view from 007 is gone.
- The strip is its own row, so it covers no button, field or keyboard. It can be dragged left or right; the side is kept in `localStorage`.
- Other stars are hidden while a conversation runs.
- Chat has a star button beside the text box.
- End, Close, sign-out, locking the phone and leaving the app all close the microphone.

## Checked, and how

- `npm test`: end of speech, noise, no self-hearing, interrupting, every ending, follow-ups, one shared conversation, the evening push.
- By a script in headless Chrome with a recorded voice and a sample server, not part of `npm test` (there is no DOM testing library): every page while listening, thinking and speaking; one microphone; each sentence spoken once; typed text kept; the glide at 4x slower processor (median frame 17 ms, longest 33 ms; it starts later while the page draws).
- Not checked: a real iPhone, real Whisper and model times.
