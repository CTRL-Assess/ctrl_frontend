import "server-only";

import type { ReturnTypeOfCreateFirebaseDomainApi } from "@/lib/firebase-domain-api-types";
import type {
  SupportTicket,
  SupportTicketMessage,
  TicketStats,
} from "@/services/support-ticket.service";

type FirebaseDomainRequester = Pick<
  ReturnTypeOfCreateFirebaseDomainApi,
  "request"
>;

export function createFirebaseSupportApi(
  domainApi: FirebaseDomainRequester,
  firebaseSessionCookie: string,
) {
  return {
    createTicket(body: {
      subject: string;
      description: string;
      category: string;
      metadata?: Record<string, unknown>;
    }): Promise<SupportTicket> {
      return domainApi.request<SupportTicket>({
        path: "/v1/support-tickets",
        method: "POST",
        firebaseSessionCookie,
        body,
      });
    },

    listMine(): Promise<SupportTicket[]> {
      return domainApi.request<SupportTicket[]>({
        path: "/v1/support-tickets/mine",
        firebaseSessionCookie,
      });
    },

    listAll(filters?: {
      status?: string;
      category?: string;
      priority?: string;
      search?: string;
    }): Promise<SupportTicket[]> {
      const params = new URLSearchParams();
      if (filters?.status) params.set("status", filters.status);
      if (filters?.category) params.set("category", filters.category);
      if (filters?.priority) params.set("priority", filters.priority);
      if (filters?.search) params.set("search", filters.search);
      const qs = params.toString();
      return domainApi.request<SupportTicket[]>({
        path: `/v1/support-tickets${qs ? `?${qs}` : ""}`,
        firebaseSessionCookie,
      });
    },

    getStats(): Promise<TicketStats> {
      return domainApi.request<TicketStats>({
        path: "/v1/support-tickets/stats",
        firebaseSessionCookie,
      });
    },

    getTicket(ticketId: string): Promise<SupportTicket> {
      return domainApi.request<SupportTicket>({
        path: `/v1/support-tickets/${encodeURIComponent(ticketId)}`,
        firebaseSessionCookie,
      });
    },

    updateTicket(
      ticketId: string,
      body: {
        status?: string;
        assignedTo?: string | null;
        resolution?: string;
        priority?: string;
      },
    ): Promise<SupportTicket> {
      return domainApi.request<SupportTicket>({
        path: `/v1/support-tickets/${encodeURIComponent(ticketId)}`,
        method: "PUT",
        firebaseSessionCookie,
        body,
      });
    },

    listMessages(ticketId: string): Promise<SupportTicketMessage[]> {
      return domainApi.request<SupportTicketMessage[]>({
        path: `/v1/support-tickets/${encodeURIComponent(ticketId)}/messages`,
        firebaseSessionCookie,
      });
    },

    addMessage(
      ticketId: string,
      body: { body: string; isInternal?: boolean },
    ): Promise<SupportTicketMessage> {
      return domainApi.request<SupportTicketMessage>({
        path: `/v1/support-tickets/${encodeURIComponent(ticketId)}/messages`,
        method: "POST",
        firebaseSessionCookie,
        body,
      });
    },

    confirmResolution(
      ticketId: string,
      body: { action: "confirm" | "reopen"; body?: string },
    ): Promise<SupportTicket> {
      return domainApi.request<SupportTicket>({
        path: `/v1/support-tickets/${encodeURIComponent(ticketId)}/confirm-resolution`,
        method: "POST",
        firebaseSessionCookie,
        body,
      });
    },

    escalate(
      ticketId: string,
      body: { target: "ops" | "billing"; note?: string },
    ): Promise<SupportTicket> {
      return domainApi.request<SupportTicket>({
        path: `/v1/support-tickets/${encodeURIComponent(ticketId)}/escalate`,
        method: "POST",
        firebaseSessionCookie,
        body,
      });
    },
  };
}

export type FirebaseSupportApi = ReturnType<typeof createFirebaseSupportApi>;
