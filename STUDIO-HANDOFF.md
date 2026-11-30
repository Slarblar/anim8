# Anim-8 public website

## Running the project

The complete application uses the original Next.js 14 and Vercel setup. Install from the lockfile with `npm ci`, run `npm run dev` for local development and use `npm run build` for the production build. Keep the existing Vercel project and its environment when deploying the source. The contact function in the top-level `api` directory runs under Vercel. Next’s development server alone serves the form without that serverless function.

## Public content

The marketing routes live in `app/(studio)`. Use **Admin → Work bank** at `/admin/work` to publish new projects and attach ordered still or film modules to case studies. Turn on **Show on the globe** for each piece you want to feature there. **Original globe cards** controls visibility of the original collection. Removing a placement keeps the source piece available to the brief builder. Existing bank records stay off the website until an admin chooses a placement.

The original editorial projects, disciplines, process steps and studio notes live in `lib/studio-content.ts`. Film IDs and the original interactive gallery use the existing catalog in `lib/globe-portfolio-items.ts`. New entries should use real portfolio artwork and name the team or studio responsible. The Gala Games and NBC Universal entries carry prior-studio credits. The founder profiles identify individual experience with RTFKT, Nike and Spacestation Animation.

The previous homepage loaded the background reel and a WebGL gallery during a visit. The homepage opens with a short, muted loop cut from the original film. The portrait edit uses a separate opening shot. The page serves a still first, respects reduced motion and data-saving preferences, and pauses the loop offscreen. The Watch film control opens the original full-length player. Selected Work closes with the original floating-card scene at `/#work-globe`. The homepage and standalone gallery at `/work/explorer` share `components/ui/GlobeWork.tsx`. The globe combines the visible original cards with published Work Bank pieces. Visitors can also open any piece using the text index below the scene. The project pages can be read and forwarded independently. The studio notes are editorial copy, with no quotations attributed to the founders.

## Inquiries and measurement

The short form at `/contact` posts to the existing `/api/submit-contact` function. Name, company, email, engagement and brief are required. Optional details and the referring project travel in the Asana task notes. Existing clients can open the guided brief builder from their portal. The old `/contact/index.html` address redirects to the new form.

Consent enables the `dataLayer` events `studio_page_view`, `portfolio_engagement`, `portfolio_filter`, `case_study_view`, `capability_landing`, `showreel_motion`, `showreel_open`, `project_film_open`, `contact_cta` and `inquiry_submitted`. To send these to GA4, set the optional build-time variable `NEXT_PUBLIC_STUDIO_GA_ID` to the studio’s measurement ID. A configured tag manager can also consume the data layer. Campaign and referrer information is kept for the browser session after consent and accompanies a successful inquiry. Names, email addresses and brief text stay out of analytics event parameters.

The production canonical origin is `https://anim-8studios.com`. The direct public inbox is `hello@anim-8.xyz`, retained from the supplied homepage. The existing Asana project, section and credential configuration belong to the original Vercel function.

## Verification

The full production build and all 127 existing tests passed. The public pages passed internal link, image reference, alternative text presence and heading checks. Browser review covered phone, tablet, laptop and widescreen layouts, portfolio filters, the reel player and the agency inquiry entry point. A local integration check exercised validation, a failed send, retry, double-submit protection, confirmation, consent and the form-to-Asana task structure using a simulated Asana response. Delivery to the live production workspace and real-user Core Web Vitals require the deployed environment.
