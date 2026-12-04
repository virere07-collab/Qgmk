# Quick Tools: QoL Extras

A SillyTavern extension that bundles two small extensions into one. Mood Weather and Peek Buddy live as sub-drawers inside the **Quick Tools: QoL** drawer in the Extensions menu, and each also gets a quick entry in the wand menu.

## Features

### Mood Weather
Subtle weather, mood tint and optional sound, triggered by keywords in chat messages.
- Weather effects: rain, snow, petals, leaves, fireflies, stars, fog, embers and more
- Mood tints with several blend styles
- One-shot triggers (flash, burst) with their own sounds
- Every effect is editable, and you can add your own
- Per-chat ambient scene and mute switch
- Backup and share effects as JSON

### Peek Buddy
A little character that keeps you company while a reply is being generated. No AI calls, and it never touches the chat or the input.
- Per-character buddies plus a Global fallback
- Use the character's avatar or your own image or GIF (max 1.5 MB)
- Six screen positions and four entrance animations
- Custom lines for waiting, tap, goodbye, failure and idle
- Example line styles included (Indo and English)
- Tap to talk, double-tap or long-press to send it away

## Where things show up

| Place | What you get |
| --- | --- |
| Extensions menu, Quick Tools: QoL drawer | **Mood Weather** and **Peek Buddy** sub-drawers with the full settings |
| Wand menu | **Mood Weather quick menu** and **Peek Buddy quick menu** (floating panels) |

If no "Quick Tools: QoL" drawer exists, one is created automatically with the same name.

## Installation

1. Put all files in one folder inside your SillyTavern install:
   `public/scripts/extensions/third-party/quick-tools-qol-extras/`
2. If you want Mood Weather sounds, add a `sounds/` folder next to `mood-weather.js` with the files you want (for example `rain.mp3`, `thunder1.mp3`).
3. Restart SillyTavern or reload the page.

The relative imports in `mood-weather.js` (`../../../extensions.js` and `../../../../script.js`) assume the `third-party` folder depth above.

## Using it from your own index.js

`index.js` already starts everything. If you would rather call it from the index.js of an existing Quick Tools extension, skip this extension's `index.js` and do:

```js
import { initExtras } from './extras.js';

jQuery(() => initExtras(parentContentElement)); // parent is optional
```

`parentContentElement` is the `.inline-drawer-content` of your Quick Tools drawer. Leave it out and the drawer is found by its title.

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | Extension manifest (entry: `index.js`, style: `style.css`) |
| `index.js` | Entry point. Calls `initExtras()` on load |
| `extras.js` | Finds or creates the Quick Tools drawer and mounts both modules (exports `initExtras`) |
| `mood-weather.js` | Mood Weather module (exports `initMoodWeather`) |
| `peek-buddy.js` | Peek Buddy module (exports `initPeekBuddy`) |
| `lines.js` | Example lines for Peek Buddy |
| `buddies.js` | Peek Buddy settings, positions and animations |
| `style.css` | Merged styles for both modules |

## Notes

- The old floating buttons next to the chat input were removed. Use the wand menu entries instead.
- Settings are stored under the same keys as the standalone versions (`mood_weather` and `peekBuddy`), so existing settings carry over.
- Browsers only allow audio after a tap, so tap anywhere once after enabling Mood Weather sound.
