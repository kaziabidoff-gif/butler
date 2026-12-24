import { OWNER_TITLE } from "@talorys/shared";

/** The theme's lines. One short line a screen; errors, dates and permissions stay plain. */
export const WORDS = {
  todayFirst: "The fog bows,",
  todaySecond: `${OWNER_TITLE}.`,
  star: "Touch the star to ask",
  chat: "Ask.",
  tasks: "Your will.",
  login: "Speak the word.",
  enter: "Enter",
  approval: "Your word is law.",
  allow: "Allow",
  deny: "Deny",
  finding: "Finding your answer",
  answering: "Answering",
  noUndo: "This can't be undone.",
  more: "Beyond.",
};

/** The headings of the pages inside More, by their address. */
export const DEEP_LINES: Record<string, string> = {
  "/projects": "Your works.",
  "/notes": "Your words.",
  "/memory": "What I know of you.",
  "/automations": "What never sleeps.",
  "/events": "What came in.",
  "/settings": "Your law.",
};
