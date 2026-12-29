"use client";

import { useSyncExternalStore } from "react";

const never = () => () => undefined;

/**
 * True while a page the server sent is first drawn, when it has to match what
 * the server drew. Don't start from anything already loaded until it's false.
 */
export const useFirstDraw = () => useSyncExternalStore(never, () => false, () => true);
