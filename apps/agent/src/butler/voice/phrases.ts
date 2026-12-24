const normalize = (text: string) =>
  text.toLowerCase().replace(/’/g, "'").replace(/[^a-z' ]+/g, " ").replace(/\s+/g, " ").trim();

/** The whole utterance must be a goodbye. "Thank you" alone is not one. */
const GOODBYE = /^(?:(?:ok|okay|no|alright) )?(?:that's all|thats all|that is all|stop|goodbye|good bye)(?: butler)?(?: for now)?(?: thanks| thank you)?$/;
/** What Whisper is known to make out of silence or noise. */
const FROM_SILENCE = /^(?:thank you|thanks|thank you very much|thanks for watching|thank you for watching|you|bye)$/;

export const endsConversation = (heard: string) => GOODBYE.test(normalize(heard));
export const isFromSilence = (heard: string) => FROM_SILENCE.test(normalize(heard)) || !/[a-z0-9]/i.test(heard);
