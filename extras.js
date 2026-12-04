// Quick Tools: QoL extras. Puts Mood Weather and Peek Buddy inside the "Quick Tools: QoL" drawer.
// Exports initExtras(parentContentElement). Call it from index.js, or from your own Quick Tools index.js.
import { initMoodWeather, toggleMoodQuick } from './mood-weather.js';
import { initPeekBuddy, togglePeekPanel } from './peek-buddy.js';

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


/* ---------- Quick menu injection (the toolbox popup) ----------
   Finds the popup by its labels, clones a plain row (Lorebook) and adds our entries after "Summary". */
const QUICK_ITEMS = [
    { id: 'qol_mw_item', label: 'Mood Weather', icon: 'fa-cloud-sun', run: toggleMoodQuick },
    { id: 'qol_pb_item', label: 'Peek Buddy', icon: 'fa-face-smile-wink', run: togglePeekPanel },
];

const labelNode = (root, text) => [...root.querySelectorAll('*')].find((n) => !n.children.length && n.textContent.trim() === text);

function injectQuickItems(root) {
    if (root.querySelector('.qol-quick-item')) return;
    const lore = labelNode(root, 'Lorebook');
    const summary = labelNode(root, 'Summary');
    if (!lore || !summary || !labelNode(root, 'Input preview')) return;
    const rowOf = (node, other) => {
        let row = node;
        while (row.parentElement && !row.parentElement.contains(other)) row = row.parentElement;
        return row;
    };
    const loreRow = rowOf(lore, summary);
    const summaryRow = rowOf(summary, lore);
    let after = summaryRow;
    for (const item of QUICK_ITEMS) {
        const row = loreRow.cloneNode(true);
        row.classList.add('qol-quick-item');
        for (const n of [row, ...row.querySelectorAll('*')]) {
            n.removeAttribute('id');
            for (const a of [...n.attributes]) if (a.name.startsWith('data-')) n.removeAttribute(a.name);
        }
        const text = labelNode(row, 'Lorebook');
        if (text) text.textContent = item.label;
        const icon = row.querySelector('[class*="fa-"]');
        if (icon) {
            [...icon.classList].filter((c) => /^fa-/.test(c) && !/^fa-(solid|regular|brands|fw)$/.test(c)).forEach((c) => icon.classList.remove(c));
            icon.classList.add(item.icon);
        }
        row.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            item.run();
            setTimeout(() => document.body.click(), 0); // lets the popup close itself
        });
        after.after(row);
        after = row;
    }
}

function watchQuickMenu() {
    new MutationObserver((records) => {
        for (const r of records) for (const n of r.addedNodes) {
            if (n.nodeType !== 1 || n.classList?.contains('qol-quick-item')) continue;
            const text = n.textContent ?? '';
            if (text.length < 3000 && text.includes('Input preview') && text.includes('Lorebook')) injectQuickItems(n);
        }
    }).observe(document.body, { childList: true, subtree: true });
    const open = [...document.querySelectorAll('body *')].find((n) => !n.children.length && n.textContent.trim() === 'Input preview');
    if (open) injectQuickItems(open.closest('div, ul') ?? document.body);
}

export async function initExtras(parent) {
    parent ??= await waitForParent();
    initMoodWeather(parent); // adds its own "Mood Weather" drawer
    const holder = $(drawer('pb_settings', 'Peek Buddy'));
    $(parent).append(holder);
    initPeekBuddy(holder.find('.inline-drawer-content')[0]);
    watchQuickMenu();
    console.log('[QoL Extras] loaded');
}

        
