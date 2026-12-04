// Quick Tools: QoL extras. Puts Mood Weather and Peek Buddy inside the "Quick Tools: QoL" drawer.
// Exports initExtras(parentContentElement). Call it from index.js, or from your own Quick Tools index.js.
import { initMoodWeather, toggleMoodQuick } from './mood-weather.js';
import { initPeekBuddy, togglePeekQuick } from './peek-buddy.js';

const PARENT_TITLE = 'quick tools';
const drawer = (id, title) => `
<div class="inline-drawer qol-sub" id="${id}">
    <div class="inline-drawer-toggle inline-drawer-header">
        <b>${title}</b>
        <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
    </div>
    <div class="inline-drawer-content"></div>
</div>`;

function findParent() {
    for (const b of document.querySelectorAll('#extensions_settings .inline-drawer-header > b, #extensions_settings2 .inline-drawer-header > b')) {
        if (b.textContent.trim().toLowerCase().startsWith(PARENT_TITLE)) {
            return b.closest('.inline-drawer')?.querySelector(':scope > .inline-drawer-content') ?? null;
        }
    }
    return null;
}

function createParent() {
    const holder = $(drawer('qol_parent_drawer', 'Quick Tools: QoL').replace(' qol-sub', ''));
    $('#extensions_settings').append(holder);
    return holder.find('> .inline-drawer-content')[0];
}

function waitForParent(ms = 2500) {
    return new Promise((resolve) => {
        const now = findParent();
        if (now) return resolve(now);
        const stop = (value) => { obs.disconnect(); clearTimeout(timer); resolve(value); };
        const obs = new MutationObserver(() => { const f = findParent(); if (f) stop(f); });
        obs.observe(document.body, { childList: true, subtree: true });
        const timer = setTimeout(() => stop(findParent() ?? createParent()), ms);
    });
}

// Wand-menu entries. Added on their own, so they show up even if a module fails to load,
// and re-added if SillyTavern rebuilds the menu.
const WAND = [
    { id: 'mw_quick', icon: 'fa-cloud-sun', text: 'Mood Weather quick menu', run: () => toggleMoodQuick() },
    { id: 'pb_quick', icon: 'fa-face-smile-wink', text: 'Peek Buddy quick menu', run: () => togglePeekQuick() },
];

function ensureWandButtons() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu) return;
    for (const w of WAND) {
        if (document.getElementById(w.id)) continue;
        const item = $(`
            <div id="${w.id}" class="list-group-item flex-container flexGap5">
                <div class="fa-solid ${w.icon} extensionsMenuExtensionButton"></div>
                <span>${w.text}</span>
            </div>`);
        item.on('click', () => { try { w.run(); } catch (err) { console.error('[QoL Extras]', w.id, err); } });
        $(menu).append(item);
    }
}

export async function initExtras(parent) {
    ensureWandButtons();
    setInterval(ensureWandButtons, 2000);
    parent ??= await waitForParent();
    try { initMoodWeather(parent); } catch (err) { console.error('[QoL Extras] Mood Weather failed', err); }
    try {
        const holder = $(drawer('pb_settings', 'Peek Buddy'));
        $(parent).append(holder);
        initPeekBuddy(holder.find('.inline-drawer-content')[0]);
    } catch (err) { console.error('[QoL Extras] Peek Buddy failed', err); }
}
