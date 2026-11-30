import { describe, expect, it } from 'vitest'
import { asanaOutputForClient } from './asana-output'
import {
  CREATIVE_SECTION_PROCESSING,
  DESIGN_PIPELINE_GID,
  PRODUCTION_PIPELINE_GID,
  PRODUCTION_SECTION_PROCESSING,
} from './client-portal-asana-config'

describe('Asana output destination', () => {
  it('sends Sao House to Processing on both pipelines', () => {
    const target = asanaOutputForClient({
      slug: 'saohouse',
      intakeProjectGid: 'intake',
      intakeSectionGid: 'new',
    })
    expect(target.projectGid).toBe(PRODUCTION_PIPELINE_GID)
    expect(target.sectionGid).toBe(PRODUCTION_SECTION_PROCESSING)
    expect(target.extraProjectGids).toEqual([DESIGN_PIPELINE_GID])
    expect(target.extraSectionGids).toEqual([CREATIVE_SECTION_PROCESSING])
    expect(target.skipClientStatus).toBe(true)
  })

  it('keeps other clients on intake', () => {
    const target = asanaOutputForClient({
      slug: 'slcscoop',
      intakeProjectGid: 'intake',
      intakeSectionGid: 'new',
    })
    expect(target.projectGid).toBe('intake')
    expect(target.sectionGid).toBe('new')
    expect(target.extraSectionGids).toEqual([])
    expect(target.skipClientStatus).toBe(false)
  })
})
