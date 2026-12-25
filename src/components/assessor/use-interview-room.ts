"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { InterviewRoom } from "@/lib/interviews/room";

/** Opens an interview and keeps this screen up to date until it's left. */
export function useInterviewRoom(interviewId: string) {
  const [room] = useState(() => new InterviewRoom(interviewId));
  const state = useSyncExternalStore(room.subscribe, room.getState, room.getState);
  useEffect(() => room.start(), [room]);
  return { room, ...state };
}
