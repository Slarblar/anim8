import { describe, expect, it } from 'vitest'
import { customTagFromLabel, parseWorkInput } from './work-bank'

describe('custom work tags', () => {
  it('keeps a typed tag and reuses a built-in name', () => {
    expect(customTagFromLabel('Storyboards')).toEqual({ id: 'storyboards', label: 'Storyboards' })
    expect(customTagFromLabel('IP development')).toEqual({ id: 'ip-development', label: 'IP development' })
    expect(customTagFromLabel('vfx')).toEqual({ id: 'vfx', label: 'VFX' })
    expect(customTagFromLabel('A')).toHaveProperty('error')
  })

  it('accepts a new tag on a piece', () => {
    const parsed = parseWorkInput({
      title: 'Character turnaround',
      client: 'Sao House',
      year: '2026',
      imageUrl: '/studio/media/sao-portrait-1280.webp',
      gumletUrl: '',
      tags: ['storyboards'],
      stat: '',
    })
    expect(parsed).toMatchObject({ tags: ['storyboards'] })
  })
})
