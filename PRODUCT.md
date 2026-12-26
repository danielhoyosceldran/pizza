# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person: the owner, cooking pizza at home and using the page to remember the steps. Typically on a phone in the kitchen, mid-recipe, possibly with messy hands. Installed as a PWA from the home screen.

## Product Purpose

A personal recipe reference for Neapolitan-style home pizza (about 12 hours of cold fermentation, double bake, puffy crust), laid out as a 10-step guide with exact quantities and told as a story that advances with the scroll. It is not a commercial product. Success means the owner can recall the next step at a glance without rereading. It is also a personal playground for web design and animated interaction.

## Operating Context

- Used live while cooking: quick lookups of quantities, timings, and the next step.
- Installable and offline-capable (manifest and service worker present).
- Light and dark themes, following system preference with a manual toggle.

## Capabilities and Constraints

- Static site built with Vite and TypeScript, no framework. The HTML is generated at build time from `src/content/recipe.ts`, so the whole recipe reads without JavaScript. The 3D scenes behind it use Three.js.
- Bilingual: Catalan (primary, `/pizza/`) and Spanish (`/pizza/es/`) are full parallel translations, switched in-page. Every content or UI change must be made in both.
- Content: one page with the title, ingredients (yield 2 balls of ~260 g), 10 steps that can be marked as done, the final touch and 10 topping ideas that unfold in place.
- Cooking mode: full screen, one step at a time, no 3D or motion, keeps the screen on when the browser allows it.
- Undecided: whether the page gets timers; not requested.

## Brand Commitments

- Name: "Pizza, pas a pas".
- Primary language Catalan, with Spanish alongside.

## Evidence on Hand

- The recipe content itself in `src/content/recipe.ts`, in both languages.
- No photography, testimonials, or external proof exist. Do not fabricate any.
- `pizza-paso-a-paso.html` and `Main.dc.html` are design-canvas exports from earlier exploration; `index.html` is the live site.

## Product Principles

1. Readability and usability come first; the page must work at a glance while cooking.
2. Motion and interaction are welcome and valued, as long as they never hurt reading or task flow.
3. Catalan and Spanish stay at parity; no change ships in one language only.
4. The recipe stays light and works offline; 3D is an extra that loads later and can fail without losing anything.
5. Only real recipe facts: quantities, times, and notes come from the owner.

## Accessibility & Inclusion

Text meets WCAG AA contrast, also over the scenes. Practical needs: legible in kitchen lighting and at arm's length on a phone, and large tap targets for use with messy hands.
