import { GLOBE_PORTFOLIO_ITEMS } from './globe-portfolio-items'

export const studioOrigin = 'https://anim-8studios.com'
export const studioEmail = 'hello@anim-8studios.com'
// The private export links back to existing services on the configured production host.
export const serviceOrigin = process.env.NEXT_PUBLIC_STUDIO_SERVICE_ORIGIN || ''
export const media = (name: string, width = 1280) =>
  name.startsWith('/') || name.startsWith('https://') ? name : `/studio/media/${name}-${width}.webp`
export const reelId = '69068fe7a5b40b283e2e13b7'
export const homeDescription =
  'Anim-8 is an independent creative studio working in design, animation and post-production for brands, agencies and entertainment teams.'

type Film = { title: string; id: string; portrait?: boolean }
function film(title: string): Film {
  const item = GLOBE_PORTFOLIO_ITEMS.find((item) => item.title === title)
  if (!item?.gumletId) throw new Error(`Missing portfolio film: ${title}`)
  return { title, id: item.gumletId, portrait: item.format === 'portrait' }
}
type Section = { title: string; text: string }
export type ProjectModule = {
  id: string
  title: string
  image: string
  description: string
  film?: Film
}
export type Project = {
  modules?: ProjectModule[]
  fromBank?: boolean
  slug: string
  client: string
  title: string
  discipline: string
  category: string
  image: string
  alt: string
  role: string
  introduction: string
  sections?: Section[]
  films?: Film[]
  gallery?: { src: string; alt: string }[]
  focus?: string
  link?: string
}
const packages = GLOBE_PORTFOLIO_ITEMS.find(
  (item) => item.title === 'Strategic Cobrand'
)!.galleryImages!
export const projects: Project[] = [
  {
    slug: 'insomniac-rnbw',
    client: 'Insomniac × RNBW',
    title: 'A festival in print.',
    discipline: 'Art direction & packaging',
    category: 'Design',
    image: 'rnbw',
    alt: 'A spread of vivid illustrated RNBW packaging panels in turquoise, violet and citrus yellow.',
    role: 'Partnership narrative, graphic design and rollout system.',
    introduction:
      'Insomniac and RNBW needed a shared visual identity for a collaboration built around Electric Daisy Carnival. We developed the story of the partnership and carried it through the packaging.',
    sections: [
      {
        title: 'A shared identity',
        text: 'The challenge was to fit the energy of a festival into a small printed panel. The EDC and RNBW marks share the composition with product names, illustration and the information each pack needs to carry.',
      },
      {
        title: 'One system, many colorways',
        text: 'Across the range, the artwork and palette change while the placement of the marks and type holds together. The production sheets below show how the art extends around each carton.',
      },
    ],
    gallery: packages.map((src, i) => ({
      src,
      alt: `Insomniac × RNBW packaging production sheet, colorway ${i + 1}`,
    })),
    link: 'https://www.insomniac.com/',
  },
  {
    slug: 'sao-house',
    client: 'Sao House',
    title: 'The world before the café.',
    discipline: 'World-building & character animation',
    category: 'Animation',
    image: 'sao-portrait',
    alt: 'A blue-haired character in the warmly lit Sao House café.',
    focus: '50% 38%',
    role: 'Concept, storyboards, character design, modeling, rigging, animation, lighting and sound.',
    introduction:
      'A coffee shop is the starting point for Sao House. We built a cast and a world that people could get to know through short films before stepping through its doors.',
    sections: [
      {
        title: 'From sketch to scene',
        text: 'A character has to read in a drawing, move in three dimensions and still hold attention in a vertical frame. Our team carried the designs from the first sketches through sculpt, rig and performance.',
      },
    ],
    films: [
      'Character Universe',
      'Character Design',
      'Social Content',
      'Song Character',
      'Sao House',
    ].map(film),
    gallery: [
      {
        src: media('sao-process'),
        alt: 'Sao House storyboard and finished character lighting shown side by side.',
      },
    ],
    link: 'https://www.saohouse.com/',
  },
  {
    slug: 'veefriends',
    client: 'VeeFriends',
    title: 'From line to character.',
    discipline: '3D character production',
    category: 'Animation',
    image: 'veefriends',
    alt: 'A hand-drawn VeeFriends bee alongside its dimensional, yellow-and-black character model.',
    role: 'Character models, rigs and animation for the VeeFriends production pipeline.',
    introduction:
      'We translated the graphic shapes and expressions of VeeFriends into three-dimensional characters. The comparison shows how the silhouette of a drawing carries through to the finished model.',
    films: [film('3D Character Production')],
    link: 'https://veefriends.com/',
  },
  {
    slug: 'superior-trailer',
    client: 'Gala Games',
    title: 'Superior.',
    discipline: 'Trailer direction · founder credit',
    category: 'Film',
    image: 'superior',
    alt: 'A cinematic close-up of a masked Superior character in saturated red light.',
    role: 'Founder-led creative direction at a prior studio. Gala Games supplied the production assets.',
    introduction:
      'Our founder brought Gala Games into his prior studio and directed the cinematic. That studio’s team edited the trailer from Gala’s production assets.',
    films: [film('Superior Trailer')],
  },
  {
    slug: 'original-character',
    client: 'Anim-8 Originals',
    title: 'A character finds its shape.',
    discipline: 'Concept design & sculpt',
    category: 'Design',
    image: 'frog',
    alt: 'An original green character wearing purple headphones in a studio render.',
    role: 'Original concept, expression development, 3D design and sculpt.',
    introduction:
      'A set of expression drawings became a production-ready character. The turntable looks at the same pose from several angles and explores different materials for the headphones.',
    gallery: [
      {
        src: media('frog-sketch'),
        alt: 'The studio’s original sheet of character expressions.',
      },
    ],
    films: [film('Concept, 3D Design & Sculpt')],
  },
  {
    slug: 'slcscoop',
    client: 'SLCSCOOP',
    title: 'A mascot for the feed.',
    discipline: 'Character sculpt & rig',
    category: 'Animation',
    image: 'scoop',
    alt: 'The red SLCSCOOP mascot in a vertical illustrated composition.',
    role: 'Mascot sculpting and rigging for social content.',
    introduction:
      'We built a character for SLCSCOOP to use in recurring vertical posts. A reusable rig gives the publication a familiar face it can bring back across stories.',
    films: [film('Mascot')],
    link: 'https://www.instagram.com/slcscoop/',
  },
  {
    slug: 'battlestar-galactica',
    client: 'NBC Universal',
    title: 'Battlestar Galactica.',
    discipline: 'Trailer direction · prior studio',
    category: 'Film',
    image: 'fleet',
    alt: 'A fleet of Battlestar Galactica spacecraft against deep space.',
    role: 'Trailer direction at our prior studio.',
    introduction:
      'A franchise trailer shaped around the scale and rhythm of the fleet. The directing credit belongs to our prior studio.',
    films: [film('Battlestar Galactica')],
  },
  {
    slug: 'phin-the-frog',
    client: 'Anim-8 Originals',
    title: 'Phin the Frog.',
    discipline: 'Character design & animation',
    category: 'Animation',
    image: 'phin',
    alt: 'Phin the Frog head studies on a character design sheet.',
    role: 'Original character design, rigging and animation.',
    introduction:
      'Phin began as an in-house character for short-form storytelling. The film follows the design into a three-dimensional asset built to perform.',
    films: [film('Phin the Frog')],
  },
]
export type Capability = {
  slug: string
  name: string
  summary: string
  description: string
  outputs: string[]
  work: string[]
}
export const capabilities: Capability[] = [
  {
    slug: 'creative-design',
    name: 'Creative & design',
    summary: 'Identity, art direction and visual development.',
    description:
      'Bring us the launch, the character or the early sketch. We develop a visual language your team can carry from the first presentation to the final pack.',
    outputs: [
      'Creative direction',
      'Brand identity',
      'Graphic design and packaging',
      'Character and world development',
    ],
    work: ['insomniac-rnbw', 'original-character'],
  },
  {
    slug: 'motion-production',
    name: 'Motion & production',
    summary: 'Editorial, motion design and post-production.',
    description:
      'We shape footage, graphics and sound around the way an audience will see the piece, whether it opens a campaign or runs as a series of vertical edits.',
    outputs: [
      'Video production and editing',
      'Motion graphics',
      'Sound and finishing',
      'Campaign cutdowns',
    ],
    work: ['sao-house', 'superior-trailer'],
  },
  {
    slug: '3d-vfx',
    name: '3D & visual effects',
    summary: 'CGI, character animation and effects.',
    description:
      'Our artists carry characters and digital assets through modeling, surfacing, rigging, animation and lighting. We plan delivery around the pipeline the work needs to enter.',
    outputs: [
      'Concept and CGI development',
      'Modeling and rigging',
      'Character animation',
      'Visual effects and compositing',
    ],
    work: ['veefriends', 'sao-house', 'phin-the-frog'],
  },
  {
    slug: 'creative-partnerships',
    name: 'Creative partnerships',
    summary: 'A studio team for recurring production.',
    description:
      'We can own a production stream, join an agency during a busy campaign, or extend an in-house team over a series of releases. Together we agree on the review rhythm, handoffs and source files.',
    outputs: [
      'Ongoing brand production',
      'Agency production support',
      'Campaign versioning',
      'Shared review and delivery workflows',
    ],
    work: ['insomniac-rnbw', 'sao-house'],
  },
]
export const processSteps = [
  ['Discovery', 'Agree on the audience, deliverables, channels and deadline.'],
  [
    'Creative direction',
    'Review references, boards and style frames together before production.',
  ],
  [
    'Production',
    'Build the approved direction across design, animation, edit and sound.',
  ],
  [
    'Refinement',
    'Collect feedback in review rounds with clear owners and versioned files.',
  ],
  [
    'Delivery',
    'Check formats, hand over masters and prepare the agreed cutdowns or source assets.',
  ],
]
export const notes = [
  {
    slug: 'drawing-to-rig',
    title: 'What survives the jump from drawing to rig?',
    category: 'Character development',
    image: 'veefriends',
    project: 'veefriends',
    paragraphs: [
      'Start with the silhouette. The VeeFriends bee has a round body, two antennae and a generous grin. Those shapes do much of the work before a surface or a light is added.',
      'Compare the drawing with the render. The wings now have thickness, the bands curve around the body and the light catches the edge of the face. Each choice gives the character volume while keeping the drawing legible.',
      'A useful review pairs the model with the drawing at the same size. Then turn the character, change the pose and look again. That second view tells you what the rig needs to preserve.',
    ],
  },
  {
    slug: 'designing-a-packaging-family',
    title: 'How color holds a packaging family together.',
    category: 'Design breakdown',
    image: 'rnbw',
    project: 'insomniac-rnbw',
    paragraphs: [
      'Lay the Insomniac × RNBW production sheets next to each other. The first thing that changes is color. The arc of the artwork and the position of the marks make the family recognizable across those changes.',
      'A dieline is also a sequence of views. The front panel needs to work on its own, the side needs to carry information, and the two have to meet at a fold.',
      'Looking at the entire range in one pass makes an inconsistent mark or a drifting headline easier to spot. The individual production sheets preserve that relationship for the handoff.',
    ],
  },
]
export const engagementTypes = [
  'Brand project',
  'Agency production partnership',
  'Ongoing brand partnership',
  'Specialist project',
] as const
