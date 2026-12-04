/**
 * Morgen-Erinnerung an das Türchen – ohne eigenen Server.
 *
 * 1. Benachrichtigung über „Periodic Background Sync“ (Android/Chrome, App muss installiert sein):
 *    der Browser weckt den Service Worker ca. einmal täglich, der dann ab 6 Uhr erinnert (siehe sw.js).
 * 2. Kalender-Eintrag (erinnerung.ics): 24 Termine um 7:00 Uhr mit Erinnerung – funktioniert überall,
 *    auch auf dem iPhone.
 */
(function () {
    'use strict';

    const TAG = 'tuerchen-morgens';
    const KEY = 'elfenhaus_erinnerung';

    const canNotify = 'Notification' in window && 'serviceWorker' in navigator;
    const canPeriodic = canNotify && 'PeriodicSyncManager' in window;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    function $(id) { return document.getElementById(id); }

    function setStatus(text, ok) {
        const el = $('reminderStatus');
        if (!el) return;
        el.textContent = text;
        el.classList.toggle('ok', !!ok);
        el.hidden = !text;
    }

    function isActive() {
        try { return localStorage.getItem(KEY) === 'aktiv'; } catch (e) { return false; }
    }

    function updateButton() {
        const btn = $('reminderBtn');
        if (btn) btn.textContent = isActive() ? '🔔 Morgen-Erinnerung ist an' : '🔔 Morgens ans Türchen erinnern';
        const push = $('reminderPush');
        if (push) {
            push.hidden = !canNotify;
            push.textContent = isActive() ? '✓ Benachrichtigung ist aktiv' : '🔔 Benachrichtigung aktivieren';
        }
        const test = $('reminderTest');
        if (test) test.hidden = !isActive();
    }

    async function enablePush() {
        if (!canNotify) {
            setStatus('Dieses Gerät kann keine Benachrichtigungen – nimm den Kalender-Eintrag.');
            return;
        }
        let perm = Notification.permission;
        if (perm !== 'granted') perm = await Notification.requestPermission();
        if (perm !== 'granted') {
            setStatus('Benachrichtigungen wurden nicht erlaubt. Der Kalender-Eintrag funktioniert trotzdem.');
            return;
        }
        if (!canPeriodic) {
            setStatus(isIOS ?
                'Auf dem iPhone kann der Kalender morgens nicht von selbst erinnern – bitte den Kalender-Eintrag nutzen.' :
                'Dieser Browser unterstützt keine Erinnerung im Hintergrund – bitte den Kalender-Eintrag nutzen.');
            return;
        }
        try {
            const reg = await navigator.serviceWorker.ready;
            const state = await navigator.permissions.query({ name: 'periodic-background-sync' });
            if (state.state !== 'granted') {
                setStatus('Dafür muss der Adventskalender als App auf dem Home-Bildschirm installiert sein. Alternativ: Kalender-Eintrag.');
                return;
            }
            await reg.periodicSync.register(TAG, { minInterval: 12 * 60 * 60 * 1000 });
            try { localStorage.setItem(KEY, 'aktiv'); } catch (e) { /* optional */ }
            setStatus('Erledigt! Ab morgen früh erinnert dich das Elfenhaus an dein Türchen. 🎄', true);
            updateButton();
        } catch (e) {
            setStatus('Das hat leider nicht geklappt – nimm am besten den Kalender-Eintrag.');
        }
    }

    async function testReminder() {
        const reg = await navigator.serviceWorker.ready;
        if (reg.active) reg.active.postMessage({ type: 'reminder-test' });
        setStatus('Probe-Erinnerung verschickt.', true);
    }

    window.addEventListener('DOMContentLoaded', function () {
        const sheet = $('reminderSheet');
        const btn = $('reminderBtn');
        if (!sheet || !btn) return;
        btn.addEventListener('click', function () {
            setStatus('');
            sheet.classList.add('open');
        });
        sheet.addEventListener('click', function (e) {
            if (e.target === sheet || e.target.closest('[data-close]')) sheet.classList.remove('open');
        });
        $('reminderPush').addEventListener('click', enablePush);
        $('reminderTest').addEventListener('click', testReminder);
        $('reminderIcs').addEventListener('click', function () {
            setStatus(isIOS ?
                'Tippe im nächsten Fenster auf „Alle hinzufügen“ – dann erinnert dich dein Kalender jeden Morgen um 7 Uhr.' :
                'Öffne die Datei und füge die Termine deinem Kalender hinzu – Erinnerung jeden Morgen um 7 Uhr.', true);
        });
        updateButton();
    });

    window.__reminder = { enablePush: enablePush, test: testReminder };
})();
