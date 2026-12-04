// Quick Tools: QoL extras. Puts Mood Weather and Peek Buddy inside the "Quick Tools: QoL" drawer.
// Exports initExtras(parentContentElement). Call it from index.js, or from your own Quick Tools index.js.
import { initMoodWeather } from './mood-weather.js';
import { initPeekBuddy } from './peek-buddy.js';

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

export async function initExtras(parent) {
    parent ??= await waitForParent();
    initMoodWeather(parent); // adds its own "Mood Weather" drawer
    const holder = $(drawer('pb_settings', 'Peek Buddy'));
    $(parent).append(holder);
    initPeekBuddy(holder.find('.inline-drawer-content')[0]);
}

