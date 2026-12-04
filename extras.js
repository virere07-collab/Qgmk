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

// Own button in the chat bar (next to the toolbox), opening a small menu of the two tools.
const ROWS = [
    { icon: 'fa-cloud-sun', text: 'Mood Weather', run: () => toggleMoodQuick() },
    { icon: 'fa-face-smile-wink', text: 'Peek Buddy', run: () => togglePeekQuick() },
];

function buildBarButton() {
    const bar = document.querySelector('#leftSendForm');
    if (!bar || document.getElementById('qx_btn')) return;
    const btn = document.createElement('div');
    btn.id = 'qx_btn';
    btn.className = 'qx-ui fa-solid fa-cloud-sun interactable';
    btn.title = 'Mood Weather / Peek Buddy';
    btn.tabIndex = 0;
    btn.setAttribute('role', 'button');
    const menu = document.createElement('div');
    menu.id = 'qx_menu';
    menu.className = 'qx-ui';
    menu.hidden = true;
    for (const r of ROWS) {
        const row = document.createElement('div');
        row.className = 'qx-row';
        row.tabIndex = 0;
        row.setAttribute('role', 'button');
        row.innerHTML = `<i class="fa-solid ${r.icon}"></i><span>${r.text}</span>`;
        row.addEventListener('click', () => {
            menu.hidden = true;
            btn.classList.remove('qx-on');
            try { r.run(); } catch (err) { console.error('[QoL Extras]', r.text, err); globalThis.toastr?.error(r.text + ' failed. See the console.', 'QoL Extras'); }
        });
        menu.append(row);
    }
    const toggle = () => {
        if (menu.hidden) {
            const top = (document.querySelector('#send_form') ?? bar).getBoundingClientRect().top;
            menu.style.bottom = `${Math.max(0, window.innerHeight - top) + 6}px`;
            menu.hidden = false;
        } else menu.hidden = true;
        btn.classList.toggle('qx-on', !menu.hidden);
    };
    btn.addEventListener('click', toggle);
    for (const t of ['mousedown', 'touchstart']) menu.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    const outside = (e) => { if (!menu.hidden && !e.target.closest?.('.qx-ui')) { menu.hidden = true; btn.classList.remove('qx-on'); } };
    document.addEventListener('mousedown', outside);
    document.addEventListener('touchstart', outside, { passive: true });
    bar.append(btn);
    document.body.append(menu);
}

export async function initExtras(parent) {
    buildBarButton();
    setInterval(buildBarButton, 2000); // re-adds the button if the bar is rebuilt
    parent ??= await waitForParent();
    try { initMoodWeather(parent); } catch (err) { console.error('[QoL Extras] Mood Weather failed', err); }
    try {
        const holder = $(drawer('pb_settings', 'Peek Buddy'));
        $(parent).append(holder);
        initPeekBuddy(holder.find('.inline-drawer-content')[0]);
    } catch (err) { console.error('[QoL Extras] Peek Buddy failed', err); }
}
