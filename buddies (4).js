export const POSITIONS = [
    ['bl', 'Bottom left'], ['bc', 'Bottom center'], ['br', 'Bottom right'],
    ['tl', 'Top left'], ['tc', 'Top center'], ['tr', 'Top right'],
];
export const ANIMATIONS = [
    ['slide', 'Slide in from the edge'], ['fade', 'Fade in / fade out'],
    ['pop', 'Pop (scale)'], ['none', 'None (instant)'],
];

// Per-buddy look and timing. Old buddies get these automatically.
export const LOOK = { pos: 'bl', anim: 'slide', speed: 1, time: 2.5, flip: false };

// Which buddy a character uses. buddies[0] is always the Global one.
export function buddyFor(settings, avatar) {
    const own = settings.buddies.slice(1).find((b) => b.chars.includes(avatar));
    if (own) return own;
    return settings.globalOn ? settings.buddies[0] : null;
}

/** A character belongs to at most one buddy. */
export function assign(settings, buddy, avatar, on) {
    for (const other of settings.buddies) other.chars = other.chars.filter((x) => x !== avatar);
    if (on) buddy.chars.push(avatar);
}

const clamp = (value, min, max, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Creates the settings, keeping what was set up in earlier versions. */
export function migrate(saved, defaultLines) {
    saved.enabled ??= true;
    saved.globalOn ??= true;
    saved.idle ??= false;
    saved.buddies ??= [{
        name: 'Global', source: saved.source ?? 'avatar', image: saved.image ?? '', size: saved.size ?? 80,
        lines: { ...(saved.lines ?? defaultLines) }, chars: [],
    }];
    for (const key of ['source', 'image', 'size', 'lines', 'style']) delete saved[key];
    for (const b of saved.buddies) {
        for (const [key, value] of Object.entries(LOOK)) b[key] ??= value;
        if (!POSITIONS.some(([v]) => v === b.pos)) b.pos = LOOK.pos;
        if (!ANIMATIONS.some(([v]) => v === b.anim)) b.anim = LOOK.anim;
        b.speed = clamp(b.speed, 0.5, 2, 1);
        b.time = clamp(b.time, 1, 10, 2.5);
        b.flip = Boolean(b.flip);
        b.lines ??= {};
        b.lines.idle ??= defaultLines?.idle ?? '';
    }
    return saved;
                       }
