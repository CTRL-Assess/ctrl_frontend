/**
 * Candidate-facing wording for the call stages, taken verbatim from the
 * finalised CTRL component (index.html#landing and client.mjs showLanding /
 * update in the CTRL-CS-2026-12-04-01 handover). Do not reword without
 * written CTRL approval: the text audit compares these strings literally.
 */

/** 0 = practice, 1 = assessed call one, 2 = assessed call two. */
export type CallNumber = 0 | 1 | 2;

export const CALL_COPY: Record<CallNumber, {
  title: string;
  intro: string;
  prompt: string;
  ready: string;
  confirm: string;
}> = {
  0: {
    title: "Practice call",
    intro: "This is a chance to get comfortable with the incident log. Your practice call is unscored.",
    prompt: "Click Next to start practice call.",
    ready: "When you are ready, click Next to begin the practice call.",
    confirm: "Are you ready for your practice attempt?",
  },
  1: {
    title: "Assessed call 1",
    intro: "Your previous log is complete. Take a moment to settle before the next call.",
    prompt: "Click Next to start call one.",
    ready: "When you are ready, click Next to begin assessed call one.",
    confirm: "Are you ready for assessed call one?",
  },
  2: {
    title: "Assessed call 2",
    intro: "Your previous log is complete. Take a moment to settle before the next call.",
    prompt: "Click Next to start call two.",
    ready: "When you are ready, click Next to begin assessed call two.",
    confirm: "Are you ready for assessed call two?",
  },
};

export const LANDING_STEPS = [
  { lead: "1. Get comfortable.", text: "Check your volume. The instructions you have read apply to this call." },
  { lead: "2. Choose Next when you are ready.", text: "Confirm that you are ready. Your incident log will then open, with five seconds to settle in before the recording starts." },
  { lead: "3. Listen and record.", text: "After the call, you will have one minute to check your entries. The time bars will guide you." },
] as const;

export const CONFIRM_DESCRIPTION = "Your incident log will open. You will have five seconds before the recording begins.";

export const COUNTDOWN_COPY = {
  title: "Your incident log is ready.",
  detail: "Settle in. The recording starts in…",
} as const;

export const PHASE_COPY = {
  countdown: { title: "Get ready", detail: "Your incident log is open. The recording will begin after the five-second countdown." },
  instructions: { title: "Spoken instructions", detail: "Listen to the instructions. The incident log will open for typing when the call starts." },
  call: { title: "Call in progress", detail: "Record relevant information in the incident log." },
  transition: { title: "Call complete", detail: "Take a breath. Your one-minute review will begin with the spoken prompt." },
  review: { title: "Review your incident log", detail: "You have one minute after the call to review and complete your entries." },
  warning: { title: "Review your incident log", detail: "Ten seconds remaining." },
  closed: { title: "Time ended · log locked", detail: "Listen to the closing instruction. Next will then become available." },
  done: { title: "Log complete", detail: "Your entries are locked. Select Next when you are ready." },
  // client.mjs: an interrupted call is closed, never complete.
  interrupted: { title: "Call interrupted", detail: "Your entries are saved, but this call cannot be resumed. Return to welcome and contact your assessment organiser before starting another test." },
  // Practice only: the same first sentence; the practice can run again.
  practiceInterrupted: { title: "Call interrupted", detail: "Your entries are saved, but this call cannot be resumed." },
} as const;

/** Page 10 (client.mjs #complete), without the results it showed in the prototype. */
export const COMPLETE_COPY = {
  eyebrow: "All three calls complete",
  title: "Your test is complete.",
  detail: "Your assessed logs are now locked. Practice is unscored.",
} as const;

export const NEXT_CALL_LABEL = "Click here to move onto the next call";
export const FINISH_LABEL = "Click here to finish the assessment";

export const SOUND_CHECK = {
  label: "Check my sound",
  playing: "You should hear a short tone. Adjust your volume until it feels comfortable.",
  failed: "Sound could not start. Please check your browser and sound settings.",
} as const;

/** Plays the reference sound check: a soft 440 Hz tone for 0.6 seconds. */
export async function playSoundCheck(): Promise<boolean> {
  try {
    const context = new AudioContext();
    await context.resume();
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.frequency.value = 440;
    gain.gain.setValueAtTime(0, context.currentTime);
    gain.gain.linearRampToValueAtTime(0.08, context.currentTime + 0.03);
    gain.gain.linearRampToValueAtTime(0, context.currentTime + 0.6);
    tone.connect(gain).connect(context.destination);
    tone.start();
    tone.stop(context.currentTime + 0.65);
    tone.onended = () => void context.close();
    return true;
  } catch {
    return false;
  }
}

/**
 * Transcript of the worked example (onboarding-content.mjs demoClips), used
 * when the readiness payload does not carry its own. Captions do not replace
 * it: candidates can read every turn without playing the video.
 */
export const EXAMPLE_TRANSCRIPT: ReadonlyArray<{ role: string; text: string }> = [
  { role: "Guide", text: "Here is a short example. Listen to the caller, then watch the details go into the incident log. This example is not part of your assessment." },
  { role: "Operator", text: "Hello Police, What is your emergency?" },
  { role: "Caller", text: "Someone has just stolen my bag. I am outside number eight Oak Road, in Bromley." },
  { role: "Guide", text: "In incident details, enter eight as the building number, Oak Road as the street, and Bromley as the town. In Notes, record that the bag has just been stolen and the caller is outside. Record all relevant information you hear, keeping the details clear and accurate. You can use shorthand or bullet points rather than full sentences, but make sure they preserve the meaning and detail." },
  { role: "Operator", text: "Can I take your name, please?" },
  { role: "Caller", text: "Sam Reed." },
  { role: "Guide", text: "Now choose caller information and enter Sam Reed in the name field. The heading and the area you are using are highlighted. The details stay in place when you move to another section." },
  { role: "Guide", text: "That is the end of the example. You can replay it, read the instructions, or continue to the walkthrough and try the log yourself." },
];
