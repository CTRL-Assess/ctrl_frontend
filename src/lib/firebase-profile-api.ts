import "server-only";

import type { UserProfileResponse, UserProfileUpdatePayload } from "@/services/user-profile.service";
import type { DomainApi } from "@/lib/domain-api-types";
import { UK_LEGAL } from "@/lib/legal/uk-compliance";

export async function getFirebaseUserProfile(
  domainApi: DomainApi,
  firebaseSessionCookie: string,
): Promise<UserProfileResponse> {
  return domainApi.request<UserProfileResponse>({
    path: "/v1/profile",
    firebaseSessionCookie,
  });
}

export async function updateFirebaseUserProfile(
  domainApi: DomainApi,
  firebaseSessionCookie: string,
  payload: UserProfileUpdatePayload,
): Promise<UserProfileResponse> {
  const { equalityMonitoring, ...profileFields } = payload;

  if (equalityMonitoring) {
    const noticeVersion =
      typeof equalityMonitoring.noticeVersion === "string" &&
      equalityMonitoring.noticeVersion.trim()
        ? equalityMonitoring.noticeVersion.trim()
        : UK_LEGAL.equalityMonitoringNoticeVersion;
    await domainApi.request({
      path: "/v1/privacy/me/equality-monitoring",
      method: "PUT",
      firebaseSessionCookie,
      body: { payload: equalityMonitoring, noticeVersion },
    });
  }

  const patchBody = Object.fromEntries(
    Object.entries(profileFields).filter(([, value]) => value !== undefined),
  );
  if (Object.keys(patchBody).length > 0) {
    return domainApi.request<UserProfileResponse>({
      path: "/v1/profile",
      method: "PATCH",
      firebaseSessionCookie,
      body: patchBody,
    });
  }

  return getFirebaseUserProfile(domainApi, firebaseSessionCookie);
}
