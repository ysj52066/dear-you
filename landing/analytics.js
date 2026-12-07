/* Measurement for xmascardmaker.com.
   GA4 runs everywhere; on a card page it reports the fixed path /g/card so the
   private link never reaches Google. PVUV runs on the public pages and in the
   editor, but not on card pages. Clarity session replay is limited to the
   marketing and legal pages: the editor holds the letter someone is writing,
   and a card page holds someone else's. */
(function () {
  var host = location.hostname;
  if (host !== 'xmascardmaker.com' && host !== 'www.xmascardmaker.com') return;

  var path = location.pathname;
  var isCard = path.indexOf('/g/') === 0;
  var isEditor = path === '/make' || path.indexOf('/make/') === 0;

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

  // Microsoft Clarity: public marketing and legal pages only.
  if (!isCard && !isEditor) {
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r);
      t.async = 1;
      t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0];
      y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', 'zphjr9udp0');
  }

  // PVUV: not on card pages, for the same reason.
  if (!isCard) {
    var pv = document.createElement('script');
    pv.src = 'https://www.pvuv.ai/f.js';
    pv.defer = true;
    pv.setAttribute('data-site', 'KKKf3fjM');
    pv.setAttribute('data-api', 'https://in.pvuv.ai');
    document.head.appendChild(pv);
  }
})();
