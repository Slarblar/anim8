/**
 * Seed for the globe and the careers floating portfolio.
 * The live globe is the work bank. These cards are copied into the bank once,
 * then added, edited, and removed from the CMS.
 */
export interface GlobePortfolioItem {
  id: string
  format: 'landscape' | 'portrait'
  label: string
  title: string
  accent: string
  style: number
  desc: string
  globeArt?: string
  caseSlug?: string
  gumletId?: string
  gumletEmbedQuery?: string
  galleryImages?: string[]
  globePreviewVideoUrl?: string
}

export const GLOBE_PORTFOLIO_ITEMS: GlobePortfolioItem[] = [
  { format: 'landscape', label: 'SAO HOUSE',   id: 'character-universe', title: 'Character Universe', globeArt: '/studio/media/sao-world-globe.webp', caseSlug: 'sao-house',      accent: '#7cc142', style: 0, gumletId: '69c31bf3bf49c9eb69baf7fc', desc: 'A coffee shop as the origin story. We build the characters, the world, and the content ecosystem that makes people care before they ever walk through the door.' },
  { format: 'landscape', label: 'VEEFRIENDS',  id: '3d-character-production', title: '3D Character Production', globeArt: '/studio/media/veefriends-640.webp', caseSlug: 'veefriends', accent: '#dd0b83', style: 1, gumletId: '69c3ac9fb365493ac0528b0e', desc: 'Models, rigs, and animation for Gary Vee\'s VeeFriends — production 3D character work delivered for the IP and their pipeline.' },
  { format: 'portrait',  label: 'SAO HOUSE',   id: 'song-reel', title: 'Song Reel', caseSlug: 'sao-house',               accent: '#7cc142', style: 4, desc: 'Vertical social content for the Sao House universe. Song debut reel — character animation designed natively for the Instagram feed.' },
  { format: 'portrait',  label: 'SAO HOUSE',   id: 'social-content', title: 'Social Content', globeArt: '/studio/media/sao-social-globe.webp', caseSlug: 'sao-house',          accent: '#7cc142', style: 4, gumletId: '69c4d7a0e018a8d7035c5451', gumletEmbedQuery: 'background=false&autoplay=false&loop=false&disable_player_controls=false', desc: 'Modeling, animation, sound design, rigging, lighting, concepting, and storyboarding — vertical social for the Sao House universe.' },
  { format: 'landscape', label: 'GALA GAMES',  id: 'superior-trailer', title: 'Superior Trailer', globeArt: '/studio/media/superior-640.webp', caseSlug: 'superior-trailer', accent: '#e8b84a', style: 2, gumletId: '69c4ef26123b739cbbcb723a', gumletEmbedQuery: 'background=false&autoplay=false&loop=false&disable_player_controls=false', desc: 'Creative direction on Gala Games\' Superior trailer from our founder\'s prior studio — he brought Gala in, directed the cinematic; his team cut the trailer using Gala Games production assets.' },
  { format: 'portrait',  label: 'SAO HOUSE',   id: 'character-design', title: 'Character Design', globeArt: '/studio/media/sao-design-globe.webp', caseSlug: 'sao-house',        accent: '#7cc142', style: 0, gumletId: '6a5f29e2e4e7b5ab468fdf73', gumletEmbedQuery: 'background=false&autoplay=false&loop=false&disable_player_controls=false', desc: 'Character design for the Sao House universe — concept, sculpt, and production 3D built in-house from first sketch through final asset.' },
  { format: 'landscape', label: 'NBC UNIVERSAL', id: 'battlestar-galactica', title: 'Battlestar Galactica', globeArt: '/studio/media/fleet-640.webp', caseSlug: 'battlestar-galactica', accent: '#4a9eff', style: 3, gumletId: '69c45886e018a8d70352774c', desc: 'Trailer direction for NBC Universal\'s Battlestar Galactica — produced under our prior studio, kept in the reel as the benchmark for how we pace mythic IP and shape a franchise-level cut.' },
  { format: 'portrait',  label: 'SAO HOUSE',   id: 'kiiboh-reveal', title: 'Kiiboh Reveal', caseSlug: 'sao-house',           accent: '#38c2d6', style: 1, desc: 'Character reveal reel for Kiiboh — the lo-fi robot companion of the Sao House universe. Designed for small-screen impact.' },
  { format: 'landscape', label: 'ORIGINAL CHARACTER', id: 'concept-3d-design-sculpt', title: 'Concept, 3D Design & Sculpt', globeArt: '/studio/media/frog-640.webp', caseSlug: 'original-character', accent: '#dd0b83', style: 0, gumletId: '69c47349b365493ac0669441', desc: 'Internal IP — concept, 3D design, and sculpt built in-house from first sketch through production-ready character.' },
  { format: 'portrait',  label: 'SAO HOUSE',   id: 'song-character', title: 'Song Character', globeArt: '/studio/media/sao-song-globe.webp', caseSlug: 'sao-house',          accent: '#7cc142', style: 2, gumletId: '69c4c489b365493ac06caa63', desc: 'Sao House song character — sculpt, materials, textures, and rig. Production 3D built in-house for the universe’s vertical social cuts.' },
  { format: 'portrait',  label: 'SLCSCOOP',    id: 'mascot', title: 'Mascot', globeArt: '/studio/media/scoop-640.webp', caseSlug: 'slcscoop',                  accent: '#38c2d6', style: 3, gumletId: '69c4d24a123b739cbbc8cfa9', desc: 'Mascot for SLCSCOOP — sculpt and rig for a character built to travel in viral vertical content. Delivered for their social-first media drops and shareable IP moments.' },
  {
    format: 'landscape',
    label: 'INSOMNIAC × RNBW',
    id: 'strategic-cobrand', title: 'Strategic Cobrand', globeArt: '/studio/media/rnbw-640.webp', caseSlug: 'insomniac-rnbw',
    accent: '#c653e7',
    style: 1,
    galleryImages: [
      '/globe-gallery/insomniac-x-edc/packaging-1.webp',
      '/globe-gallery/insomniac-x-edc/packaging-2.webp',
      '/globe-gallery/insomniac-x-edc/packaging-3.webp',
      '/globe-gallery/insomniac-x-edc/packaging-4.webp',
      '/globe-gallery/insomniac-x-edc/packaging-5.webp',
      '/globe-gallery/insomniac-x-edc/packaging-6.webp',
      '/globe-gallery/insomniac-x-edc/packaging-7.webp',
      '/globe-gallery/insomniac-x-edc/packaging-8.webp',
      '/globe-gallery/insomniac-x-edc/packaging-9.webp',
      '/globe-gallery/insomniac-x-edc/packaging-10.webp',
    ],
    desc: 'Graphic design and strategic cobrand for Insomniac\'s EDC and RNBW — a forward-looking vape collaboration built to debut across EDC festivals in 2026. We framed the partnership, shaped the narrative, and executed the full visual system and rollout.',
  },
  { format: 'landscape', label: '3D MODELING', id: 'asset-production', title: 'Asset Production', globeArt: '/studio/media/sculpt-globe.webp',        accent: '#38c2d6', style: 3, desc: 'ZBrush sculpting, retopology, Substance Painter texturing, and clean delivery for any downstream pipeline.' },
  { format: 'portrait',  label: 'SOCIAL CONTENT', id: 'sao-house', title: 'Sao House', globeArt: '/studio/media/sao-cut-globe.webp', caseSlug: 'sao-house',            accent: '#7cc142', style: 3, gumletId: '6a5f2830a151fd5218570084', gumletEmbedQuery: 'background=false&autoplay=false&loop=false&disable_player_controls=false', desc: 'Vertical social content for the Sao House universe — character animation and world-building built natively for the feed.' },
  { format: 'landscape', label: 'SAO HOUSE',   id: 'song-hero-character', title: 'Song Hero Character', caseSlug: 'sao-house',     accent: '#38c2d6', style: 4, desc: 'The lead character of the Sao House universe. Concept to full 3D — modeling, rigging, and hero renders for mobile-first social.' },
  { format: 'portrait',  label: 'ORIGINAL IP', id: 'phin-the-frog', title: 'Phin the Frog', globeArt: '/studio/media/phin-640.webp', caseSlug: 'phin-the-frog',           accent: '#4ec94e', style: 2, gumletId: '69c37c9fe018a8d7033bc9ee', desc: 'Phin the Frog — an original IP character from concept to full 3D. Character design, rigging, and animation built for social-first storytelling.' },
]
