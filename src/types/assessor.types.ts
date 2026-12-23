/** A campaign that an assessor interviews for. */
export type AssessorCampaign = {
  id: string;
  title: string;
  jobRole: string;
  location: string | null;
  startDate: string;
  endDate: string | null;
};
