const CHANNEL = "ctrl-role-change";

/** Tells every open tab, this one included, that the role in use has changed. */
export function announceRoleChange() {
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage(null);
  channel.close();
}

/** Returns a function that stops listening. */
export function onRoleChange(listener: () => void) {
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = listener;
  return () => channel.close();
}
