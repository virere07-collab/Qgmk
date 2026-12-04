// Quick Tools: QoL Extras entry point (with load diagnostics).
jQuery(async () => {
    const say = (type, msg) => { try { toastr[type](msg, 'QoL Extras', { timeOut: 8000 }); } catch { /* ignore */ } console.log('[QoL Extras]', msg); };
    try {
        const { initExtras } = await import('./extras.js');
        say('info', 'Loaded. Look for the cloud button in the chat bar.');
        await initExtras();
        const missing = ['qx_btn'].filter(id => !document.getElementById(id));
        if (missing.length) say('warning', 'Chat bar button missing' + missing.join(', '));
    } catch (err) {
        console.error('[QoL Extras] failed', err);
        say('error', 'Failed to load: ' + (err?.message || err));
    }
});
