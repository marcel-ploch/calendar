/**
 * „Zum Home-Bildschirm hinzufügen“
 * - Chrome/Edge/Android: eigener Button, der den System-Installationsdialog öffnet (beforeinstallprompt)
 * - iPhone/iPad: Safari hat keinen Dialog – daher eine kurze Schritt-für-Schritt-Anleitung
 * - In der bereits installierten App wird nichts angezeigt
 */
(function () {
    'use strict';

    const DISMISS_KEY = 'tuerchen3_install_dismissed';
    let deferredPrompt = null;

    const isStandalone = function () {
        return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
            window.navigator.standalone === true;
    };

    const isIOS = function () {
        const ua = navigator.userAgent || '';
        return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    };

    const wasDismissed = function () {
        try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch (e) { return false; }
    };

    function mode() {
        if (isStandalone()) return null;
        if (deferredPrompt) return 'prompt';
        if (isIOS()) return 'ios';
        return null;
    }

    function update() {
        const m = mode();
        const card = document.getElementById('installCard');
        const menuBtn = document.getElementById('installMenuBtn');
        const btn = document.getElementById('installBtn');
        if (card) {
            card.hidden = !m || wasDismissed();
            card.dataset.mode = m || '';
        }
        if (btn) btn.textContent = m === 'ios' ? 'So geht’s' : 'Installieren';
        if (menuBtn) menuBtn.hidden = !m;
    }

    function showIOSGuide() {
        const sheet = document.getElementById('iosGuide');
        if (sheet) sheet.classList.add('open');
    }

    function install() {
        if (deferredPrompt) {
            const p = deferredPrompt;
            deferredPrompt = null;
            p.prompt();
            p.userChoice.then(function () { update(); }).catch(function () { update(); });
            return;
        }
        if (isIOS()) showIOSGuide();
    }

    window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault(); // eigene, weihnachtliche Abfrage statt der Mini-Leiste
        deferredPrompt = e;
        update();
    });

    window.addEventListener('appinstalled', function () {
        deferredPrompt = null;
        try { localStorage.setItem(DISMISS_KEY, '1'); } catch (e) { /* optional */ }
        update();
    });

    window.addEventListener('DOMContentLoaded', function () {
        const btn = document.getElementById('installBtn');
        const close = document.getElementById('installClose');
        const menuBtn = document.getElementById('installMenuBtn');
        const guide = document.getElementById('iosGuide');

        if (btn) btn.addEventListener('click', install);
        if (menuBtn) menuBtn.addEventListener('click', install);
        if (close) close.addEventListener('click', function () {
            try { localStorage.setItem(DISMISS_KEY, '1'); } catch (e) { /* optional */ }
            update();
        });
        if (guide) {
            guide.addEventListener('click', function (e) {
                if (e.target === guide || e.target.closest('[data-close]')) guide.classList.remove('open');
            });
        }
        update();
    });
})();
