// Mood Weather for SillyTavern
// Subtle weather, mood tint and optional sound, triggered by keywords in chat messages.
// Everything (weather, moods, triggers) is an "effect" you can edit or add in the settings panel.

import { getContext, extension_settings } from '../../../extensions.js';
import { eventSource, event_types, saveSettingsDebounced } from '../../../../script.js';

const MODULE = 'mood_weather';
const SETTINGS_VERSION = 3;
const SOUND_BASE = new URL('./sounds/', import.meta.url).href;

/* =====================================================================
   Built-in effects
   kind: weather | mood | trigger | clear
   ===================================================================== */

const W = (id, label, keywords, visual, file, volume) => ({
    id, label, kind: 'weather', builtin: true, enabled: true, keywords, visual,
    sound: { file: file || '', volume: volume ?? 60 },
});
const M = (id, label, keywords, style, color, opacity, extra) => ({
    id, label, kind: 'mood', builtin: true, enabled: true, keywords,
    tint: { style, color, opacity }, sound: { file: '', volume: 50 }, ...extra,
});
const TR = (id, label, keywords, visual, file, volume, extra) => ({
    id, label, kind: 'trigger', builtin: true, enabled: true, keywords, visual, cooldown: 4,
    sound: { file, volume, delay: 0 }, ...extra,
});

const BUILTIN = [
    // weather. Keywords match whole words plus common endings: "rain" catches rains/raining/rainy, never "rainbow".
    W('rain', 'Rain',
        `drizzle, drizzling, light rain, rain, rains, raining, rained, rainy, rainfall, rainstorm, raindrop, rain-soaked, `
        + `pitter-patter, patter of rain, rain pours, pouring rain, poured down, downpour, torrential, deluge, `
        + `cloudburst, monsoon, raining cats and dogs, raining cats & dogs, rain showers, passing shower, `
        + `puddle, stormy, storm clouds, storm rages, storm hits, storm breaks, storm rolls, thunderstorm, squall`, 'rain', 'rain.mp3', 70),
    W('snow', 'Snow',
        `snow, snowing, snowfall, snowflake, snowflakes, snowdrift, blizzard, frost, snowstorm, flurries, sleet, whiteout, white-out, `
        + `winter wonderland, icicle, hailstorm`, 'snow', 'snow.mp3', 65),
    W('petals', 'Petals', `petal, petals, sakura, cherry blossom, blossom, rose petals, plum blossom, wisteria, petal storm`, 'petals', 'wind.mp3', 35),
    W('leaves', 'Autumn leaves',
        `autumn, fallen leaves, falling leaves, leaves rustle, leaves drift, fall foliage, golden leaves, crunching leaves, crunch of leaves, leaves swirl, leaves scatter, dead leaves, dry leaves`,
        'leaves', 'wind.mp3', 40),
    W('fireflies', 'Fireflies', `firefly, fireflies, glowing lights, lightning bugs, lightning bug, glowing insects, twinkling lights`, 'fireflies', 'night.mp3', 55),
    W('stars', 'Starry sky', `stars, starry, starlight, night sky, constellation, starlit, milky way, shooting star, moonlit, cloudless night`, 'stars', 'night.mp3', 45),
    W('fog', 'Fog', `fog, foggy, mist, mists, misty, haze, hazy, thick fog, dense fog, mist rolls, shrouded in mist`, 'fog', 'wind.mp3', 30),
    W('embers', 'Embers', `ember, embers, ashes, campfire, bonfire, sparks, fire crackles, crackling fire, smoldering, smouldering, glowing coals, burning logs, flames dance`, 'embers', 'embers.mp3', 60),
    W('ocean', 'Ocean', `ocean, sea, seaside, shore, beach, crashing waves, tide, surf, waves crash, waves lap, sea breeze, salty air, salt air, seagull`, 'fog', 'ocean.mp3', 60),
    W('dust', 'Dust motes', `dust, dusty, dust motes, sunbeam, sunbeams, shaft of light, shafts of light, sunlight filtering, ray of sunlight, specks of dust`, 'dust', '', 0),
    W('wind', 'Wind', `wind blows, wind howls, wind whips, wind rustles, wind picks up, wind sweeps, windswept, windy, breezy, breeze, gust, gale, the wind, cold wind, strong wind`, 'leaves', 'wind.mp3', 45),
    {
        id: 'clear', label: 'Clear weather (stops weather)', kind: 'clear', builtin: true, enabled: true,
        keywords: `clear sky, sunny, sunshine, rain stopped, stopped raining, cleared up, the rain stops, rain let up, rain lets up, rain eased, rain eases, rain clears, `
            + `stopped snowing, snow stopped, fog lifted, fog lifts, mist cleared, mist lifts, storm passed, storm has passed, storm ends, clouds parted, clouds part, `
            + `sun came out, sun comes out, sun broke through, sun breaks through, sun peeked out, sun emerges, blue sky, blue skies, rainbow, wind died down, wind dies down, skies cleared`,
    },

    // moods: each positive mood has its opposite, e.g. Happy <-> Sad, Calm <-> Tense/Angry, Romantic <-> Angry (hate)
    M('sad', 'Sad',
        `sad, sadly, sadness, saddened, unhappy, not happy, isn't happy, feeling down, feeling low, feeling blue, feeling empty, down in the dumps, depressed, depression, miserable, `
        + `gloomy, glum, dejected, downcast, despondent, hopeless, devastated, crushed, heartbroken, heartache, heavy heart, grieving, grief, mourning, weeping, wept, sobbing, sobs, `
        + `crying, cried, tearful, tears, tears streaming, tears welling, eyes brimming, lump in throat, voice breaks, voice cracks, lonely, loneliness, forlorn, sorrow, `
        + `anguish, despair, hollow inside, empty inside, defeated, broken-hearted`, 'solid', '#0a0e24', 0.28),
    M('happy', 'Happy',
        `happy, happily, happiness, joy, joyous, delight, thrill, excite, excitement, exciting, elated, ecstatic, bliss, glad, gladly, cheerful, cheery, feeling content, contented, laughs, laughing, laughed, laughter, giggle, `
        + `chuckle, chuckling, giggling, grin, grinning, beaming, beams with, big smile, wide smile, bright smile, smiles brightly, over the moon, on cloud nine, in high spirits, lighthearted, light-hearted, `
        + `tears of joy, happy tears`, 'soft-light', '#ffd68c', 0.35),
    M('tense', 'Tense',
        `tense, tension, fear, fears, fearful, afraid, panic, dread, danger, trembling, on edge, edgy, uneasy, apprehensive, braces himself, braces herself, `
        + `holds his breath, holds her breath, bated breath, cold sweat, white-knuckled`, 'vignette', '#000000', 0.32),
    M('romantic', 'Romantic',
        `romantic, adore, cherish, affection, affectionate, tenderly, tenderness, loving, in love, sweetheart, love you, i love, my love, lovingly, beloved, love-struck, lovestruck, smitten, besotted, `
        + `infatuated, devoted, devotion, heart skips, heart flutters, butterflies, forehead kiss, kisses his forehead, kisses her forehead, gentle kiss, soft kiss, tender kiss, holding hands, holds hands, falling for`,
        'soft-light', '#ff9fb8', 0.38),
    M('flustered', 'Flustered',
        `blush, blushes, blushing, flustered, embarrassed, embarrassment, shy, stammers, stammering, bashful, sheepish, sheepishly, awkward, tongue-tied, ears turn red, ears redden, cheeks redden, `
        + `cheeks flush, face flushes, turns red, goes red, red-faced, self-conscious, fidgets, fidgeting, stutter`, 'vignette', '#ff5a7a', 0.22),
    M('angry', 'Angry',
        `angry, angrily, anger, furious, furiously, rage, enraged, seething, livid, snarls, glares, glaring, fury, irritated, irritation, annoyed, irked, fuming, outraged, infuriated, hostile, `
        + `scowl, bristles, clenches his jaw, clenches her jaw, jaw clenches, clenched jaw, fists clench, clenches his fists, gritted teeth, storms off, storms out, `
        + `hate, hatred, loathe, despise, contempt, scorn, bitter, bitterly`, 'vignette', '#8a0f0f', 0.35),
    M('calm', 'Calm',
        `calm, peace, peacefully, serene, serenity, relax, tranquil, tranquility, at ease, at peace, composed, soothing, soothed, unwinds, unwinding, exhales slowly, slow breath, steady breath, quiet moment, stillness, unhurried`,
        'soft-light', '#7fd6c8', 0.28),
    M('melancholy', 'Melancholy',
        `melancholy, melancholic, nostalgic, nostalgia, wistful, wistfully, bittersweet, longing, reminisce, yearning, pining, homesick, homesickness, faraway look, far-off look, distant look, gazes into the distance, staring out the window`,
        'solid', '#3b2f22', 0.25),
    M('fear', 'Horror / fear',
        `terrified, terror, terrifying, petrified, frightened, frightening, horror, eerie, creepy, ominous, nightmare, scream, shriek, spine-chilling, blood ran cold, blood runs cold, bone-chilling, `
        + `hair stands on end, sinister, haunting, haunted, menacing`, 'vignette', '#0b2a1a', 0.38),
    M('mysterious', 'Mysterious',
        `mysterious, mysteriously, mystery, secretive, shadowy, cryptic, enigmatic, veiled, intrigue, intriguing, ambiguous`,
        'soft-light', '#8a6bd1', 0.28),
    M('playful', 'Playful',
        `playful, teasing, teases, teasingly, smirk, mischievous, mischief, wink, cheeky, impish, flirt, flirtatious, banter, joking, sticks out his tongue, sticks out her tongue, pokes fun, nudges playfully`,
        'soft-light', '#ffc66e', 0.3),
    M('sleepy', 'Sleepy',
        `sleepy, drowsy, yawn, exhausted, drifting off, lullaby, asleep, slumber, doze, dozing, nodding off, eyelids droop, heavy eyelids, tired, weary, fatigue, lethargic, bedtime, rubs his eyes, rubs her eyes`,
        'solid', '#1c2433', 0.26),
    M('cozy', 'Cozy',
        `cozy, snug, fireplace, blanket, cuddle, cuddling, snuggling, warmth, comfy, snuggle, curled up, curls up, hot cocoa, hot chocolate, cup of tea, mug of tea, by the fire, homey, nestles, nestled, burrows into, warm bed`,
        'soft-light', '#ffb15c', 0.32),
    M('anxious', 'Anxious / nervous',
        `anxious, anxiety, nervous, nervously, worried, worry, worrying, restless, jittery, fretting, wringing his hands, wringing her hands, fidgety, overthinking, can't relax, knot in stomach, stomach churns, stomach twists`,
        'vignette', '#1a1a2e', 0.28),
    M('surprised', 'Surprised',
        `surprised, surprise, startled, stunned, shocked, taken aback, wide-eyed, jaw drops, eyes widen, speechless, flabbergasted, caught off guard`,
        'soft-light', '#fff2b3', 0.25),
    M('jealous', 'Jealous',
        `jealous, jealousy, envy, envious, possessive, resentful, resentment, green with envy, covets`,
        'solid', '#1f3d1f', 0.24),
    M('guilty', 'Guilty / ashamed',
        `guilty, guilt, ashamed, shame, regret, remorse, remorseful, mortified, self-loathing, conscience`,
        'solid', '#2a2220', 0.26),
    M('disgust', 'Disgust',
        `disgusted, disgust, disgusting, revolted, repulsed, repulsive, nauseous, nauseated, sickened, gross, appalled, recoils, wrinkles his nose, wrinkles her nose`,
        'vignette', '#3a4a1a', 0.28),
    M('proud', 'Proud / confident',
        `proud, proudly, pride, triumphant, triumph, victorious, victory, confident, confidence, smug, accomplished, self-assured, swaggers, chest swells`,
        'soft-light', '#ffd24d', 0.3),
    M('hopeful', 'Hopeful / relieved',
        `hopeful, hope, hoping, relieved, relief, reassured, grateful, gratitude, thankful, comforted, lifts his spirits, lifts her spirits, weight lifts, tension eases`,
        'soft-light', '#a8e6a1', 0.28),
    M('pain', 'Pain / hurt',
        `wince, winces, flinch, flinches, grimace, grimaces, agony, pain, painful, hurts, stings, bruise, bruised, bleeding, gasps in pain, cries out in pain`,
        'vignette', '#5a0b0b', 0.3),
    M('heat', 'Heat / breathing',
        `panting, pants heavily, pants softly, gasp, gasping, breathless, moan, moaning, whimper, whimpering, heavy breathing, ragged breath, hot breath, aroused, arousal, turned on, lust, lustful, `
        + `needy, shudders, shuddering, shivers down his spine, shivers down her spine, trembling with pleasure, quivers, quivering, writhes, writhing, arches his back, arches her back, grinds, `
        + `thrusts, thrusting, rocks his hips, rocks her hips, hips roll, grunts, mewls, keens, gasps his name, gasps her name, begs, hot and heavy, heated kiss, passionate kiss, hungry kiss, `
        + `desperate kiss, bites his lip, bites her lip, grips the sheets, clutching the sheets, nails dig into, nails rake, slick with sweat, undresses, straddles, pins him down, pins her down`,
        'pulse', '#ff4660', 0.7, {
            adult: true, linger: 2,
            exit: `catches her breath, catches his breath, catching their breath, catching his breath, afterglow, falls asleep, drifts off, pulls away, cleans up, lies still, collapses beside, curls up against, `
                + `cuddles up, pillow talk, wipes him clean, wipes her clean, runs a bath, takes a shower, tucks him in, tucks her in, comes down from, basks`,
            sound: { file: 'breathing.mp3', volume: 45, mode: 'occasional', every: '14-35', len: 5 },
        }),

    // triggers (one-shot)
    TR('lightning', 'Lightning flash', `lightning, thunder, thunderclap, thunderstorm`, 'flash', 'thunder1.mp3, thunder2.mp3, thunder3.mp3', 80,
        { cooldown: 3, sound: { file: 'thunder1.mp3, thunder2.mp3, thunder3.mp3', volume: 80, delay: 350 } }),
    TR('burst', 'Burst (droplet splash)', `cum, cums, cumming, climax, climaxes, climaxing, orgasm, orgasms, orgasmic, spurt, spurts, spurting, ejaculate, ejaculates, ejaculation, comes undone, comes apart, tips over the edge, goes over the edge, reaches his peak, reaches her peak`, 'burst', 'spurt1.mp3, spurt2.mp3, spurt3.mp3', 70, { adult: true }),
    TR('lick', 'Lick (sound only)', `lick, licks, licking, licked, lapping, tongue swirls, tongue flicks, runs his tongue, runs her tongue, swirls his tongue, swirls her tongue, flicks his tongue, flicks her tongue`, 'none', 'lick1.mp3, lick2.mp3, lick3.mp3', 70, { adult: true }),
    TR('suck', 'Suck / slurp (sound only)', `suck, sucks, sucking, sucked, suckles, suckling, slurp, slurps, slurping, suckle, hollows his cheeks, hollows her cheeks, bobs his head, bobs her head, deepthroat, deep-throat, gagging, swallows around, mouth around`, 'none', 'suck1.mp3, suck2.mp3, suck3.mp3', 70, { adult: true }),
];

// Negative keywords: if one of these appears, the effect does not start, and it ends if it was active.
// Mostly the opposite feeling, or "it stopped / it's gone" wording.
const NEGATIVE = {
    rain: `rain stopped, stopped raining, the rain stops, rain let up, rain lets up, rain eased, rain eases, rain clears, no rain, not raining, dry weather, sun came out, sun comes out, rainbow`,
    snow: `snow stopped, stopped snowing, snow melted, snow melts, snow has melted, thaw, no snow, not snowing`,
    petals: `no petals, petals gone, petals have fallen away`,
    leaves: `bare branches, no leaves, leaves gone`,
    fireflies: `no fireflies, fireflies gone, fireflies vanish, fireflies fade`,
    stars: `cloudy night, overcast, no stars, stars hidden, clouds cover the stars, clouds covered the stars`,
    fog: `fog lifted, fog lifts, fog cleared, mist cleared, mist lifts, fog dissipates, fog burns off, no fog, clear air`,
    embers: `fire died, fire dies, fire went out, fire goes out, fire burned out, embers fade, embers die, extinguished, doused`,
    ocean: `no ocean, leaves the beach, leaves the shore, away from the shore`,
    dust: `dust settles, dust settled, no dust`,
    wind: `wind died down, wind dies down, wind stills, wind stopped, wind calms, wind subsided, still air, no wind, not windy`,
    sad: `happy, cheerful, joyful, delighted, overjoyed, elated, laughing, giggling, grinning, thrilled, ecstatic, tears of joy, happy tears, feeling better, cheered up`,
    happy: `not happy, unhappy, sad, saddened, depressed, feeling down, feeling low, miserable, gloomy, heartbroken, devastated, despair, hopeless, grieving, mourning`,
    tense: `calm, relaxed, relieved, relief, at ease, safe now, breathes easy, danger passed, danger has passed`,
    romantic: `hate, hatred, loathe, despise, contempt, disgusted, furious, angry`,
    flustered: `composed, unfazed, unbothered, collected, cool and collected, confident`,
    angry: `calmed down, calms down, cooled off, cools down, anger fades, forgave, forgives, laughed it off`,
    calm: `panic, panicking, furious, angry, rage, anxious, tense, afraid, terrified, frantic, agitated, restless`,
    melancholy: `cheerful, joyful, upbeat, delighted, thrilled, laughing`,
    fear: `safe, reassured, relieved, comforted, at ease, laughed it off`,
    mysterious: `obvious, clear as day, revealed, explained, nothing to hide, exposed`,
    playful: `serious, grave, solemn, stern, deadly serious, not joking, not kidding`,
    sleepy: `awake, wide awake, alert, energized, energised, refreshed, wakes up, jolts awake, snaps awake`,
    cozy: `freezing cold, shivering, uncomfortable, drafty`,
    anxious: `calm, relaxed, at ease, reassured, relieved, confident, unworried`,
    surprised: `unsurprised, as expected, not surprised, unfazed, knew it`,
    jealous: `trusting, secure, unbothered, happy for, glad for`,
    guilty: `unashamed, no regrets, guiltless, innocent, forgiven, forgives, absolved`,
    disgust: `delicious, delighted, tasty, appealing, appetizing, mouthwatering, pleasant`,
    proud: `ashamed, embarrassed, humbled, humiliated, defeated, failure, failed`,
    hopeful: `hopeless, despair, despairing, lost hope, gave up hope, gives up`,
    pain: `painless, pain faded, pain fades, feels better, healed, heals`,
    heat: `safeword, says stop, tells him to stop, tells her to stop, not in the mood, uninterested, pushes him away, pushes her away`,
};
for (const e of BUILTIN) if (NEGATIVE[e.id] !== undefined) e.negative = NEGATIVE[e.id];

// saved settings: one-time merge of new built-in vocabulary (never removes the user's own words)
const KW_VERSION = 4;
const KW_DROP = { rain: ['storm'] };
const KW_REMOVED = ['umbrella', 'freezing cold', 'murky', 'smog', 'moonlight', 'full moon', 'heart pounding', 'heart hammering', 'stiffens', 'freezes', 'flushed', 'growls', 'slams', 'slammed', 'secret', 'shadows', 'shrouded', 'unseen', 'concealed', 'goosebumps', 'jokes', 'mortified', 'wounded', 'groan', 'naked', 'pleasure!', 'warm smile']; // words removed because they overlapped other effects
const termBase = t => t.trim().toLowerCase().replace(/:\d*\.?\d+$/, '').replace(/!$/, '').trim();
function mergeTerms(have, want, drop = []) {
    const clean = t => t.replace(/:\d*\.?\d+$/, '').replace(/!$/, '').trim();
    const dropSet = new Set([...drop, ...KW_REMOVED].map(termBase));
    const list = String(have || '').split(',').map(x => clean(x)).filter(Boolean).filter(t => !dropSet.has(termBase(t)));
    const seen = new Set(list.map(termBase));
    for (const t of String(want || '').split(',').map(x => x.trim()).filter(Boolean)) {
        if (!seen.has(termBase(t))) { list.push(clean(t)); seen.add(termBase(t)); }
    }
    return list.join(', ');
}

const WEATHER_VISUALS = ['none', 'rain', 'snow', 'petals', 'leaves', 'fireflies', 'dust', 'stars', 'fog', 'embers'];
const TRIGGER_VISUALS = ['none', 'flash', 'burst'];
const TINT_STYLES = ['solid', 'soft-light', 'vignette', 'pulse'];

const DEFAULTS = {
    ver: SETTINGS_VERSION,
    enabled: true,
    weather: true,
    mood: true,
    adult: false,        // master switch for every adult-only effect
    intensity: 50,       // particle density
    moodStrength: 50,    // scales every mood tint
    linger: 6,           // messages an effect stays after its keyword is gone
    narrationOnly: false,
    layer: 'behind',     // behind | front
    reactTo: 'all',      // all | char | user
    restore: true,
    respectMotion: true,
    burstColor: '#f2efe6',
    sound: { enabled: false, volume: 60 },
    entries: [],
};

const clone = o => JSON.parse(JSON.stringify(o));

/* =====================================================================
   State + settings
   ===================================================================== */

let W_ = innerWidth, H_ = innerHeight, T = 0;
let bg, fg, flashEl;
const tintEls = new Map();
const lastFire = new Map();
const state = {
    weather: { id: null, strength: 1, age: 0 },
    mood: { id: null, level: 1, age: 0 },
};

const S = () => extension_settings[MODULE];
const byId = id => S().entries.find(e => e.id === id);
const isActive = e => !!e && e.enabled !== false && (!e.adult || S().adult);

function loadSettings() {
    const saved = extension_settings[MODULE] || {};
    const merged = Object.assign({}, DEFAULTS, saved);
    merged.sound = Object.assign({}, DEFAULTS.sound, saved.sound || {});
    // older versions stored a different keyword format: start from the built-ins once
    let entries = saved.ver === SETTINGS_VERSION && Array.isArray(saved.entries) ? saved.entries : [];
    const have = new Set(entries.map(e => e.id));
    for (const b of BUILTIN) if (!have.has(b.id)) entries.push(clone(b));
    // new fields added later: fill them in on saved built-ins, never overwrite the user's own edits
    for (const e of entries) {
        const b = BUILTIN.find(x => x.id === e.id);
        if (!b) continue;
        if (e.exit === undefined && b.exit !== undefined) e.exit = b.exit;
        if (e.negative === undefined && b.negative !== undefined) e.negative = b.negative;
        if (b.sound) {
            e.sound = e.sound || {};
            for (const k of ['mode', 'every', 'len']) if (e.sound[k] === undefined && b.sound[k] !== undefined) e.sound[k] = b.sound[k];
        }
    }
    if ((saved.kwVer || 0) < KW_VERSION) {
        for (const e of entries) {
            const b = BUILTIN.find(x => x.id === e.id);
            if (!b || !b.builtin) continue;
            e.keywords = mergeTerms(e.keywords, b.keywords, KW_DROP[e.id]);
            if (b.exit !== undefined) e.exit = mergeTerms(e.exit, b.exit);
        }
        setTimeout(() => saveSettingsDebounced(), 1500);
    }
    merged.kwVer = KW_VERSION;
    merged.entries = entries;
    merged.ver = SETTINGS_VERSION;
    extension_settings[MODULE] = merged;
}

// per-chat settings live in the chat's own metadata
function chatMeta() {
    const md = getContext().chatMetadata;
    if (!md) return { base: 'none', off: false };
    return md[MODULE] || (md[MODULE] = { base: 'none', off: false });
}

function saveChatMeta() {
    try { getContext().saveMetadata?.(); } catch (e) { console.warn('[Mood Weather] could not save chat data', e); }
}

/* =====================================================================
   Keyword scanning
   ===================================================================== */

const ruleCache = new Map();

// Matching rules (no symbols needed):
//   "rain"   matches the word and its common endings (rain, rains, rained, raining, rainy), never "rainbow" or "train".
//   "rain*"  optional: matches anything that starts with it (rainbow too).
//   "rain!"  optional: that exact word only, no endings.
//   "rain:1.5" optional: strength.
const ENDINGS = ['s', 'es', 'ed', 'd', 'ing', 'ly', 'y', 'ful', 'ness'];
function compile(str) {
    str = String(str || '');
    if (ruleCache.has(str)) return ruleCache.get(str);
    const terms = [];
    for (let raw of str.split(',')) {
        raw = raw.trim().toLowerCase();
        if (!raw) continue;
        let w = 1;
        const m = raw.match(/^(.*?):(\d*\.?\d+)$/);
        if (m) { raw = m[1].trim(); w = parseFloat(m[2]); }
        let mode = 'word';
        if (raw.endsWith('!')) { mode = 'exact'; raw = raw.slice(0, -1).trim(); }
        else if (raw.endsWith('*')) { mode = 'prefix'; raw = raw.slice(0, -1).trim(); }
        if (raw) terms.push({ raw, w, mode });
    }
    // "rain" already covers "raining": don't count the same hit twice
    const kept = terms.filter((t, i) => !terms.some((o, j) => j !== i && o.mode === 'word' && t.mode === 'word'
        && (o.raw === t.raw ? j < i : t.raw.startsWith(o.raw) && /^(?:s|es|ed|d|ing|ly|y|ful|ness)$/.test(t.raw.slice(o.raw.length)))));
    const rules = kept.map(({ raw, w, mode }) => {
        const esc = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const tail = mode === 'prefix' ? '' : mode === 'exact' ? '(?![\\p{L}])' : '(?:' + ENDINGS.join('|') + ')?(?![\\p{L}])';
        return { w, re: new RegExp('(^|[^\\p{L}])' + esc + tail, 'gu') };
    });
    ruleCache.set(str, rules);
    return rules;
}

// "not happy", "wasn't sad", "no rain", "without fear" must not count. "can't stop crying" still does.
const NEG_RE = /(?:^|[^\p{L}'’])(?:not|no|neither|nor|without|hardly|barely|\p{L}+n['’]t|ain['’]t)(?:[^\p{L}]+\p{L}+(?:['’]\p{L}+)?){0,1}[^\p{L}]*$/u;
const NEG_SPLIT = /[.!?;,:\n…—–]|(?:^|[^\p{L}])(?:but|and|so|yet|then)(?![\p{L}])/u;
function isNegated(text, start) {
    const pre = text.slice(Math.max(0, start - 45), start).split(NEG_SPLIT).pop();
    const m = NEG_RE.exec(pre);
    if (!m) return false;
    return !/(?:^|[^\p{L}])(?:stop|stopped|help|resist|hold back|keep from)/u.test(pre.slice(m.index));
}

function scan(text, str, negate = false) {
    let score = 0, max = 0, last = -1, lastEnd = -1;
    for (const r of compile(str)) {
        r.re.lastIndex = 0;
        let n = 0, m;
        while (n < 3 && (m = r.re.exec(text))) {
            if (m[0].length === 0) { r.re.lastIndex++; continue; }
            if (negate && isNegated(text, m.index + m[1].length)) continue;
            n++;
            last = Math.max(last, m.index);
            lastEnd = Math.max(lastEnd, m.index + m[0].length);
        }
        if (n) { score += r.w * n; max = Math.max(max, r.w); }
    }
    return { score, max, last, lastEnd };
}

function prepare(msg) {
    let t = String(msg.mes || '').toLowerCase();
    if (S().narrationOnly) t = t.replace(/["“”][^"“”]*["“”]/g, ' ');
    return t;
}

/* =====================================================================
   Scene logic
   ===================================================================== */

function process(msg, allowTriggers) {
    const s = S();
    if (!msg || msg.is_system) return;
    if (s.reactTo === 'char' && msg.is_user) return;
    if (s.reactTo === 'user' && !msg.is_user) return;

    const text = prepare(msg);
    const list = s.entries.filter(isActive);

    // weather: strongest match wins; a "clear" keyword after it cancels it
    let best = null;
    for (const e of list.filter(x => x.kind === 'weather')) {
        if (e.negative && scan(text, e.negative, true).score > 0) continue;
        const r = scan(text, e.keywords, true);
        if (r.score > 0 && (!best || r.score > best.score)) best = { id: e.id, ...r };
    }
    let clear = { score: 0, last: -1, lastEnd: -1 };
    for (const e of list.filter(x => x.kind === 'clear')) {
        const r = scan(text, e.keywords);
        if (r.score > 0) clear = { score: Math.max(clear.score, r.score), last: Math.max(clear.last, r.last), lastEnd: Math.max(clear.lastEnd, r.lastEnd) };
    }
    if (best && !(clear.score > 0 && clear.lastEnd >= best.lastEnd)) {
        state.weather = { id: best.id, strength: Math.min(2, Math.max(0.3, best.max)), age: 0 };
    } else if (clear.score > 0) {
        state.weather = { id: null, strength: 1, age: 0 };
    } else if (state.weather.id && ++state.weather.age > s.linger) {
        state.weather = { id: null, strength: 1, age: 0 };
    }

    const curW = byId(state.weather.id);
    if (curW?.negative && scan(text, curW.negative, true).score > 0) state.weather = { id: null, strength: 1, age: 0 };

    // mood: strongest match wins, fades after a few messages
    let mood = null;
    for (const e of list.filter(x => x.kind === 'mood')) {
        if (e.negative && scan(text, e.negative, true).score > 0) continue;
        const r = scan(text, e.keywords, true);
        if (r.score > 0 && (!mood || r.score > mood.score)) mood = { id: e.id, score: r.score, last: r.last };
    }
    if (mood) {
        // an "ends on" keyword that comes after the mood's own keywords ends it right away
        const ex = scan(text, byId(mood.id)?.exit);
        if (ex.score > 0 && ex.last > mood.last) state.mood = { id: null, level: 1, age: 0 };
        else state.mood = { id: mood.id, level: Math.min(1, Math.max(0.35, mood.score / 2.5)), age: 0 };
    } else if (state.mood.id) {
        const cur = byId(state.mood.id);
        if (scan(text, cur?.exit).score > 0) state.mood = { id: null, level: 1, age: 0 };
        else if (++state.mood.age > (cur?.linger ?? s.linger)) state.mood = { id: null, level: 1, age: 0 };
    }

    const curM = byId(state.mood.id);
    if (curM?.negative && scan(text, curM.negative, true).score > 0) state.mood = { id: null, level: 1, age: 0 };

    // triggers: one-shot visual + sound
    if (allowTriggers) {
        for (const e of list.filter(x => x.kind === 'trigger')) {
            if (scan(text, e.keywords).score > 0) fireTrigger(e, false);
        }
    }

    applyState();
}

function fireTrigger(e, force) {
    const now = Date.now();
    if (!force && now - (lastFire.get(e.id) || 0) < (e.cooldown ?? 4) * 1000) return;
    lastFire.set(e.id, now);
    if (e.visual === 'flash') flash();
    else if (e.visual === 'burst') fireBurst();
    if (e.sound?.file) Snd.playOnce(e.sound.file, (e.sound.volume ?? 70) / 100, e.sound.delay || 0);
}

function onMessage(id) {
    setTimeout(() => {
        const chat = getContext().chat || [];
        const msg = id !== undefined && chat[id] ? chat[id] : chat[chat.length - 1];
        process(msg, true);
    }, 60);
}

function resetState() {
    state.weather = { id: null, strength: 1, age: 0 };
    state.mood = { id: null, level: 1, age: 0 };
}

function onChatChanged() {
    resetState();
    if (S().restore) {
        const chat = getContext().chat || [];
        chat.slice(-4).forEach(m => process(m, false));
    }
    fillChatUI();
    applyState();
    renderQuick();
}

/* =====================================================================
   State -> visuals + sound
   ===================================================================== */

const reduced = () => S().respectMotion && matchMedia('(prefers-reduced-motion: reduce)').matches;
const density = () => S().intensity / 50;

function applyState() {
    if (!bg) return;
    const s = S();
    const meta = chatMeta();
    const on = s.enabled && !meta.off;
    const motionOk = !reduced();

    // weather: keyword scene first, otherwise this chat's ambient scene
    let wEntry = byId(state.weather.id);
    if (!isActive(wEntry) || wEntry.kind !== 'weather') {
        const base = meta.base && meta.base !== 'none' ? byId(meta.base) : null;
        wEntry = isActive(base) && base.kind === 'weather' ? base : null;
    }
    const wOn = on && s.weather && wEntry;
    const strength = state.weather.id && wEntry && wEntry.id === state.weather.id ? state.weather.strength : 1;

    for (const e of Object.values(FX)) {
        const act = wOn && motionOk && wEntry.visual === e.name;
        e.target = act ? 1 : 0;
        if (act) e.mult = strength;
    }

    // mood tint
    let activeMood = null;
    for (const e of s.entries.filter(x => x.kind === 'mood')) {
        const el = tintEls.get(e.id);
        if (!el) continue;
        const act = on && s.mood && isActive(e) && state.mood.id === e.id;
        if (act) activeMood = e;
        let op = 0;
        if (act) {
            op = e.tint.opacity * (s.moodStrength / 50);
            if (e.tint.style === 'pulse') {
                op *= 0.35 + 0.65 * state.mood.level;
                el.style.setProperty('--mw-period', (3.4 - 1.9 * state.mood.level).toFixed(2) + 's');
            }
        }
        el.style.opacity = Math.min(1, op);
        el.classList.toggle('mw-still', !motionOk);
    }

    bg.canvas.style.zIndex = s.layer === 'front' ? 2 : -2;

    // loops (weather ambience + mood loops)
    const want = new Map();
    if (wOn && wEntry.sound?.file) want.set('w:' + wEntry.id, { file: firstFile(wEntry.sound.file), vol: (wEntry.sound.volume ?? 60) / 100 });
    const occasional = activeMood?.sound?.file && activeMood.sound.mode === 'occasional';
    if (activeMood?.sound?.file && !occasional) want.set('m:' + activeMood.id, { file: firstFile(activeMood.sound.file), vol: (activeMood.sound.volume ?? 50) / 100 });
    Snd.setLoops(want);
    Snd.setOccasional(on && occasional ? activeMood : null);
    updateQuickStatus();

    ensureLoop();
}

const firstFile = f => String(f).split(',')[0].trim();

function syncTintEls() {
    const root = document.getElementById('mw_root');
    const moods = S().entries.filter(e => e.kind === 'mood');
    const ids = new Set(moods.map(e => e.id));
    for (const [id, el] of [...tintEls]) {
        if (!ids.has(id)) { el.remove(); tintEls.delete(id); }
    }
    for (const e of moods) {
        let el = tintEls.get(e.id);
        if (!el) {
            el = document.createElement('div');
            tintEls.set(e.id, el);
            root.insertBefore(el, fg.canvas);
        }
        el.className = 'mw-mood mw-' + (e.tint?.style || 'solid');
        el.style.setProperty('--mw-color', e.tint?.color || '#000000');
    }
}

function buildOverlay() {
    const root = document.createElement('div');
    root.id = 'mw_root';
    const mk = (tag, id) => { const el = document.createElement(tag); if (id) el.id = id; return el; };

    const cbg = mk('canvas', 'mw_canvas_bg');
    const cfg = mk('canvas', 'mw_canvas_fg');
    flashEl = mk('div', 'mw_flash');
    root.append(cbg, cfg, flashEl);
    document.body.append(root);

    bg = { canvas: cbg, ctx: cbg.getContext('2d') };
    fg = { canvas: cfg, ctx: cfg.getContext('2d') };
    resize();
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) ensureLoop(); });
}

function resize() {
    W_ = innerWidth; H_ = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    for (const c of [bg, fg]) {
        c.canvas.width = Math.round(W_ * dpr);
        c.canvas.height = Math.round(H_ * dpr);
        c.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
}

/* =====================================================================
   Sound (Web Audio: seamless loops, crossfades, one-shots)
   Files live in the "sounds" folder next to this file.
   ===================================================================== */

const Snd = {
    ctx: null, master: null,
    buffers: new Map(), loops: new Map(), starting: new Set(), want: new Map(),

    ensure() {
        if (this.ctx) return true;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        return true;
    },

    url(file) {
        return /^(https?:|data:|\/)/.test(file) ? file : SOUND_BASE + encodeURIComponent(file);
    },

    load(file) {
        if (this.buffers.has(file)) return this.buffers.get(file);
        const p = fetch(this.url(file))
            .then(r => { if (!r.ok) throw new Error(r.status + ' ' + file); return r.arrayBuffer(); })
            .then(b => this.ctx.decodeAudioData(b))
            .catch(err => { console.warn('[Mood Weather] sound not loaded:', file, err); return null; });
        this.buffers.set(file, p);
        return p;
    },

    setLoops(map) {
        this.want = map;
        this.reconcile();
    },

    reconcile() {
        const on = S().sound.enabled;
        if (on && !this.ensure()) return;
        if (!this.ctx) return;
        this.master.gain.value = S().sound.volume / 100;
        const want = on ? this.want : new Map();
        for (const [key, l] of [...this.loops]) {
            const w = want.get(key);
            if (!w || w.file !== l.file) this.stopLoop(key);
            else l.gain.gain.setTargetAtTime(w.vol, this.ctx.currentTime, 0.4);
        }
        for (const [key, w] of want) {
            if (!this.loops.has(key) && !this.starting.has(key)) this.startLoop(key, w);
        }
    },

    async startLoop(key, w) {
        this.starting.add(key);
        const buf = await this.load(w.file);
        this.starting.delete(key);
        const still = this.want.get(key);
        if (!buf || !still || still.file !== w.file || !S().sound.enabled || this.loops.has(key)) return;
        const ctx = this.ctx;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        // skip the few ms of mp3 encoder padding at both ends so the loop stays seamless
        const pad = Math.min(0.05, buf.duration * 0.02);
        src.loopStart = pad;
        src.loopEnd = buf.duration - pad;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(gain).connect(this.master);
        src.start(0, pad + Math.random() * Math.max(0, buf.duration - 2 * pad));
        gain.gain.setTargetAtTime(still.vol, ctx.currentTime, 0.8);
        this.loops.set(key, { src, gain, file: w.file });
    },

    stopLoop(key) {
        const l = this.loops.get(key);
        if (!l) return;
        this.loops.delete(key);
        const t = this.ctx.currentTime;
        l.gain.gain.setTargetAtTime(0, t, 0.6);
        try { l.src.stop(t + 3); } catch (e) { /* already stopped */ }
    },

    // occasional: while a mood is active, play a short random snippet every N seconds (never overlapping a trigger sound)
    occ: { id: null, timer: 0 },
    lastOneShot: 0,

    setOccasional(entry) {
        const id = entry ? entry.id + '|' + entry.sound.file + '|' + entry.sound.every + '|' + entry.sound.len : null;
        if (this.occ.id === id) return;
        clearTimeout(this.occ.timer);
        this.occ = { id, timer: 0 };
        if (entry) this.scheduleOcc(entry.id, id, true);
    },

    scheduleOcc(entryId, id, first) {
        const [a, b] = String(byId(entryId)?.sound?.every || '14-35').split('-').map(Number);
        const lo = Math.max(2, a || 14), hi = Math.max(lo, b || lo);
        const wait = (first ? rand(3, 8) : rand(lo, hi)) * 1000;
        this.occ.timer = setTimeout(() => {
            if (this.occ.id !== id) return;
            const e = byId(entryId);
            if (e && S().sound.enabled && Date.now() - this.lastOneShot > 3500) this.playSnippet(e.sound);
            this.scheduleOcc(entryId, id, false);
        }, wait);
    },

    async playSnippet(snd) {
        if (!this.ensure()) return;
        this.ctx.resume?.();
        const list = String(snd.file).split(',').map(x => x.trim()).filter(Boolean);
        if (!list.length) return;
        const buf = await this.load(list[Math.floor(Math.random() * list.length)]);
        if (!buf) return;
        const len = Math.min(buf.duration, Math.max(1, snd.len || 5));
        const start = buf.duration > len + 0.2 ? rand(0, buf.duration - len) : 0;
        const t = this.ctx.currentTime;
        const vol = (snd.volume ?? 45) / 100;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(vol, t + Math.min(0.6, len / 3));
        gain.gain.setValueAtTime(vol, t + len - Math.min(0.8, len / 3));
        gain.gain.linearRampToValueAtTime(0, t + len);
        src.connect(gain).connect(this.master);
        src.start(t, start, len);
    },

    async playOnce(files, vol, delayMs) {
        this.lastOneShot = Date.now();
        if (!S().sound.enabled || !this.ensure()) return;
        this.ctx.resume?.();
        const list = String(files).split(',').map(x => x.trim()).filter(Boolean);
        if (!list.length) return;
        const buf = await this.load(list[Math.floor(Math.random() * list.length)]);
        if (!buf) return;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const gain = this.ctx.createGain();
        gain.gain.value = vol;
        src.connect(gain).connect(this.master);
        src.start(this.ctx.currentTime + (delayMs || 0) / 1000);
    },
};

// browsers only allow audio after a tap: wake the audio engine on the first one
function unlockAudio() {
    if (!S().sound.enabled) return;
    if (Snd.ensure()) { Snd.ctx.resume?.(); Snd.reconcile(); }
}

/* =====================================================================
   Particle engine
   ===================================================================== */

const rand = (a, b) => a + Math.random() * (b - a);

function sprite(size, stops) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [o, col] of stops) gr.addColorStop(o, col);
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return c;
}
let GLOW, FOG;
function makeSprites() {
    GLOW = sprite(32, [[0, 'rgba(255,245,170,1)'], [0.3, 'rgba(255,230,120,0.5)'], [1, 'rgba(255,220,100,0)']]);
    FOG = sprite(128, [[0, 'rgba(205,212,222,0.55)'], [1, 'rgba(205,212,222,0)']]);
}

// falling petals / leaves share one factory
function fallingFx(max, colors, sMin, sMax, vMin, vMax, spin) {
    return {
        max,
        spawn(init) {
            return {
                x: rand(-40, W_), y: init ? rand(0, H_) : rand(-30, -8), v: rand(vMin, vMax), vx: rand(15, 50),
                rot: rand(0, 6.28), vr: rand(-spin, spin), s: rand(sMin, sMax), ph: rand(0, 6.28),
                color: colors[Math.floor(Math.random() * colors.length)],
            };
        },
        move(p, dt) { p.y += p.v * dt; p.x += (p.vx + Math.sin(T * 1.2 + p.ph) * 25) * dt; p.rot += p.vr * dt; },
        off(p) { return p.y > H_ + 20 || p.x > W_ + 40; },
        draw(c, list, a) {
            c.globalAlpha = 0.75 * a;
            for (const p of list) {
                c.save();
                c.translate(p.x, p.y);
                c.rotate(p.rot);
                c.fillStyle = p.color;
                c.beginPath();
                c.ellipse(0, 0, p.s, p.s * 0.55, 0, 0, 6.2832);
                c.fill();
                c.restore();
            }
            c.globalAlpha = 1;
        },
    };
}

const FX = {
    rain: {
        max: 130,
        spawn(init) {
            const sp = 0.7 + 0.3 * this.mult;
            return { x: rand(-100, W_), y: init ? rand(0, H_) : rand(-60, -5), v: rand(650, 1000) * sp, vx: rand(60, 100), len: rand(10, 22) };
        },
        move(p, dt) { p.x += p.vx * dt; p.y += p.v * dt; },
        off(p) { return p.y > H_ + 30 || p.x > W_ + 60; },
        draw(c, list, a) {
            c.strokeStyle = `rgba(185,205,255,${0.5 * a})`;
            c.lineWidth = 1.1;
            c.beginPath();
            for (const p of list) {
                const k = p.len / Math.hypot(p.vx, p.v);
                c.moveTo(p.x, p.y);
                c.lineTo(p.x - p.vx * k, p.y - p.v * k);
            }
            c.stroke();
        },
    },
    snow: {
        max: 80,
        spawn(init) {
            const x = rand(0, W_);
            return { x, x0: x, y: init ? rand(0, H_) : rand(-15, -3), v: rand(20, 55), r: rand(1, 2.8), ph: rand(0, 6.28), amp: rand(8, 26) };
        },
        move(p, dt) { p.y += p.v * dt; p.x = p.x0 + Math.sin(T * 0.7 + p.ph) * p.amp; },
        off(p) { return p.y > H_ + 10; },
        draw(c, list, a) {
            c.fillStyle = `rgba(255,255,255,${0.8 * a})`;
            c.beginPath();
            for (const p of list) { c.moveTo(p.x + p.r, p.y); c.arc(p.x, p.y, p.r, 0, 6.2832); }
            c.fill();
        },
    },
    petals: fallingFx(22, ['#f6b9ca', '#f2a3bb', '#fbd0dc', '#eaa0b4'], 4, 8, 28, 60, 2),
    leaves: fallingFx(20, ['#c4682a', '#a6471d', '#d89a3a', '#8a5a2b'], 5, 10, 35, 70, 3),
    fireflies: {
        max: 18,
        spawn() {
            return { x: rand(0, W_), y: rand(H_ * 0.3, H_ * 0.95), vx: rand(-15, 15), vy: rand(-15, 15), ph: rand(0, 6.28), sp: rand(0.8, 2), size: rand(14, 28) };
        },
        move(p, dt) {
            p.vx = Math.max(-25, Math.min(25, p.vx + rand(-30, 30) * dt));
            p.vy = Math.max(-25, Math.min(25, p.vy + rand(-30, 30) * dt));
            p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.x < 0 || p.x > W_) p.vx = -p.vx;
            if (p.y < H_ * 0.2 || p.y > H_) p.vy = -p.vy;
        },
        off() { return false; },
        draw(c, list, a) {
            for (const p of list) {
                c.globalAlpha = (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(T * p.sp + p.ph))) * a;
                c.drawImage(GLOW, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
            }
            c.globalAlpha = 1;
        },
    },
    dust: {
        max: 30,
        spawn() {
            return { x: rand(0, W_), y: rand(0, H_), vx: rand(-6, 6), vy: rand(-5, 5), ph: rand(0, 6.28), sp: rand(0.4, 1.2), size: rand(6, 14) };
        },
        move(p, dt) {
            p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.x < 0 || p.x > W_) p.vx = -p.vx;
            if (p.y < 0 || p.y > H_) p.vy = -p.vy;
        },
        off() { return false; },
        draw(c, list, a) {
            for (const p of list) {
                c.globalAlpha = (0.12 + 0.28 * (0.5 + 0.5 * Math.sin(T * p.sp + p.ph))) * a;
                c.drawImage(GLOW, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
            }
            c.globalAlpha = 1;
        },
    },
    stars: {
        max: 55,
        spawn() {
            return { x: rand(0, W_), y: rand(0, H_ * 0.6), r: rand(0.6, 1.6), ph: rand(0, 6.28), sp: rand(0.6, 2) };
        },
        move() { },
        off() { return false; },
        draw(c, list, a) {
            c.fillStyle = '#fff';
            for (const p of list) {
                c.globalAlpha = (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(T * p.sp + p.ph))) * a;
                c.beginPath();
                c.arc(p.x, p.y, p.r, 0, 6.2832);
                c.fill();
            }
            c.globalAlpha = 1;
        },
    },
    fog: {
        max: 7,
        spawn(init) {
            const size = rand(260, 480);
            return { x: init ? rand(-200, W_) : -size, y: rand(H_ * 0.3, H_), size, vx: rand(6, 16), ph: rand(0, 6.28) };
        },
        move(p, dt) { p.x += p.vx * dt; p.y += Math.sin(T * 0.2 + p.ph) * 4 * dt; },
        off(p) { return p.x - p.size / 2 > W_; },
        draw(c, list, a) {
            c.globalAlpha = 0.4 * a;
            for (const p of list) c.drawImage(FOG, p.x - p.size / 2, p.y - p.size * 0.3, p.size, p.size * 0.6);
            c.globalAlpha = 1;
        },
    },
    embers: {
        max: 34,
        spawn(init) {
            return { x: rand(0, W_), y: init ? rand(0, H_) : H_ + 10, v: rand(25, 70), ph: rand(0, 6.28), r: rand(0.8, 2.2), sp: rand(2, 5) };
        },
        move(p, dt) { p.y -= p.v * dt; p.x += Math.sin(T * 1.5 + p.ph) * 18 * dt; },
        off(p) { return p.y < -10; },
        draw(c, list, a) {
            c.fillStyle = 'rgb(255,150,60)';
            for (const p of list) {
                c.globalAlpha = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(T * p.sp + p.ph))) * a;
                c.beginPath();
                c.arc(p.x, p.y, p.r, 0, 6.2832);
                c.fill();
            }
            c.globalAlpha = 1;
        },
    },
};
for (const [name, e] of Object.entries(FX)) Object.assign(e, { name, p: [], fade: 0, target: 0, mult: 1 });

function stepEffect(e, dt) {
    e.fade += (e.target - e.fade) * Math.min(1, dt * 1.4);
    if (e.target === 0 && e.fade < 0.02) { e.fade = 0; e.p.length = 0; return false; }
    const want = Math.round(e.max * density() * e.mult * Math.min(1, e.fade * 1.5));
    const init = e.fade < 0.6;
    while (e.p.length < want) e.p.push(e.spawn(init));
    for (let i = e.p.length - 1; i >= 0; i--) {
        const p = e.p[i];
        e.move(p, dt);
        if (e.off(p)) {
            if (e.p.length > want) e.p.splice(i, 1);
            else Object.assign(p, e.spawn(false));
        }
    }
    if (e.p.length > want + 3) e.p.pop();
    e.draw(bg.ctx, e.p, e.fade * 0.85);
    return true;
}

/* lightning: short, low-intensity double flash (skipped when reduce-motion is on) */

function flash() {
    if (!flashEl || !S().enabled || chatMeta().off || reduced()) return;
    flashEl.animate(
        [{ opacity: 0 }, { opacity: 0.32 }, { opacity: 0.04 }, { opacity: 0.24 }, { opacity: 0 }],
        { duration: 800, easing: 'ease-out' },
    );
}

/* burst: short one-shot droplets, drawn on the front canvas */

const sparks = [];
let pending = 0;

function fireBurst() {
    if (!S().enabled || chatMeta().off || reduced()) return;
    const rect = document.getElementById('chat')?.getBoundingClientRect() || { left: 0, top: 0, width: W_, height: H_ };
    const waves = 2 + Math.floor(Math.random() * 2);
    for (let k = 0; k < waves; k++) {
        pending++;
        setTimeout(() => { pending--; emit(rect); ensureLoop(); }, k * (260 + Math.random() * 160));
    }
    ensureLoop();
}

function emit(r) {
    const ox = r.left + r.width * rand(0.25, 0.75);
    const oy = r.top + r.height * rand(0.5, 0.85);
    const n = Math.round(10 + 10 * density());
    for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + rand(-0.75, 0.75);
        const sp = rand(200, 480);
        sparks.push({ x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, max: rand(0.7, 1.4), r: rand(1.5, 3.2) });
    }
}

function stepSparks(dt) {
    if (!sparks.length) return pending > 0;
    const c = fg.ctx;
    c.fillStyle = S().burstColor;
    for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.t += dt;
        if (p.t > p.max) { sparks.splice(i, 1); continue; }
        p.vy += 950 * dt;
        p.vx *= 0.995;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        c.globalAlpha = (1 - p.t / p.max) * 0.9;
        c.beginPath();
        c.ellipse(p.x, p.y, p.r * (1 + Math.hypot(p.vx, p.vy) * 0.004), p.r, Math.atan2(p.vy, p.vx), 0, 6.2832);
        c.fill();
    }
    c.globalAlpha = 1;
    return true;
}

/* loop: only runs while something is visible */

let raf = 0, last = 0;

function ensureLoop() {
    if (raf || document.hidden || !bg) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
}

function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    T += dt;
    bg.ctx.clearRect(0, 0, W_, H_);
    fg.ctx.clearRect(0, 0, W_, H_);
    let busy = false;
    for (const e of Object.values(FX)) if (stepEffect(e, dt)) busy = true;
    if (stepSparks(dt)) busy = true;
    if (busy) raf = requestAnimationFrame(tick);
}

/* =====================================================================
   Settings UI
   ===================================================================== */

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const opts = (list, cur) => list.map(v => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');

function check(k, label) {
    return `<div class="mw-row"><label class="checkbox_label"><input type="checkbox" data-k="${k}"><span>${label}</span></label></div>`;
}

function buildSettings(mount) {
    const html = `
    <div id="mw_settings" class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header">
            <b>Mood Weather</b>
            <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content">
            ${check('enabled', 'Enable Mood Weather (master switch)')}
            ${check('weather', 'Weather effects')}
            ${check('mood', 'Mood tint')}
            ${check('adult', 'Enable adult-only effects (off by default)')}

            <div class="mw-sec">This chat only</div>
            <div class="mw-row"><label>Ambient scene (stays on unless a keyword changes it)</label>
                <select class="text_pole" data-chat="base"></select></div>
            <div class="mw-row"><label class="checkbox_label"><input type="checkbox" data-chat="off"><span>Mute all effects in this chat</span></label></div>

            <div class="mw-sec">Sound</div>
            <small>Needs the files in the extension's "sounds" folder. Browsers only allow audio after a tap, so tap anywhere once after turning this on.</small>
            ${check('sound.enabled', 'Enable sound (off by default)')}
            <div class="mw-row"><label>Master volume <span data-v="sound.volume"></span></label><input type="range" min="0" max="100" data-k="sound.volume"></div>

            <div class="mw-sec">Feel</div>
            <div class="mw-row"><label>Particle density <span data-v="intensity"></span></label><input type="range" min="10" max="100" data-k="intensity"></div>
            <div class="mw-row"><label>Mood tint strength <span data-v="moodStrength"></span></label><input type="range" min="10" max="100" data-k="moodStrength"></div>
            <div class="mw-row"><label>Keep an effect for N messages after its keyword is gone</label><input type="number" class="text_pole" min="1" max="50" data-k="linger" style="width:70px"></div>
            <div class="mw-row"><label>Weather layer</label>
                <select class="text_pole" data-k="layer"><option value="behind">Behind chat</option><option value="front">Over chat</option></select></div>
            <small>If you can't see weather in "Behind chat", your theme's chat background is opaque. Use "Over chat".</small>
            <div class="mw-row"><label>React to</label>
                <select class="text_pole" data-k="reactTo"><option value="all">Both</option><option value="char">Character only</option><option value="user">Me only</option></select></div>
            ${check('narrationOnly', 'Ignore text inside "quotes" (narration only)')}
            ${check('restore', 'Restore the scene when opening a chat')}
            ${check('respectMotion', 'Respect "reduce motion" (no particles, no flashes)')}
            <div class="mw-row"><label>Burst color</label><input type="color" data-k="burstColor"></div>
            <div class="mw-row"><input class="menu_button" type="button" id="mw_stop" value="Stop all effects now"></div>

            <div class="mw-sec">Effects</div>
            <small>Every weather, mood and trigger is listed here. Tap one to edit its keywords, look and sound. Keywords: comma separated. Just write the word: "rain" also catches rains, raining and rainy, but not "rainbow". Add * to catch anything starting with it (rain*), or ! for that exact word only.</small>
            <div id="mw_entries"></div>

            <div class="mw-row">
                <select class="text_pole" id="mw_add_kind" style="flex:1">
                    <option value="weather">New weather</option><option value="mood">New mood</option><option value="trigger">New trigger (one-shot)</option>
                </select>
                <input class="menu_button" type="button" id="mw_add" value="Add">
            </div>

            <details>
                <summary>Backup / share effects (JSON)</summary>
                <div class="mw-row">
                    <input class="menu_button" type="button" id="mw_export" value="Copy all effects">
                    <input class="menu_button" type="button" id="mw_import" value="Import from box">
                </div>
                <textarea class="text_pole" rows="4" id="mw_json" placeholder="Paste effects JSON here, then press Import"></textarea>
            </details>
        </div>
    </div>`;

    $(mount).append(html);
    fillUI();
    renderEntries();
    bindUI();
}

function getPath(o, p) { return p.split('.').reduce((a, k) => a?.[k], o); }
function setPath(o, p, v) {
    const ks = p.split('.');
    const l = ks.pop();
    ks.reduce((a, k) => (a[k] ??= {}), o)[l] = v;
}

function fillUI() {
    $('#mw_settings [data-k]').each(function () {
        const v = getPath(S(), this.dataset.k);
        if (this.type === 'checkbox') this.checked = !!v;
        else this.value = v;
    });
    updateLabels();
    fillChatUI();
}

function fillChatUI() {
    const sel = $('#mw_settings [data-chat="base"]');
    if (!sel.length) return;
    const meta = chatMeta();
    const weather = S().entries.filter(e => e.kind === 'weather');
    sel.html('<option value="none">None</option>' + weather.map(e => `<option value="${esc(e.id)}">${esc(e.label)}</option>`).join(''));
    sel.val(meta.base || 'none');
    $('#mw_settings [data-chat="off"]').prop('checked', !!meta.off);
}

function updateLabels() {
    $('#mw_settings [data-v]').each(function () { this.textContent = getPath(S(), this.dataset.v); });
}

/* ----- effect editor ----- */

const GROUPS = [['weather', 'Weather'], ['mood', 'Moods'], ['trigger', 'Triggers (one-shot)'], ['clear', 'Other']];

function renderEntries() {
    const html = GROUPS.map(([kind, title]) => {
        const list = S().entries.filter(e => e.kind === kind);
        if (!list.length) return '';
        return `<div class="mw-group">${title}</div>` + list.map(entryHtml).join('');
    }).join('');
    $('#mw_entries').html(html);
}

function entryHtml(e) {
    const kindBlock = {
        weather: () => `<label>Look</label><select class="text_pole" data-f="visual">${opts(WEATHER_VISUALS, e.visual)}</select>`,
        mood: () => `
            <div class="mw-row"><label>Style</label><select class="text_pole" data-f="tint.style">${opts(TINT_STYLES, e.tint?.style)}</select></div>
            <div class="mw-row"><label>Color</label><input type="color" data-f="tint.color" value="${esc(e.tint?.color || '#000000')}"></div>
            <div class="mw-row"><label>Strength <span data-fv="tint.opacity">${Math.round((e.tint?.opacity ?? 0.3) * 100)}</span></label>
                <input type="range" min="5" max="100" data-f="tint.opacity" value="${Math.round((e.tint?.opacity ?? 0.3) * 100)}"></div>
            <div class="mw-row"><label>Keep for N messages (blank = global)</label>
                <input type="number" class="text_pole" min="1" max="50" data-f="linger" value="${esc(e.linger ?? '')}" style="width:70px"></div>
            <label>Ends on (optional keywords: if one appears after this mood's keywords, the mood stops right away)</label>
            <textarea class="text_pole" rows="2" data-f="exit" placeholder="e.g. afterglow, falls asleep">${esc(e.exit || '')}</textarea>`,
        trigger: () => `
            <div class="mw-row"><label>Look</label><select class="text_pole" data-f="visual">${opts(TRIGGER_VISUALS, e.visual)}</select></div>
            <div class="mw-row"><label>Cooldown (seconds)</label>
                <input type="number" class="text_pole" min="0" max="120" data-f="cooldown" value="${esc(e.cooldown ?? 4)}" style="width:70px"></div>`,
        clear: () => '',
    }[e.kind]();

    const soundBlock = e.kind === 'clear' ? '' : `
        <label>Sound file(s) ${e.kind === 'trigger' ? '(one is picked at random, comma separated)' : e.kind === 'mood' ? '(see "Sound plays" below)' : '(loops while active)'}</label>
        <input class="text_pole" data-f="sound.file" value="${esc(e.sound?.file || '')}" placeholder="rain.mp3 (file in the sounds folder, or a full URL)">
        <div class="mw-row"><label>Volume <span data-fv="sound.volume">${esc(e.sound?.volume ?? 60)}</span></label>
            <input type="range" min="0" max="100" data-f="sound.volume" value="${esc(e.sound?.volume ?? 60)}"></div>
        ${e.kind === 'mood' ? `<div class="mw-row"><label>Sound plays</label>
            <select class="text_pole" data-f="sound.mode"><option value="loop"${e.sound?.mode !== 'occasional' ? ' selected' : ''}>Constantly (loop)</option><option value="occasional"${e.sound?.mode === 'occasional' ? ' selected' : ''}>Now and then (short snippets)</option></select></div>
            <div class="mw-row"><label>Every N seconds (min-max)</label>
                <input class="text_pole" data-f="sound.every" value="${esc(e.sound?.every ?? '14-35')}" style="width:90px"></div>
            <div class="mw-row"><label>Snippet length (seconds)</label>
                <input type="number" class="text_pole" min="1" max="30" data-f="sound.len" value="${esc(e.sound?.len ?? 5)}" style="width:70px"></div>` : ''}
        ${e.kind === 'trigger' ? `<div class="mw-row"><label>Delay (ms)</label>
            <input type="number" class="text_pole" min="0" max="5000" data-f="sound.delay" value="${esc(e.sound?.delay ?? 0)}" style="width:80px"></div>` : ''}`;

    return `<details class="mw-entry" data-eid="${esc(e.id)}">
        <summary>${esc(e.label)}${e.adult ? ' <small>(adult)</small>' : ''}${e.enabled === false ? ' <small>(off)</small>' : ''}</summary>
        <div class="mw-row">
            <label class="checkbox_label"><input type="checkbox" data-f="enabled"${e.enabled !== false ? ' checked' : ''}><span>Enabled</span></label>
            ${e.builtin ? '' : `<label class="checkbox_label"><input type="checkbox" data-f="adult"${e.adult ? ' checked' : ''}><span>Adult-only</span></label>`}
        </div>
        <label>Name</label>
        <input class="text_pole" data-f="label" value="${esc(e.label)}">
        <label>Keywords</label>
        <textarea class="text_pole" rows="2" data-f="keywords">${esc(e.keywords)}</textarea>
        ${(e.kind === 'weather' || e.kind === 'mood') ? `<label>Negative keywords (if one appears, this ${e.kind} does not start, and stops if it is on)</label>
        <textarea class="text_pole" rows="2" data-f="negative" placeholder="${e.kind === 'weather' ? 'e.g. rain stopped, no rain' : 'e.g. the opposite feeling'}">${esc(e.negative || '')}</textarea>` : ''}
        ${kindBlock}
        ${soundBlock}
        <div class="mw-row">
            ${e.kind === 'clear' ? '' : '<input class="menu_button" type="button" data-act="test" value="Test">'}
            ${e.builtin ? '<input class="menu_button" type="button" data-act="reset" value="Reset to default">' : '<input class="menu_button" type="button" data-act="delete" value="Delete">'}
        </div>
    </details>`;
}

function newEntry(kind) {
    const id = 'custom_' + Date.now().toString(36);
    const base = { id, label: 'New ' + kind, kind, enabled: true, keywords: '', builtin: false };
    if (kind === 'weather') return { ...base, visual: 'rain', sound: { file: '', volume: 60 } };
    if (kind === 'mood') return { ...base, tint: { style: 'soft-light', color: '#ffffff', opacity: 0.3 }, sound: { file: '', volume: 50 } };
    return { ...base, visual: 'none', cooldown: 4, sound: { file: '', volume: 70, delay: 0 } };
}

function refreshAfterEntryChange() {
    ruleCache.clear();
    syncTintEls();
    saveSettingsDebounced();
    applyState();
}

function bindUI() {
    // general settings
    $('#mw_settings').on('input change', '[data-k]', function () {
        const k = this.dataset.k;
        let v;
        if (this.type === 'checkbox') v = this.checked;
        else if (this.type === 'number' || this.type === 'range') v = Number(this.value);
        else v = this.value;
        setPath(S(), k, v);
        updateLabels();
        saveSettingsDebounced();
        if (k === 'sound.enabled') unlockAudio();
        Snd.reconcile();
        applyState();
    });

    // per-chat settings
    $('#mw_settings').on('input change', '[data-chat]', function () {
        chatMeta()[this.dataset.chat] = this.type === 'checkbox' ? this.checked : this.value;
        saveChatMeta();
        applyState();
    });

    $('#mw_stop').on('click', () => { resetState(); applyState(); });

    // effect editor fields
    $('#mw_entries').on('input change', '[data-f]', function () {
        const box = this.closest('.mw-entry');
        const e = byId(box.dataset.eid);
        if (!e) return;
        const f = this.dataset.f;
        let v;
        if (this.type === 'checkbox') v = this.checked;
        else if (this.type === 'range' || this.type === 'number') v = this.value === '' ? undefined : Number(this.value);
        else v = this.value;
        if (f === 'tint.opacity') v = v / 100;
        setPath(e, f, v);
        $(box).find(`[data-fv="${f}"]`).text(this.value);
        if (f === 'label' || f === 'enabled' || f === 'adult') {
            $(box).children('summary').html(esc(e.label) + (e.adult ? ' <small>(adult)</small>' : '') + (e.enabled === false ? ' <small>(off)</small>' : ''));
        }
        if (f === 'label') { fillChatUI(); renderQuick(); }
        refreshAfterEntryChange();
    });

    $('#mw_entries').on('click', '[data-act]', function () {
        const box = this.closest('.mw-entry');
        const e = byId(box.dataset.eid);
        const act = this.dataset.act;
        if (!e) return;
        if (act === 'test') return runTest(e);
        if (act === 'delete') {
            S().entries = S().entries.filter(x => x.id !== e.id);
            if (state.weather.id === e.id) state.weather = { id: null, strength: 1, age: 0 };
            if (state.mood.id === e.id) state.mood = { id: null, level: 1, age: 0 };
        }
        if (act === 'reset') {
            const def = BUILTIN.find(b => b.id === e.id);
            if (def) S().entries[S().entries.indexOf(e)] = clone(def);
        }
        renderEntries();
        fillChatUI();
        refreshAfterEntryChange();
    });

    $('#mw_add').on('click', () => {
        const e = newEntry($('#mw_add_kind').val());
        S().entries.push(e);
        renderEntries();
        fillChatUI();
        refreshAfterEntryChange();
        $(`#mw_entries [data-eid="${e.id}"]`).attr('open', true)[0]?.scrollIntoView({ block: 'center' });
    });

    $('#mw_export').on('click', async () => {
        const json = JSON.stringify(S().entries, null, 2);
        $('#mw_json').val(json);
        try { await navigator.clipboard.writeText(json); window.toastr?.success('Effects copied'); }
        catch (e) { window.toastr?.info('Copy failed, the JSON is in the box instead'); }
    });

    $('#mw_import').on('click', () => {
        try {
            const arr = JSON.parse($('#mw_json').val());
            if (!Array.isArray(arr)) throw new Error('not a list');
            let n = 0;
            for (const raw of arr) {
                if (!raw || typeof raw.id !== 'string' || !['weather', 'mood', 'trigger', 'clear'].includes(raw.kind)) continue;
                const i = S().entries.findIndex(x => x.id === raw.id);
                if (i >= 0) S().entries[i] = raw; else S().entries.push(raw);
                n++;
            }
            renderEntries();
            fillChatUI();
            refreshAfterEntryChange();
            window.toastr?.success(`Imported ${n} effect(s)`);
        } catch (e) {
            window.toastr?.error('Could not read that JSON');
        }
    });
}

function runTest(e) {
    if (!isActive(e)) {
        window.toastr?.info(e.adult && !S().adult ? 'Turn on adult-only effects first.' : 'This effect is disabled.');
        return;
    }
    unlockAudio();
    if (e.kind === 'weather') state.weather = { id: e.id, strength: 1, age: 0 };
    else if (e.kind === 'mood') state.mood = { id: e.id, level: 1, age: 0 };
    else if (e.kind === 'trigger') fireTrigger(e, true);
    applyState();
}

/* =====================================================================
   Quick menu (floating panel)
   ===================================================================== */

let quick = null;

const labelOf = id => byId(id)?.label || 'None';

function updateQuickStatus() {
    const box = quick && !quick.hidden && quick.querySelector('[data-q="status"]');
    if (!box) return;
    const meta = chatMeta();
    const w = state.weather.id ? labelOf(state.weather.id) : (meta.base && meta.base !== 'none' ? labelOf(meta.base) + ' (ambient)' : 'none');
    box.textContent = `Now: weather ${w} · mood ${state.mood.id ? labelOf(state.mood.id) : 'none'}`;
}

function quickCheck(label, checked, onChange) {
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked });
    box.addEventListener('change', () => onChange(box.checked));
    const row = document.createElement('label');
    row.className = 'checkbox_label';
    row.append(box, Object.assign(document.createElement('span'), { textContent: label }));
    return row;
}

function quickSelect(kind, current, onChange, extra = []) {
    const sel = document.createElement('select');
    sel.className = 'text_pole';
    const options = [['none', 'None'], ...extra, ...S().entries.filter(e => e.kind === kind && isActive(e)).map(e => [e.id, e.label])];
    for (const [v, t] of options) sel.append(Object.assign(document.createElement('option'), { value: v, textContent: t }));
    sel.value = options.some(o => o[0] === current) ? current : 'none';
    sel.addEventListener('change', () => onChange(sel.value));
    return sel;
}

function quickButton(text, onClick) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'menu_button', textContent: text });
    b.addEventListener('click', onClick);
    return b;
}

function quickLabel(text, node) {
    const l = document.createElement('label');
    l.append(text, node);
    return l;
}

// every change here goes through the same settings the full panel uses
function commit() {
    saveSettingsDebounced();
    fillUI();
    Snd.reconcile();
    applyState();
}

function renderQuick() {
    if (!quick || quick.hidden) return;
    const s = S();
    const meta = chatMeta();
    const keep = quick.scrollTop;

    const head = document.createElement('div');
    head.className = 'mw-q-row';
    head.append(Object.assign(document.createElement('b'), { textContent: 'Mood Weather' }), quickButton('✕', () => { quick.hidden = true; }));

    const status = Object.assign(document.createElement('small'), {});
    status.dataset.q = 'status';

    const vol = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 100, value: s.sound.volume });
    vol.addEventListener('input', () => { s.sound.volume = Number(vol.value); saveSettingsDebounced(); Snd.reconcile(); });
    vol.addEventListener('change', fillUI);

    const setWeather = id => { state.weather = id === 'none' ? { id: null, strength: 1, age: 0 } : { id, strength: 1, age: 0 }; applyState(); };
    const setMood = id => { state.mood = id === 'none' ? { id: null, level: 1, age: 0 } : { id, level: 1, age: 0 }; applyState(); };

    quick.replaceChildren(
        head,
        quickCheck('Enabled', s.enabled, on => { s.enabled = on; commit(); }),
        quickCheck('Weather effects', s.weather, on => { s.weather = on; commit(); }),
        quickCheck('Mood tint', s.mood, on => { s.mood = on; commit(); }),
        quickCheck('Sound', s.sound.enabled, on => { s.sound.enabled = on; if (on) unlockAudio(); commit(); }),
        quickLabel('Sound volume', vol),
        quickCheck('Adult-only effects', s.adult, on => { s.adult = on; commit(); renderQuick(); }),
        quickCheck('Mute this chat', !!meta.off, on => { meta.off = on; saveChatMeta(); fillChatUI(); applyState(); }),
        quickLabel('Ambient scene (this chat)', quickSelect('weather', meta.base, v => { meta.base = v; saveChatMeta(); fillChatUI(); applyState(); })),
        quickLabel('Set weather now', quickSelect('weather', state.weather.id, setWeather)),
        quickLabel('Set mood now', quickSelect('mood', state.mood.id, setMood)),
        status,
        Object.assign(document.createElement('div'), { className: 'mw-q-row' }),
    );
    const buttons = quick.lastElementChild;
    buttons.append(
        quickButton('Clear mood', () => { state.mood = { id: null, level: 1, age: 0 }; applyState(); renderQuick(); }),
        quickButton('Clear weather', () => { state.weather = { id: null, strength: 1, age: 0 }; applyState(); renderQuick(); }),
        quickButton('Stop all', () => { resetState(); applyState(); renderQuick(); }),
    );
    quick.scrollTop = keep;
    updateQuickStatus();
}

function toggleQuick() {
    quick.hidden = !quick.hidden;
    renderQuick();
}

function buildQuick() {
    quick = Object.assign(document.createElement('div'), { id: 'mw_quick_panel', hidden: true });
    document.body.append(quick);
    for (const t of ['mousedown', 'touchstart', 'click']) quick.addEventListener(t, e => e.stopPropagation(), { passive: true });
}

/* =====================================================================
   Init
   ===================================================================== */

export function initMoodWeather(mount) {
    if (document.getElementById('mw_root')) return;
    loadSettings();
    buildOverlay();
    makeSprites();
    syncTintEls();
    buildSettings(mount);
    applyState();

    ['pointerdown', 'touchend', 'keydown'].forEach(ev => addEventListener(ev, unlockAudio, { capture: true, passive: true }));

    buildQuick();

    eventSource.on(event_types.MESSAGE_RECEIVED, onMessage);
    eventSource.on(event_types.MESSAGE_SENT, onMessage);
    eventSource.on(event_types.MESSAGE_SWIPED, onMessage);
    eventSource.on(event_types.CHAT_CHANGED, onChatChanged);
    console.log('[Mood Weather] loaded');
}

export function toggleMoodQuick() { if (quick) toggleQuick(); }
