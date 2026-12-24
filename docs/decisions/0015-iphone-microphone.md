# 0015: on iPhone and iPad, a new microphone for every turn

Date: 2026-12-24. Task 019.

## Problem

WebKit bug 218815, back in iOS 27: `speechSynthesis.speak()` mutes the open microphone track. It never unmutes and still says it is live, so the screen says "Listening" and hears nothing.

## Decision

On iPhone and iPad only (told apart by the device name, since the fault cannot be detected in advance):

- the microphone is closed when the owner stops speaking, the audio session set to "playback", and both opened again after the voice, with "play-and-record" set before the microphone is asked for;
- "Listening" is shown only once sound that is not exactly zero arrives;
- a muted, ended or silent track is opened again once, then the conversation ends with "I lost the microphone. Tap the star.";
- a voice that never starts or never says it ended is cancelled after a time limit.

This replaces the one-stream rule of task 013 on those devices. Other browsers keep one stream.

A log of the last 5 turns (steps and times, no audio, no words) is kept in the browser's local storage and shown under Settings > Voice.

## Upstream edit

`apps/web/src/pages/SettingsPage.tsx`: a "Voice" tab that renders `butler/pages/VoiceSettings.tsx`. Its label is not in the translation files.
