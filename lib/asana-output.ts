import {
  CREATIVE_SECTION_PROCESSING,
  DESIGN_PIPELINE_GID,
  FIELD_PRODUCTION_CLIENT,
  INTAKE_SECTION_NEW_SUBMISSIONS,
  PRODUCTION_CLIENT_SAO_HOUSE,
  PRODUCTION_PIPELINE_GID,
  PRODUCTION_SECTION_PROCESSING,
} from './client-portal-asana-config';

export type AsanaOutputTarget = {
  projectGid: string;
  sectionGid: string;
  extraProjectGids: string[];
  extraSectionGids: string[];
  extraFields: Record<string, string>;
  /** Intake-only status. Pipeline boards do not use it. */
  skipClientStatus: boolean;
};

/**
 * Sao House is a partner, not an intake client. New requests skip New Submissions
 * and open in Processing on both pipelines.
 */
export function asanaOutputForClient(client: {
  slug: string;
  intakeProjectGid: string;
  intakeSectionGid?: string;
}): AsanaOutputTarget {
  if (client.slug === 'saohouse') {
    return {
      projectGid: PRODUCTION_PIPELINE_GID,
      sectionGid: PRODUCTION_SECTION_PROCESSING,
      extraProjectGids: [DESIGN_PIPELINE_GID],
      extraSectionGids: [CREATIVE_SECTION_PROCESSING],
      extraFields: { [FIELD_PRODUCTION_CLIENT]: PRODUCTION_CLIENT_SAO_HOUSE },
      skipClientStatus: true,
    };
  }
  return {
    projectGid: client.intakeProjectGid,
    sectionGid: client.intakeSectionGid || INTAKE_SECTION_NEW_SUBMISSIONS,
    extraProjectGids: [],
    extraSectionGids: [],
    extraFields: {},
    skipClientStatus: false,
  };
}
