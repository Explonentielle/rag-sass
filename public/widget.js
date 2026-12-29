/**
 * Corpus.ai embeddable chat widget loader.
 *
 * Usage (paste once on the host page, anywhere before </body>):
 *   <script src="https://YOUR-CORPUS-DOMAIN/widget.js" data-chatbot-id="YOUR_CHATBOT_ID" data-primary-color="#ff5a1f"></script>
 *
 * data-primary-color (optional): hex color (#rgb/#rrggbb/#rrggbbaa) applied
 * to the bubble button, the send button and the visitor's message bubbles
 * inside the embed, so it can match the host site's brand: pseudo white
 * label, no per-client build/deploy needed. Invalid/missing values fall
 * back to Corpus.ai's default brand color (see app/embed/[chatbotId]).
 *
 * Creates a floating bubble in the bottom-right corner that opens into a
 * chat panel. The iframe it creates points at /embed/[chatbotId]?widget=1,
 * which renders its own bubble+toggle chrome (components/EmbedBubbleWidget.tsx)
 * and reports open/closed state back here via postMessage: an iframe can't
 * draw itself over the rest of the host page, so resizing the iframe element
 * itself (from here, the parent page) is what actually shows/hides the panel.
 *
 * Barre de recherche dans la page (roadmap V2 G2) : data-mode="search" sur la même balise, et un conteneur
 * <div data-corpus-search></div> là où la barre doit apparaître. Le script y insère une iframe pleine largeur
 * vers /embed/[chatbotId]?mode=search, dont la hauteur suit le contenu (components/EmbedSearchWidget.tsx).
 * data-placeholder (facultatif) : texte indicatif du champ. data-primary-color fonctionne aussi.
 *
 * Assistant indisponible (quota du mois épuisé en mode block, roadmap V2 P6.18) : l'iframe envoie
 * { source, unavailable: true } et le script la masque, bulle comme barre de recherche.
 *
 * Relance de panier (roadmap V2 P6.36), coupée sans data-cart-reminder="on". Le site annonce son panier par
 * window.corpusCart.push(['cart', ['Produit']]), puis ['purchase'] à la commande et ['checkout'] sur la page de paiement.
 * data-cart-delay : minutes sans activité (4 par défaut). data-cart-message : texte de la bulle, {produit} accepté.
 * data-cart-return="on" : panier retenu 7 jours dans le navigateur, pour relancer aussi au retour du visiteur.
 */
(function () {
  var script = document.currentScript;
  if (!script) return;

  var chatbotId = script.getAttribute('data-chatbot-id');
  if (!chatbotId) {
    console.error('[corpus-widget] data-chatbot-id manquant sur le <script>.');
    return;
  }

  var origin = new URL(script.src, window.location.href).origin;
  var color = script.getAttribute('data-primary-color');

  if (script.getAttribute('data-mode') === 'search') {
    mountSearchBar();
    return;
  }

  // Aperçu de la bulle d'invitation : ?corpus_teaser=1 sur la page du site l'affiche même chez un visiteur qui l'a déjà vue.
  var teaserPreview = /[?&]corpus_teaser=1(?:&|$)/.test(window.location.search);

  var iframe = document.createElement('iframe');
  iframe.src =
    origin +
    '/embed/' +
    encodeURIComponent(chatbotId) +
    '?widget=1' +
    (color ? '&color=' + encodeURIComponent(color) : '') +
    (teaserPreview ? '&teaser=preview' : '');
  iframe.title = 'Assistant Corpus.ai';
  // Dictée vocale (roadmap V2 P6.10) : sans cette délégation, le navigateur refuse le micro à l'iframe.
  // Le bouton micro n'apparaît que si l'assistant l'autorise.
  iframe.setAttribute('allow', 'microphone');
  iframe.setAttribute('scrolling', 'no');
  iframe.style.position = 'fixed';
  iframe.style.border = '0';
  iframe.style.zIndex = '2147483000';
  iframe.style.colorScheme = 'normal';
  iframe.style.transition = 'width 0.15s ease, height 0.15s ease';
  // Invisible jusqu'au premier message de l'iframe : un cadre bloqué par le navigateur laissait un rond gris sur le site.
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  // teaser : bulle d'invitation à côté du bouton fermé (migration 0064), l'iframe s'agrandit le temps qu'elle s'affiche.
  // teaserHeight : hauteur mesurée par l'iframe, un texte long était coupé en haut.
  function applySize(open, teaser, teaserHeight) {
    var mobile = window.innerWidth < 480;
    if (open && mobile) {
      iframe.style.top = '0';
      iframe.style.left = '0';
      iframe.style.bottom = '';
      iframe.style.right = '';
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.borderRadius = '0';
    } else {
      iframe.style.top = '';
      iframe.style.left = '';
      iframe.style.bottom = '20px';
      iframe.style.right = '20px';
      iframe.style.width = open ? '380px' : teaser ? '300px' : '72px';
      iframe.style.height = open ? '580px' : teaser ? Math.max(170, Math.min(Math.ceil(teaserHeight) || 170, 300)) + 'px' : '72px';
      iframe.style.borderRadius = open ? '12px' : teaser ? '0' : '50%';
    }
  }

  applySize(false);

  // État annoncé par l'iframe : prête à recevoir un message, chat ouvert.
  var frameReady = false;
  var chatOpen = false;

  window.addEventListener('message', function (event) {
    if (event.source !== iframe.contentWindow) return;
    var data = event.data;
    if (!data || data.source !== 'corpus-widget') return;
    // Assistant indisponible (roadmap V2 P6.18) : aucune bulle sur la page, sans message au visiteur.
    if (data.unavailable === true) {
      iframe.style.display = 'none';
      return;
    }
    frameReady = true;
    iframe.style.opacity = '1';
    iframe.style.pointerEvents = 'auto';
    chatOpen = !!data.open;
    applySize(!!data.open, !!data.teaser, data.teaserHeight);
  });

  window.addEventListener('resize', function () {
    // Re-evaluate the mobile breakpoint while the panel is open (a resize
    // wouldn't otherwise be caught since it's not triggered by a message).
    if (iframe.style.width === '380px' || iframe.style.width === '100%') {
      applySize(true);
    }
  });

  if (document.body) {
    document.body.appendChild(iframe);
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      document.body.appendChild(iframe);
    });
  }

  if (script.getAttribute('data-cart-reminder') === 'on') watchCart();

  function watchCart() {
    var DAY = 24 * 60 * 60 * 1000;
    var minutes = parseFloat(script.getAttribute('data-cart-delay') || '');
    var delay = (minutes >= 0.1 && minutes <= 120 ? minutes : 4) * 60 * 1000;
    var keep = script.getAttribute('data-cart-return') === 'on';
    var key = 'corpus-cart:' + chatbotId;
    var startedAt = Date.now();
    // Jamais pendant le paiement : page reconnue à son adresse, ou annoncée par le site.
    var paused = /\/(checkouts?|commande|commander|paiement|payment)(\/|$)/i.test(window.location.pathname);
    var memory = null;
    var store = null;
    try {
      store = keep ? window.localStorage : window.sessionStorage;
    } catch (e) {
      // Stockage bloqué : le panier n'est suivi que sur la page en cours.
    }

    // { items: noms des produits, at: dernière activité, reminded: relance déjà affichée }
    function read() {
      var state = memory;
      try {
        if (store) state = JSON.parse(store.getItem(key) || 'null');
      } catch (e) {
        state = null;
      }
      return state && Array.isArray(state.items) && state.items.length && Date.now() - state.at < 7 * DAY ? state : null;
    }

    function write(state) {
      memory = state;
      try {
        if (store && state) store.setItem(key, JSON.stringify(state));
        else if (store) store.removeItem(key);
      } catch (e) {
        store = null;
      }
    }

    function command(args) {
      if (!args) return;
      if (args[0] === 'purchase') write(null);
      if (args[0] === 'checkout') paused = true;
      if (args[0] !== 'cart') return;
      var items = (Array.isArray(args[1]) ? args[1] : [])
        .filter(function (name) {
          return typeof name === 'string' && name.trim();
        })
        .slice(0, 20);
      if (!items.length) return write(null);
      var state = read();
      // Même panier renvoyé à chaque page : ni l'heure ni la relance déjà faite ne changent.
      if (state && JSON.stringify(state.items) === JSON.stringify(items)) return;
      write({ items: items, at: Date.now(), reminded: !!state && state.reminded });
    }

    function activity() {
      var state = read();
      var idle = state ? Date.now() - state.at : 0;
      // Délai déjà dépassé : la relance part au prochain contrôle, ce premier geste ne l'annule pas.
      if (!state || state.reminded || idle < 1000 || idle >= delay) return;
      state.at = Date.now();
      write(state);
    }

    function check() {
      var state = read();
      if (!state || state.reminded || paused) return;
      if (chatOpen) {
        state.at = Date.now();
        return write(state);
      }
      if (Date.now() - state.at < delay || Date.now() - startedAt < 3000 || !frameReady || document.hidden) return;
      state.reminded = true;
      write(state);
      iframe.contentWindow.postMessage(
        { source: 'corpus-cart', products: state.items, message: script.getAttribute('data-cart-message') || '' },
        origin
      );
    }

    var queued = Array.isArray(window.corpusCart) ? window.corpusCart : [];
    window.corpusCart = { push: command };
    queued.forEach(command);
    ['mousemove', 'keydown', 'scroll', 'click', 'touchstart'].forEach(function (name) {
      window.addEventListener(name, activity, { passive: true });
    });
    window.setInterval(check, 1000);
  }

  function mountSearchBar() {
    var placeholder = script.getAttribute('data-placeholder');
    var searchFrame = document.createElement('iframe');
    searchFrame.src =
      origin +
      '/embed/' +
      encodeURIComponent(chatbotId) +
      '?mode=search' +
      (color ? '&color=' + encodeURIComponent(color) : '') +
      (placeholder ? '&placeholder=' + encodeURIComponent(placeholder) : '');
    searchFrame.title = 'Recherche Corpus.ai';
    // Partage des produits (roadmap V2 G1).
    searchFrame.setAttribute('allow', 'web-share; clipboard-write');
    searchFrame.setAttribute('scrolling', 'no');
    searchFrame.style.display = 'block';
    searchFrame.style.width = '100%';
    searchFrame.style.height = '96px';
    searchFrame.style.border = '0';
    searchFrame.style.colorScheme = 'normal';

    // Hauteur envoyée par l'iframe (lib/chat/embedSearch.ts searchHeightMessage), bornée au cas où.
    window.addEventListener('message', function (event) {
      if (event.source !== searchFrame.contentWindow) return;
      var data = event.data;
      if (!data || data.source !== 'corpus-search') return;
      if (data.unavailable === true) {
        searchFrame.style.display = 'none';
        return;
      }
      if (typeof data.height !== 'number') return;
      searchFrame.style.height = Math.max(48, Math.min(Math.ceil(data.height), 20000)) + 'px';
    });

    // Premier conteneur libre : plusieurs balises en mode recherche sur une page ont chacune le leur.
    function mount() {
      var container = document.querySelector('[data-corpus-search]:not([data-corpus-search-ready])');
      if (!container) {
        console.error('[corpus-widget] conteneur <div data-corpus-search></div> introuvable dans la page.');
        return;
      }
      container.setAttribute('data-corpus-search-ready', '');
      container.appendChild(searchFrame);
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mount);
    } else {
      mount();
    }
  }
})();
