import type { SeatSlot } from "@/hooks/use-client-portal";
import type { ClientHiringManagerSeat, ClientPerson, ClientPortalUser } from "@/types/client-portal";

export type EmptySeat = Extract<SeatSlot, { type: "empty" }>;

/** One person, with everything they do here. They can have several roles. */
export type TeamMember = {
  /** What opens them. Any of `ids` does, as each role has its own. */
  id: string;
  ids: readonly string[];
  name: string;
  email: string;
  /** Hasn't joined in any role yet. */
  invited: boolean;
  /** At least one invitation ran out. */
  expired: boolean;
  manager?: ClientHiringManagerSeat;
  /** The seat they've been invited to. */
  seatInvite?: EmptySeat;
  user?: ClientPortalUser;
  assessor?: ClientPerson;
};

export const seatKey = ({ seatNumber }: Pick<SeatSlot, "seatNumber">) => `seat-${seatNumber}`;
export const seatExpired = ({ accessCode }: EmptySeat) => Boolean(accessCode && Date.parse(accessCode.expiresAt) <= Date.now());
/** Seats somebody could be invited to. Ones with an invitation are last, as choosing one cancels it. */
export function openSeats(slots: readonly SeatSlot[]) {
  const empty = slots.filter((slot): slot is EmptySeat => slot.type === "empty");
  const pending = empty.filter(({ accessCode }) => accessCode?.invitedEmail);
  return { free: empty.filter((seat) => !pending.includes(seat)), pending };
}

/** Everyone once, whatever they do. People who've left aren't here. */
export function teamMembers({ managers, seats, users, assessors }: {
  managers: readonly ClientHiringManagerSeat[];
  seats: readonly SeatSlot[];
  users: readonly ClientPortalUser[];
  assessors: readonly ClientPerson[];
}): TeamMember[] {
  type Roles = Pick<TeamMember, "manager" | "seatInvite" | "user" | "assessor">;
  const people = new Map<string, { email: string; roles: Roles }>();
  const add = (email: string, role: Roles, id: string) => {
    const key = email.trim().toLowerCase() || id;
    const known = people.get(key);
    if (known) Object.assign(known.roles, role);
    else people.set(key, { email, roles: { ...role } });
  };
  for (const user of users) add(user.email, { user }, user.id);
  for (const manager of managers) add(manager.email, { manager }, manager.documentId);
  for (const seat of openSeats(seats).pending) add(seat.accessCode!.invitedEmail!, { seatInvite: seat }, seatKey(seat));
  for (const assessor of assessors) add(assessor.email, { assessor }, assessor.id);

  return [...people.values()]
    .map(({ email, roles }): TeamMember => {
      const { manager, seatInvite, user, assessor } = roles;
      const ids = [user?.id, manager?.documentId, seatInvite && seatKey(seatInvite), assessor?.id].filter((id) => id !== undefined);
      const joined = [user, assessor].find((person) => person && !person.invited);
      return {
        ...roles,
        id: ids[0],
        ids,
        email,
        name: manager?.name || joined?.name || user?.name || assessor?.name || email,
        invited: !manager && !joined,
        expired: Boolean(user?.expired || assessor?.expired || (seatInvite && seatExpired(seatInvite))),
      };
    })
    .sort((a, b) => Number(a.invited) - Number(b.invited) || a.name.localeCompare(b.name, "en-GB", { numeric: true }));
}
