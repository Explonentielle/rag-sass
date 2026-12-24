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

  // teaser : bulle d'invitation à côté du bouton fermé (migration 0064), l'iframe s'agrandit le temps qu'elle s'affiche.
  function applySize(open, teaser) {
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
      iframe.style.height = open ? '580px' : teaser ? '170px' : '72px';
      iframe.style.borderRadius = open ? '12px' : teaser ? '0' : '50%';
    }
  }

  applySize(false);

  window.addEventListener('message', function (event) {
    if (event.source !== iframe.contentWindow) return;
    var data = event.data;
    if (!data || data.source !== 'corpus-widget') return;
    // Assistant indisponible (roadmap V2 P6.18) : aucune bulle sur la page, sans message au visiteur.
    if (data.unavailable === true) {
      iframe.style.display = 'none';
      return;
    }
    applySize(!!data.open, !!data.teaser);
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
