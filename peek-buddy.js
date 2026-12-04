// Peek Buddy: a little character that keeps you company while a reply is being made.
// No AI calls; it never touches the chat or the input.
import { STYLES, pickLine } from './lines.js';
import { buddyFor, assign, migrate, POSITIONS, ANIMATIONS } from './buddies.js';

const KEY = 'peekBuddy';
const MAX_IMAGE = 1.5 * 1024 * 1024;
const ctx = () => SillyTavern.getContext();

function settings() {
    const all = ctx().extensionSettings;
    all[KEY] ??= {};
    return migrate(all[KEY], STYLES['Jahil (Indo)']);
}

function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
}

const bubble = el('div', { className: 'pb-bubble' });
const picture = el('img', { className: 'pb-picture', alt: '' });
const buddy = el('div', { className: 'pb-buddy' }, bubble, picture);
buddy.setAttribute('aria-live', 'off');

let waiting = false;
let rotate = null;
let leave = null;
let watch = null;
let last = '';
let current = null; // buddy being shown
let panel;
let togglePanel;
let embedded; // copy of the editor inside the Quick Tools drawer
let editing = 0; // buddy being edited in the panel
let listOpen = false;
let dismissed = false; // hidden by the person until the next generation
let idleTimer = null;
let lastLook = '';

const character = () => {
    const c = ctx();
    if (!c.groupId) return c.characters[c.characterId];
    const message = [...c.chat].reverse().find((m) => !m.is_user && !m.is_system);
    return c.characters.find((x) => x.name === message?.name);
};

function pictureSource() {
    if (current.source === 'custom' && current.image) return current.image;
    const avatar = character()?.avatar;
    return avatar && avatar !== 'none' ? ctx().getThumbnailUrl('avatar', avatar) : '';
}

function say(kind) {
    if (!current) return;
    last = pickLine(current.lines[kind], character()?.name ?? 'Dia', last);
    bubble.textContent = last;
    bubble.hidden = !last;
}

function place() {
    if (current?.pos.startsWith('t')) {
        const bar = document.querySelector('#top-bar');
        buddy.style.top = `${(bar ? bar.getBoundingClientRect().bottom : 0) + 4}px`;
        buddy.style.bottom = 'auto';
        return;
    }
    const form = document.querySelector('#send_form');
    buddy.style.top = 'auto';
    if (form) buddy.style.bottom = `${window.innerHeight - form.getBoundingClientRect().top - 4}px`;
}

function show(kind, buddyChoice) {
    clearTimeout(leave);
    if (dismissed && !buddyChoice) return;
    current = buddyChoice ?? buddyFor(settings(), character()?.avatar);
    if (!current) {
        buddy.classList.remove('pb-in');
        return;
    }
    const source = pictureSource();
    picture.hidden = !source;
    if (source && picture.getAttribute('src') !== source) picture.src = source;
    buddy.classList.toggle('pb-round', !(current.source === 'custom' && current.image));
    buddy.classList.toggle('pb-flip', current.flip);
    buddy.style.setProperty('--pb-size', `${current.size}px`);
    buddy.style.setProperty('--pb-speed', current.speed);
    say(kind);

    // When position or animation changed while hidden, jump to the new start pose without animating.
    const look = `${current.pos}|${current.anim}`;
    const jump = !buddy.classList.contains('pb-in') && look !== lastLook;
    if (jump) buddy.classList.add('pb-instant');
    buddy.dataset.pos = current.pos;
    buddy.dataset.anim = current.anim;
    lastLook = look;
    place();
    if (jump) {
        void buddy.offsetWidth;
        buddy.classList.remove('pb-instant');
        void buddy.offsetWidth;
    }
    buddy.classList.add('pb-in');
}

const displayMs = () => (current?.time ?? 2.5) * 1000;

function hideAfter(ms) {
    clearTimeout(leave);
    leave = setTimeout(() => buddy.classList.remove('pb-in'), ms);
}

function dismiss() {
    if (waiting) dismissed = true; // stays away until the next generation
    clearTimeout(leave);
    buddy.classList.remove('pb-in');
}

function idlePop() {
    const c = ctx();
    const s = settings();
    if (!s.enabled || !s.idle || waiting || document.hidden || document.body.dataset.generating) return;
    if (c.characterId === undefined && !c.groupId) return;
    if (buddy.classList.contains('pb-in')) return;
    const choice = buddyFor(s, character()?.avatar);
    if (!choice || !String(choice.lines.idle ?? '').trim()) return;
    show('idle', choice);
    hideAfter(displayMs());
}

function scheduleIdle() {
    clearTimeout(idleTimer);
    if (!settings().idle) return;
    idleTimer = setTimeout(() => { idlePop(); scheduleIdle(); }, (60 + Math.random() * 120) * 1000);
}

function stopTimers() {
    clearInterval(rotate);
    clearInterval(watch);
}

function start() {
    if (!settings().enabled || !buddyFor(settings(), character()?.avatar)) return;
    stopTimers();
    waiting = true;
    dismissed = false;
    show('waiting');
    rotate = setInterval(() => { say('waiting'); place(); }, 5000);
    // Safety net in case no "ended" event arrives.
    let idle = 0;
    watch = setInterval(() => {
        idle = document.body.dataset.generating ? 0 : idle + 1;
        if (idle >= 5) finish('fail');
    }, 1000);
}

function finish(kind) {
    if (!waiting) return;
    waiting = false;
    stopTimers();
    show(kind);
    hideAfter(displayMs());
}

const ignored = (type, dryRun) => dryRun || type === 'quiet' || type === 'impersonate';

function button(textContent, onClick) {
    const node = el('button', { type: 'button', className: 'menu_button', textContent });
    node.addEventListener('click', onClick);
    return node;
}

function check(label, checked, onChange) {
    const box = el('input', { type: 'checkbox', checked });
    box.addEventListener('change', () => onChange(box.checked));
    return el('label', { className: 'checkbox_label' }, box, el('span', { textContent: label }));
}

const save = () => ctx().saveSettingsDebounced();

function test(replay = false) {
    if (waiting) return;
    dismissed = false;
    if (replay) {
        // Hide instantly so the entrance can be seen again.
        buddy.classList.add('pb-instant');
        buddy.classList.remove('pb-in');
        void buddy.offsetWidth;
        buddy.classList.remove('pb-instant');
        void buddy.offsetWidth;
    }
    show('waiting', settings().buddies[editing]);
    hideAfter(3000);
}

function slider(label, min, max, step, value, format, onInput, onChange) {
    const out = el('span', { textContent: format(value) });
    const input = el('input', { type: 'range', min, max, step, value });
    input.addEventListener('input', () => { out.textContent = format(Number(input.value)); onInput(Number(input.value)); });
    if (onChange) input.addEventListener('change', () => onChange(Number(input.value)));
    return el('label', {}, `${label}: `, out, input);
}

function choice(options, value, onChange) {
    const select = el('select', { className: 'text_pole' }, ...options.map(([v, text]) => el('option', { value: v, textContent: text })));
    select.value = value;
    select.addEventListener('change', () => onChange(select.value));
    return select;
}

function renderPanel() {
    for (const target of [panel, embedded]) if (target && !target.hidden) renderInto(target);
}

function renderInto(target) {
    const s = settings();
    editing = Math.min(editing, s.buddies.length - 1);
    const item = s.buddies[editing];
    const isGlobal = editing === 0;
    const scrolled = target.scrollTop;

    const picker = el('select', { className: 'text_pole' }, ...s.buddies.map((x, i) => el('option', { value: i, textContent: x.name })));
    picker.value = editing;
    picker.addEventListener('change', () => { listOpen = false; editing = Number(picker.value); renderPanel(); });

    const add = button('+ New', async () => {
        const name = String(await ctx().Popup.show.input('New buddy', 'Name it:') ?? '').trim();
        if (!name) return;
        // Starts as a copy of Global, with no characters.
        s.buddies.push({ ...structuredClone(s.buddies[0]), name, chars: [] });
        editing = s.buddies.length - 1;
        save();
        renderPanel();
    });
    const remove = button('Delete', async () => {
        if (!await ctx().Popup.show.confirm('Delete buddy?', `"${item.name}" and its picture and lines will be removed.`)) return;
        s.buddies.splice(s.buddies.indexOf(item), 1);
        editing = 0;
        save();
        renderPanel();
    });
    remove.disabled = isGlobal;

    const source = el('select', { className: 'text_pole' },
        el('option', { value: 'avatar', textContent: "Character's avatar" }),
        el('option', { value: 'custom', textContent: 'My own image or GIF' }));
    source.value = item.source;
    source.addEventListener('change', () => { item.source = source.value; save(); test(); });

    const file = el('input', { type: 'file', accept: 'image/gif,image/png,image/webp,image/jpeg' });
    file.addEventListener('change', () => {
        const picked = file.files?.[0];
        if (!picked) return;
        if (!picked.type.startsWith('image/') || picked.size > MAX_IMAGE) {
            return globalThis.toastr?.warning('Pick an image or GIF under 1.5 MB.', 'Peek Buddy');
        }
        const reader = new FileReader();
        reader.onload = () => {
            item.image = String(reader.result);
            item.source = source.value = 'custom';
            save();
            test();
        };
        reader.readAsDataURL(picked);
    });

    const size = slider('Size', 48, 160, 4, item.size, (v) => `${v}px`, (v) => { item.size = v; save(); test(); });
    const position = choice(POSITIONS, item.pos, (v) => { item.pos = v; save(); test(true); });
    const animation = choice(ANIMATIONS, item.anim, (v) => { item.anim = v; save(); test(true); });
    const speed = slider('Animation speed', 0.5, 2, 0.1, item.speed, (v) => `${v.toFixed(1)}×`,
        (v) => { item.speed = v; save(); }, () => test(true));
    const time = slider('Display time', 1, 10, 0.5, item.time, (v) => `${v.toFixed(1)}s`, (v) => { item.time = v; save(); });
    const flip = check('Flip image horizontally', item.flip, (on) => { item.flip = on; save(); test(); });

    let who;
    if (isGlobal) {
        who = check('Show for characters without their own buddy', s.globalOn, (on) => { s.globalOn = on; save(); });
    } else {
        const rows = [...ctx().characters].sort((a, b) => a.name.localeCompare(b.name)).map((c) => {
            const other = s.buddies.slice(1).find((x) => x !== item && x.chars.includes(c.avatar));
            const row = check(other ? `${c.name} (now: ${other.name})` : c.name, item.chars.includes(c.avatar), (on) => {
                assign(s, item, c.avatar, on);
                listOpen = true;
                save();
                renderPanel();
            });
            row.dataset.name = c.name.toLowerCase();
            return row;
        });
        const filter = el('input', { type: 'search', className: 'text_pole', placeholder: 'Find character…' });
        filter.addEventListener('input', () => rows.forEach((r) => { r.hidden = !r.dataset.name.includes(filter.value.toLowerCase()); }));
        // Stays open while ticking several characters.
        who = el('details', { open: listOpen || !item.chars.length },
            el('summary', { textContent: `Used by ${item.chars.length} character(s)` }), filter, el('div', { className: 'pb-chars' }, ...rows));
    }

    const labels = {
        waiting: 'While waiting', tap: 'When tapped', bye: 'Goodbye', fail: 'Stopped or failed',
        idle: 'Idle (pops up on its own)',
    };
    const boxes = Object.entries(labels).map(([key, label]) => {
        const box = el('textarea', { className: 'text_pole', rows: 3, value: item.lines[key] ?? '' });
        box.addEventListener('input', () => { item.lines[key] = box.value; save(); });
        return el('label', {}, label, box);
    });
    const style = el('select', { className: 'text_pole' }, ...Object.keys(STYLES).map((n) => el('option', { value: n, textContent: n })));
    const apply = button('Use these example lines', async () => {
        if (!await ctx().Popup.show.confirm('Replace lines?', `The lines of "${item.name}" will be overwritten.`)) return;
        item.lines = { ...STYLES[style.value] };
        save();
        renderPanel();
    });

    target.replaceChildren(
        ...(target === panel ? [el('div', { className: 'pb-row' }, el('b', { textContent: 'Peek Buddy' }), button('✕', () => { panel.hidden = true; }))] : []),
        check('Enabled', s.enabled, (on) => {
            s.enabled = on;
            if (!on) { waiting = false; stopTimers(); buddy.classList.remove('pb-in'); }
            save();
        }),
        check('Idle chat (pops up on its own every 1-3 min)', s.idle, (on) => { s.idle = on; save(); scheduleIdle(); }),
        el('div', { className: 'pb-row' }, picker, add, remove),
        who,
        el('label', {}, 'Picture', source),
        el('label', {}, 'Import image or GIF (max 1.5 MB)', file),
        size,
        el('label', {}, 'Position', position),
        el('label', {}, 'Animation', animation),
        speed,
        time,
        flip,
        button('Test buddy', () => test(true)),
        el('label', {}, 'Example style', style), apply,
        el('small', { textContent: 'One line per row, any language. {char} = character name.' }),
        ...boxes);
    target.scrollTop = scrolled;
}

export function initPeekBuddy(mount) {
    if (document.querySelector('.pb-buddy')) return;
    const { eventSource, eventTypes } = ctx();
    document.body.append(buddy);
    panel = el('div', { className: 'pb-panel', hidden: true });
    document.body.append(panel);
    embedded = el('div', { className: 'pb-panel pb-embedded' });
    mount?.append(embedded);
    mount?.closest('.inline-drawer')?.querySelector('.inline-drawer-toggle')?.addEventListener('click', () => setTimeout(renderPanel, 0));
    renderPanel();
    for (const type of ['mousedown', 'touchstart', 'click']) panel.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    const toggle = () => {
        panel.hidden = !panel.hidden;
        // Start on the buddy of the character you are chatting with.
        if (!panel.hidden) editing = Math.max(0, settings().buddies.indexOf(buddyFor(settings(), character()?.avatar)));
        renderPanel();
    };
    togglePanel = toggle;
    $('#extensionsMenu').append(`
        <div id="pb_quick" class="list-group-item flex-container flexGap5">
            <div class="fa-solid fa-face-smile-wink extensionsMenuExtensionButton"></div>
            Peek Buddy quick menu
        </div>`);
    $('#pb_quick').on('click', toggle);

    // Tap = say something. Double-tap or long-press = send it away.
    let lastTap = 0;
    let press = null;
    let longPressed = false;
    picture.addEventListener('pointerdown', () => {
        longPressed = false;
        clearTimeout(press);
        press = setTimeout(() => { longPressed = true; dismiss(); }, 600);
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel']) picture.addEventListener(type, () => clearTimeout(press));
    picture.addEventListener('contextmenu', (e) => e.preventDefault());
    picture.addEventListener('dragstart', (e) => e.preventDefault());
    picture.addEventListener('click', () => {
        if (longPressed) { longPressed = false; return; }
        const now = Date.now();
        if (now - lastTap < 350) { lastTap = 0; dismiss(); return; }
        lastTap = now;
        say('tap');
        buddy.classList.remove('pb-poke');
        void buddy.offsetWidth; // restart the animation
        buddy.classList.add('pb-poke');
        if (!waiting) hideAfter(displayMs());
    });

    eventSource.on(eventTypes.GENERATION_AFTER_COMMANDS, (type, _options, dryRun) => { if (!ignored(type, dryRun)) start(); });
    eventSource.on(eventTypes.STREAM_TOKEN_RECEIVED, () => finish('bye'));
    eventSource.on(eventTypes.MESSAGE_RECEIVED, () => finish('bye'));
    eventSource.on(eventTypes.GENERATION_STOPPED, () => finish('fail'));
    // A moment's delay lets "message received" arrive first.
    eventSource.on(eventTypes.GENERATION_ENDED, () => setTimeout(() => finish('fail'), 800));
    eventSource.on(eventTypes.CHAT_CHANGED, () => {
        waiting = false;
        dismissed = false;
        stopTimers();
        buddy.classList.remove('pb-in');
    });
    window.addEventListener('resize', place);
    eventSource.on(eventTypes.CHAT_CHANGED, () => renderPanel());
    scheduleIdle();
}

export function togglePeekPanel() { togglePanel?.(); }
        
