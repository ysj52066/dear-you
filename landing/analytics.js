/* Measurement for xmascardmaker.com: GA4, Microsoft Clarity and PVUV on every
   page, as requested. The card editor and card pages are measured like any
   other page. On a card page GA4 still reports the fixed path /g/card so the
   private link does not reach Google; Clarity and PVUV receive the page
   address, so a card link should be treated as private. Card text is masked
   from session replay with data-clarity-mask in template.html. */
(function () {
  var host = location.hostname;
  if (host !== 'xmascardmaker.com' && host !== 'www.xmascardmaker.com') return;

  var path = location.pathname;
  var isCard = path.indexOf('/g/') === 0;

  // Google Analytics 4.
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  var config = {
    allow_google_signals: false,
    allow_ad_personalization_signals: false
  };
  if (isCard) {
    config.page_location = location.origin + '/g/card';
    config.page_title = 'A Christmas card';
  }
  window.gtag('config', 'G-DKXH0ZT841', config);
  var ga = document.createElement('script');
  ga.async = true;
  ga.src = 'https://www.googletagmanager.com/gtag/js?id=G-DKXH0ZT841';
  document.head.appendChild(ga);

  // Microsoft Clarity.
  (function (c, l, a, r, i, t, y) {
    c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
    t = l.createElement(r);
    t.async = 1;
    t.src = 'https://www.clarity.ms/tag/' + i;
    y = l.getElementsByTagName(r)[0];
    y.parentNode.insertBefore(t, y);
  })(window, document, 'clarity', 'script', 'zphjr9udp0');

  // PVUV.
  var pv = document.createElement('script');
  pv.src = 'https://www.pvuv.ai/f.js';
  pv.defer = true;
  pv.setAttribute('data-site', 'KKKf3fjM');
  pv.setAttribute('data-api', 'https://in.pvuv.ai');
  document.head.appendChild(pv);
})();
