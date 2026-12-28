/**
 * MasterInfo v2 - Site Loader
 * Carrega config.json e injeta o conteudo dinamico na home (index.html).
 *
 * IMPORTANTE: atualiza os elementos EM-LUGAR (textContent / href / meta),
 * sem regenerar grids inteiros, para NAO quebrar os scripts inline da pagina
 * (carrossel do hero, copa popup, promo bar, mapa Leaflet, mega-menu).
 * Cada secao e adicionada aqui conforme recebe ganchos (ids) no index.html.
 */
(function () {
  'use strict';

  (window.miCfg ? window.miCfg() : fetch('config.json?v=' + Date.now()).then(function (r) { return r.json(); }))
    .then(function (cfg) {
      // Expor config para outros scripts (checkout, modal, tracking)
      window._siteConfig = cfg;

      run('layout', function () { loadLayout(cfg.layout); });
      run('widgets', function () { loadWidgets(cfg.widgets); });
      run('seo', function () { loadSeo(cfg.seo, cfg.empresa, cfg.planos, cfg.bairros); });
      run('footer', function () { loadFooter(cfg.empresa); });
      run('faq', function () { loadFaq(cfg.faq); });
      run('faqSchema', function () { loadFaqSchema(cfg.faq); });
      run('planos', function () { loadPlanos(cfg.planos, cfg.planosWifi6Texto, cfg.planosWifi6On); });
      run('promoBar', function () { loadPromoBar(cfg.planos); });
      run('bairros', function () { loadBairros(cfg.bairros); });
      run('footerMenus', function () { loadFooterMenus(cfg.menus && cfg.menus.footer); });
      run('formasPagamento', function () { loadFormasPagamento(cfg.formasPagamento); });
      run('secoesOrdem', function () { loadSecoesOrdem(cfg.secoesOrdem); });
      run('menuHeader', function () { loadMenuHeader(cfg.menuHeader); });
      run('heroSlides', function () {
        if (cfg.homeHero && cfg.homeHero.usarPaginas) {
          loadHeroPaginas(cfg.heroSlides).catch(function (e) {
            console.warn('[SiteLoader] internet-hero.json falhou, fallback heroSlides:', e);
            loadHeroSlides(cfg.heroSlides);
          });
        } else {
          loadHeroSlides(cfg.heroSlides);
        }
      });
      run('copaPopup', function () { loadCopaPopup(cfg.copaPopup); });
      run('indique', function () { loadIndique(cfg.indique, cfg.empresa, cfg.seo); });
      run('checkoutLinks', function () { wireCheckoutLinks(); });
    })
    .catch(function (e) {
      console.warn('[SiteLoader] config.json nao carregado, usando HTML estatico:', e);
    });

  // Executa cada secao isolada — um erro numa secao nao derruba as outras
  function run(nome, fn) {
    try { fn(); } catch (e) { console.warn('[SiteLoader] falha na secao "' + nome + '":', e); }
  }

  // ─── Escala global do site (config.layout.siteScale, em %) ───
  // Seta a CSS var --site-scale (unitless) no :root → o html font-size e o
  // padding das seções (em calc) encolhem juntos. Default do CSS é 1 (100%),
  // então ausência do campo = sem mudança. Clamp defensivo 50–150%.
  function loadLayout(layout) {
    var pct = layout && layout.siteScale;
    if (pct == null || pct === '') return;
    pct = Number(pct);
    if (!isFinite(pct)) return;
    pct = Math.max(50, Math.min(150, pct));
    document.documentElement.style.setProperty('--site-scale', String(pct / 100));
  }

  // ─── Widgets flutuantes (config.widgets) — liga/desliga os FABs da home ───
  // Cada chave === false esconde o float. Ausência/true = visível (compatível
  // com o HTML estático existente). FABs: indicacao/boleto/whatsapp.
  function loadWidgets(w) {
    if (!w) return;
    var map = { indicacao: '.indicar-float', boleto: '.boleto-float', whatsapp: '.whatsapp-float' };
    Object.keys(map).forEach(function (k) {
      if (w[k] === false) {
        var el = document.querySelector(map[k]);
        if (el) el.style.display = 'none';
      }
    });
  }

  // ─── SEO + Schema.org (metas por atributo + JSON-LD regenerado) ───
  function loadSeo(seo, emp, planos, bairros) {
    if (!seo) return;
    emp = emp || {};

    if (seo.title) document.title = seo.title;
    setMeta('meta[name="description"]', seo.description);
    setMeta('meta[property="og:title"]', seo.ogTitle);
    setMeta('meta[property="og:description"]', seo.ogDescription);
    setMeta('meta[property="og:url"]', seo.ogUrl);
    setMeta('meta[property="og:image"]', seo.ogImage);
    setMeta('meta[property="og:site_name"]', seo.ogSiteName);
    setMeta('meta[name="twitter:title"]', seo.twitterTitle);
    setMeta('meta[name="twitter:description"]', seo.twitterDescription);

    // Regenera o JSON-LD a partir de empresa + planos + seo (evita dados chumbados)
    var ld = document.getElementById('schema-org') || document.querySelector('script[type="application/ld+json"]');
    if (ld) {
      try {
        ld.textContent = JSON.stringify(buildSchema(seo, emp, planos || [], bairros || []), null, 2);
      } catch (e) {
        console.warn('[SiteLoader] falha ao gerar JSON-LD:', e);
      }
    }
  }

  // Geo da sede: usa as coords do bairro-sede (emp.bairroEndereco) se existir no
  // config.bairros; senao cai no fallback fixo (Comasa, Rua Baltazar Buschler 628).
  function buildGeo(emp, bairros) {
    var lat = -26.2798, lng = -48.8016;
    if (bairros && emp && emp.bairroEndereco) {
      for (var i = 0; i < bairros.length; i++) {
        if (bairros[i] && bairros[i].nome === emp.bairroEndereco && bairros[i].lat != null) {
          lat = bairros[i].lat; lng = bairros[i].lng; break;
        }
      }
    }
    return { '@type': 'GeoCoordinates', 'latitude': lat, 'longitude': lng };
  }

  // areaServed = a cidade + cada bairro atendido (config.bairros) como Place. Os
  // nomes dos bairros no JSON-LD ajudam IA/local pack a associar a entidade ao bairro.
  function buildAreaServed(locality, bairros) {
    var arr = [{ '@type': 'City', 'name': locality || 'Joinville' }];
    (bairros || []).forEach(function (b) {
      if (b && b.nome) arr.push({ '@type': 'Place', 'name': b.nome + ', ' + (locality || 'Joinville') });
    });
    return arr;
  }

  function buildSchema(seo, emp, planos, bairros) {
    var url = seo.ogUrl || 'https://masterinfointernet.com';
    var cidadeParts = (emp.cidade || '').split(',');
    var locality = (cidadeParts[0] || '').trim();
    var region = (cidadeParts[1] || '').trim();

    var schema = {
      '@context': 'https://schema.org',
      '@type': ['InternetServiceProvider', 'LocalBusiness'],
      '@id': 'https://masterinfointernet.com/#provedor',
      'name': seo.ogSiteName || 'MasterInfo Internet',
      'image': 'https://masterinfointernet.com/og-image.jpg',
      'logo': { '@type': 'ImageObject', 'url': 'https://masterinfointernet.com/logo-masterinfo.png' },
      'description': seo.schemaDescription || seo.description || '',
      'url': url,
      'telephone': emp.telefone ? '+55' + emp.telefone.replace(/\D/g, '') : '',
      'email': emp.email || '',
      'address': {
        '@type': 'PostalAddress',
        'streetAddress': emp.endereco || '',
        'addressLocality': locality,
        'addressRegion': region,
        'postalCode': emp.cep || '',
        'addressCountry': 'BR'
      },
      'geo': buildGeo(emp, bairros),
      'areaServed': buildAreaServed(locality, bairros),
      'openingHoursSpecification': [
        { '@type': 'OpeningHoursSpecification', 'dayOfWeek': ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], 'opens': '08:00', 'closes': '18:00' },
        { '@type': 'OpeningHoursSpecification', 'dayOfWeek': 'Saturday', 'opens': '08:00', 'closes': '12:00' }
      ],
      'priceRange': seo.priceRange || '',
      'sameAs': [emp.instagram, emp.facebook].filter(Boolean)
    };

    // aggregateRating REMOVIDO (17/06): o Google proíbe rating auto-atribuído em
    // Organization/InternetServiceProvider (self-serving) → causava "Rich Results
    // FAIL: Review snippets" na home. Só reintroduzir com reviews de 3os válidos.

    if (planos && planos.length) {
      schema.hasOfferCatalog = {
        '@type': 'OfferCatalog',
        'name': 'Planos de Internet Fibra',
        'itemListElement': planos.map(function (p) {
          var preco = (p.precoPontual != null ? p.precoPontual : p.preco);
          return {
            '@type': 'Offer',
            'name': p.nome + ' ' + p.velocidade + ' ' + p.unidade,
            'price': Number(preco || 0).toFixed(2),
            'priceCurrency': 'BRL',
            'url': url + '/checkout.html?plano=' + p.id
          };
        })
      };
    }
    return schema;
  }

  // ─── Rodape (descricao, redes sociais, e-mail, CNPJ, logo) ───
  function loadFooter(emp) {
    if (!emp) return;
    setText('#footerDesc', 'Internet fibra optica de verdade em ' + (emp.cidade || 'Joinville') + '. Mais de 6 anos conectando familias e empresas.');
    setHref('#footerInstagram', emp.instagram);
    setHref('#footerFacebook', emp.facebook);
    if (emp.whatsapp) setHref('#footerWhatsapp', 'https://wa.me/' + emp.whatsapp);
    if (emp.email) setHref('#footerEmail', 'mailto:' + emp.email);
    if (emp.cnpj) setText('#footerCnpj', '© 2026 MasterInfo Internet. Todos os direitos reservados. CNPJ: ' + emp.cnpj);
    if (emp.logo) {
      document.querySelectorAll('.logo img').forEach(function (img) { img.src = emp.logo; });
    }
  }

  // ─── FAQ (atualiza em-lugar; se a contagem mudar, regenera + religa o accordion) ───
  function loadFaq(faqs) {
    if (!faqs || !faqs.length) return;
    var list = document.querySelector('.faq .faq-list');
    if (!list) return;
    var items = list.querySelectorAll('.faq-item');

    if (items.length === faqs.length) {
      faqs.forEach(function (f, i) {
        var q = items[i].querySelector('.faq-question span');
        var a = items[i].querySelector('.faq-answer p');
        if (q && f.pergunta != null) q.textContent = f.pergunta;
        if (a && f.resposta != null) a.innerHTML = f.resposta;
      });
      return;
    }

    list.innerHTML = faqs.map(function (f) {
      return '<div class="faq-item">' +
        '<button class="faq-question"><span>' + esc(f.pergunta) + '</span><i class="ph ph-caret-down"></i></button>' +
        '<div class="faq-answer"><p>' + (f.resposta || '') + '</p></div>' +
        '</div>';
    }).join('');
    bindFaqAccordion(list);
  }

  function bindFaqAccordion(list) {
    var items = list.querySelectorAll('.faq-item');
    items.forEach(function (item) {
      var btn = item.querySelector('.faq-question');
      if (!btn) return;
      btn.addEventListener('click', function () {
        var active = item.classList.contains('active');
        items.forEach(function (el) { el.classList.remove('active'); });
        if (!active) item.classList.add('active');
      });
    });
  }

  // ─── FAQ Schema (JSON-LD FAQPage sincronizado com o config, p/ SEO + GEO) ───
  function loadFaqSchema(faqs) {
    var faqLd = document.getElementById('schema-faq');
    if (!faqLd || !faqs || !faqs.length) return;
    faqLd.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      'mainEntity': faqs.map(function (f) {
        return {
          '@type': 'Question',
          'name': stripTags(f.pergunta),
          'acceptedAnswer': { '@type': 'Answer', 'text': stripTags(f.resposta) }
        };
      })
    }, null, 2);
  }

  // ─── Planos: sincroniza os cards da home a partir do config ───
  // Casa cada card pelo ID do link de checkout e atualiza nome, velocidade,
  // unidade, preços, features e o TEXTO do badge (preservando o ícone bespoke).
  // O layout e a faixa de apps inclusos continuam bespoke do redesign.
  // A faixa usa o mesmo cadastro do checkout; sem plano valido, fica neutra.
  function loadPromoBar(planos) {
    var bar = document.getElementById('promoBar');
    if (!bar) return;
    var id = bar.getAttribute('data-promo-plano');
    var p = Array.isArray(planos) && planos.find(function (plan) { return plan.id === id; });
    var offer = bar.querySelector('.promo-bar-offer');
    var note = bar.querySelector('.promo-bar-cta-text');
    var link = bar.querySelector('.promo-bar-btn');
    if (!offer || !note || !link) return;
    var price = p && (p.precoPontual != null ? p.precoPontual : p.precoCheio);
    if (!p || typeof price !== 'number' || !isFinite(price) || price <= 0 || !p.velocidade || !p.unidade) return;
    offer.textContent = p.velocidade + ' ' + p.unidade + ' por R$ ' + formatBRL(price) + '/mês' +
      (p.precoPontual != null ? ' pagando em dia' : '');
    note.textContent = Array.isArray(p.categorias) && p.categorias.length === 0
      ? 'Sem app de TV incluso' : 'Confira os benefícios do plano';
    link.setAttribute('href', 'checkout.html?plano=' + encodeURIComponent(p.id));
    link.setAttribute('data-plano', p.id);
    link.textContent = 'Quero esse plano';
  }

  function loadPlanos(planos, wifi6Texto, wifi6On) {
    if (!planos || !planos.length) return;
    // alias do link de checkout -> id nominal do config (mesmo mapa do checkout.js)
    var ALIAS = { '600': 'lite-casa', '800': 'lite-premium', '1000': 'lite-basic', 'ultra-800': 'ultra-familia', 'ultra-1000': 'ultra-home-office' };
    var byId = {};
    planos.forEach(function (p) { byId[p.id] = p; });

    document.querySelectorAll('.plans .plan-card').forEach(function (card) {
      var link = card.querySelector('a.btn-plan[href*="checkout.html?plano="]');
      if (!link) return;
      var m = link.getAttribute('href').match(/plano=([^&]+)/);
      if (!m) return;
      var id = ALIAS[m[1]] || m[1];
      var p = byId[id];
      if (!p) {
        // Link aponta pra um id que nao existe no config (ex.: id do plano foi
        // renomeado no admin). O card fica no valor chumbado — avisa no console
        // em vez de falhar em silencio.
        if (window.console && console.warn) {
          console.warn('[loadPlanos] plano "' + id + '" (link de checkout) nao existe em config.planos — card mantem o valor chumbado.');
        }
        return;
      }

      // Nome
      var nameEl = card.querySelector('.plan-name');
      if (nameEl && p.nome != null) nameEl.textContent = p.nome;

      // Velocidade + unidade
      var numEl = card.querySelector('.plan-speed-num');
      var unitEl = card.querySelector('.plan-speed-unit');
      if (numEl && p.velocidade != null) numEl.textContent = p.velocidade;
      if (unitEl && p.unidade != null) unitEl.textContent = p.unidade;

      // Preço à vista
      var pontual = (p.precoPontual != null ? p.precoPontual : p.preco);
      if (pontual != null) {
        var intPart = Math.floor(pontual);
        var cents = Math.round((pontual - intPart) * 100);
        var valEl = card.querySelector('.plan-value');
        var centsEl = card.querySelector('.plan-cents');
        if (valEl) valEl.textContent = String(intPart);
        if (centsEl) centsEl.textContent = ',' + ('0' + cents).slice(-2);
        // Preço legível para crawlers/leitores de tela (o visual fica fracionado em spans).
        var priceWrap = card.querySelector('.plan-price');
        if (priceWrap) priceWrap.setAttribute('aria-label', 'R$ ' + intPart + ',' + ('0' + cents).slice(-2) + ' por mês');
      }
      // Preço cheio (de R$ X por apenas)
      if (p.precoCheio != null) {
        var origEl = card.querySelector('.plan-price-original');
        if (origEl) origEl.innerHTML = 'de <s>R$ ' + formatBRL(p.precoCheio) + '</s> por apenas';
      }

      // Features (reconstrói a lista preservando o ícone de check)
      if (p.features && p.features.length) {
        var ul = card.querySelector('.plan-features');
        if (ul) ul.innerHTML = p.features.map(function (f) {
          return '<li><i class="ph-fill ph-check-circle"></i> ' + esc(f) + '</li>';
        }).join('');
      }

      // Badge: atualiza só o texto (mantém o ícone bespoke do card). Só mexe se o
      // card já tem um badge — não cria/remove elemento pra não alterar o layout.
      var badgeEl = card.querySelector('.plan-badge');
      if (badgeEl && p.badge) {
        var icon = badgeEl.querySelector('i');
        badgeEl.innerHTML = (icon ? icon.outerHTML + ' ' : '') + esc(p.badge);
      }

      // Selo Wi-Fi 6 do card (toggle do admin): false remove, true garante o selo.
      // Campo AUSENTE no config = não mexe (o HTML estático manda) — evita recriar
      // selo errado em produção antes do primeiro save do admin com o campo novo.
      var wifiEl = card.querySelector('.plan-wifi6');
      if (p.wifi6 === false) {
        if (wifiEl) wifiEl.parentNode.removeChild(wifiEl);
      } else if (p.wifi6 === true && !wifiEl) {
        var appsLabel = card.querySelector('.plan-apps .plan-apps-label');
        if (appsLabel) appsLabel.insertAdjacentHTML('afterend',
          '<img src="imgs/wifi6.svg" class="plan-wifi6" alt="Wi-Fi 6 incluso" width="132" height="34">');
      }
    });

    // Pílula "Wi-Fi 6" acima dos planos.
    // 0º) config.planosWifi6On === false (admin > aba Planos): esconde a faixa, ponto.
    // 1º) config.planosWifi6Texto (admin > aba Planos) preenchido: manda, escrito à mão.
    // 2º) vazio: deriva dos toggles wifi6 de cada plano — todos com selo → "Todos os
    //     planos..."; parcial → "a partir de <menor velocidade>"; nenhum → esconde.
    // 3º) se NENHUM plano define wifi6 (config antigo), deixa o texto estático como está.
    var pill = document.querySelector('.plans-wifi6');
    var algumDefinido = planos.some(function (p) { return typeof p.wifi6 === 'boolean'; });
    var textoProprio = typeof wifi6Texto === 'string' ? wifi6Texto.trim() : '';
    if (pill && wifi6On === false) {
      pill.style.display = 'none';
    } else if (pill && textoProprio) {
      // Texto livre do admin: escapa HTML e reabilita só **negrito** (ver mdBold).
      var spanLivre = pill.querySelector('span');
      pill.style.display = '';
      if (spanLivre) spanLivre.innerHTML = mdBold(textoProprio);
    } else if (pill && algumDefinido) {
      var span = pill.querySelector('span');
      var comWifi = planos.filter(function (p) { return p.wifi6 !== false; });
      if (!comWifi.length) {
        pill.style.display = 'none';
      } else if (span) {
        pill.style.display = '';
        if (comWifi.length === planos.length) {
          span.innerHTML = 'Todos os planos já vêm com <strong>Wi-Fi 6</strong>';
        } else {
          var min = null;
          comWifi.forEach(function (p) {
            var v = parseFloat(p.velocidade);
            if (isNaN(v)) return;
            var mega = /giga/i.test(p.unidade || '') ? v * 1000 : v;
            if (!min || mega < min.mega) min = { mega: mega, label: p.velocidade + ' ' + (p.unidade || 'Mega') };
          });
          span.innerHTML = min
            ? '<strong>Wi-Fi 6</strong> incluso nos planos a partir de ' + esc(min.label)
            : '<strong>Wi-Fi 6</strong> incluso nos planos com o selo';
        }
      }
    }
  }

  function formatBRL(n) {
    return Number(n).toFixed(2).replace('.', ',');
  }

  // ─── Bairros (atualiza os nomes das tags em-lugar; preserva handlers do mapa inline) ───
  // Coords dos pins continuam no script do mapa (bespoke). So sincroniza nome/dataBairro
  // quando a contagem bate, pra nao quebrar o clique tag->zoom do Leaflet.
  function loadBairros(bairros) {
    if (!bairros || !bairros.length) return;
    window._cfgBairros = bairros; // exposto pro script do mapa (uso futuro)
    var tags = document.querySelectorAll('#cobertura .neighborhood-tag[data-bairro]');
    if (tags.length === bairros.length) {
      bairros.forEach(function (b, i) {
        if (b.nome != null) tags[i].textContent = b.nome;
        if (b.dataBairro != null) tags[i].setAttribute('data-bairro', b.dataBairro);
      });
    }
  }

  // ─── Menu do topo / header (RECONSTROI o nav inteiro a partir do config) ───
  // Antes editava em-lugar so 7 chaves chumbadas (nao refletia item novo, e tinha
  // bug no 'contato'). Agora regenera tudo do config.menuHeader — qualquer mudanca
  // no admin (item novo, reordenar, label, href, on/off, dropdown) reflete ao vivo.
  // Mesma estrutura que o build_header do gerar_subpaginas.py (home e subpaginas batem).
  function loadMenuHeader(mh) {
    if (!mh || !mh.itens || !mh.itens.length) return;
    var nav = document.getElementById('nav'); if (!nav) return;
    var sales = nav.querySelector('.nav-list-sales');
    if (!sales) return;

    sales.innerHTML = mh.itens.filter(function (it) { return it.on !== false; }).map(function (it) {
      if (it.tipo === 'drop') {
        var kids = (it.children || []).map(function (c) {
          var logo = c.logo ? '<img class="dropdown-logo dropdown-logo-real" src="' + esc(c.logo) + '" alt="' + esc(c.label) + '" loading="lazy">' : '';
          var tgt = c.target ? ' target="' + esc(c.target) + '" rel="noopener"' : '';
          return '<li><a href="' + esc(safeHref(slashify(c.href || '#'))) + '"' + tgt + ' class="dropdown-link">' + logo + esc(c.label) + '</a></li>';
        }).join('');
        return '<li class="nav-item has-mega">' +
          '<button class="nav-trigger" type="button">' + esc(it.label) + ' <i class="ph ph-caret-down nav-trigger-caret"></i></button>' +
          '<div class="mega-menu mega-menu-simple"><div class="mega-menu-inner"><ul class="dropdown-list">' + kids + '</ul></div></div>' +
          '</li>';
      }
      var tgt = it.target ? ' target="' + esc(it.target) + '" rel="noopener"' : '';
      return '<li class="nav-item"><a href="' + esc(safeHref(slashify(it.href || '#'))) + '"' + tgt + ' class="nav-link">' + esc(it.label) + '</a></li>';
    }).join('');

    // Divisor + lista da direita eram do layout antigo (2 grupos) — vira uma linha unica.
    var divisor = nav.querySelector('.nav-divider');
    if (divisor) divisor.style.display = 'none';
    var client = nav.querySelector('.nav-list-client');
    if (client) { client.innerHTML = ''; client.style.display = 'none'; }

    if (mh.clientButton) {
      var btn = nav.querySelector('.header-client-btn');
      if (btn) {
        if (mh.clientButton.href) btn.setAttribute('href', safeHref(mh.clientButton.href));
        if (mh.clientButton.target) btn.setAttribute('target', mh.clientButton.target);
        var sp = btn.querySelector('span');
        if (sp && mh.clientButton.label != null) sp.textContent = mh.clientButton.label;
      }
    }

    rebindMega();
  }

  // Re-liga o mega-menu (hover desktop + click) apos o nav ser reorganizado.
  // Guard _megaBound evita listeners duplicados.
  var _megaDocBound = false;
  function rebindMega() {
    var navItems = document.querySelectorAll('#nav .nav-item.has-mega');
    var backdrop = document.getElementById('megaBackdrop');
    function closeAll() {
      navItems.forEach(function (it) { it.classList.remove('is-open'); });
      if (backdrop) backdrop.classList.remove('is-visible');
    }
    navItems.forEach(function (item) {
      if (item._megaBound) return;
      item._megaBound = true;
      var trigger = item.querySelector('.nav-trigger');
      var hoverTimer;
      item.addEventListener('mouseenter', function () {
        if (window.innerWidth < 1024) return;
        clearTimeout(hoverTimer);
        navItems.forEach(function (it) { if (it !== item) it.classList.remove('is-open'); });
        item.classList.add('is-open');
        if (backdrop) backdrop.classList.add('is-visible');
      });
      item.addEventListener('mouseleave', function () {
        if (window.innerWidth < 1024) return;
        hoverTimer = setTimeout(function () {
          item.classList.remove('is-open');
          if (backdrop) backdrop.classList.remove('is-visible');
        }, 120);
      });
      if (trigger) {
        trigger.addEventListener('click', function (e) {
          e.preventDefault();
          var wasOpen = item.classList.contains('is-open');
          closeAll();
          if (!wasOpen) {
            item.classList.add('is-open');
            if (backdrop && window.innerWidth >= 1024) backdrop.classList.add('is-visible');
          }
        });
      }
    });
    if (!_megaDocBound) {
      _megaDocBound = true;
      document.addEventListener('click', function (e) {
        if (!e.target.closest('.nav-item.has-mega') && !e.target.closest('.mega-menu')) closeAll();
      });
    }
  }

  // ─── Ordem & visibilidade das secoes da home (move os blocos <section>) ───
  function loadSecoesOrdem(arr) {
    if (!arr || !arr.length) return;
    var MAP = { hero: '.hero', planos1: '#planos', planos2: '.plans-light', historia: '#nossa-historia', cobertura: '#cobertura', depoimentos: '#depoimentos', indique: '#indique', cta: '.cta-banner', faq: '#faq' };
    var nodes = [];
    arr.forEach(function (it) {
      var sel = MAP[it.key]; if (!sel) return;
      var el = document.querySelector(sel);
      if (el && el.tagName === 'SECTION') {
        el.style.display = (it.on === false) ? 'none' : '';
        nodes.push(el);
      }
    });
    if (nodes.length < 2) return;
    var parent = nodes[0].parentNode;
    var lastDom = nodes[0];
    nodes.forEach(function (n) {
      if (lastDom.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) lastDom = n;
    });
    var anchor = lastDom.nextSibling;
    nodes.forEach(function (n) { parent.insertBefore(n, anchor); });
  }

  // ─── Menus do rodape (regenera as 3 colunas a partir do config) ───
  function loadFooterMenus(cols) {
    if (!cols || !cols.length) return;
    var grid = document.querySelector('.footer .footer-grid');
    if (!grid) return;
    grid.querySelectorAll('.footer-col').forEach(function (c) { c.remove(); });
    var html = cols.map(function (col) {
      var links = (col.links || []).map(function (l) {
        var icon = l.icone ? '<i class="' + esc(l.icone) + '"></i> ' : '';
        var tgt = l.target ? ' target="' + esc(l.target) + '" rel="noopener"' : '';
        return '<a href="' + esc(safeHref(slashify(l.href))) + '"' + tgt + '>' + icon + esc(l.label) + '</a>';
      }).join('');
      return '<div class="footer-col"><h4>' + esc(col.titulo) + '</h4>' + links + '</div>';
    }).join('');
    grid.insertAdjacentHTML('beforeend', html);
  }

  // ─── Formas de pagamento do rodape (config.formasPagamento; admin → Aparencia) ───
  // Default: PIX/Boleto/Cartao ON, Debito automatico OFF (chave ausente = esse default).
  // Mesma logica do <script data-mi-payment> que o gerador injeta nas subpaginas.
  function loadFormasPagamento(fp) {
    var box = document.querySelector('.footer-payment-icons');
    if (!box) return;
    var DEF = { pix: true, boleto: true, cartao: true, debitoAutomatico: false };
    var METHODS = [
      { id: 'pix', label: 'PIX', icon: 'ph-currency-circle-dollar' },
      { id: 'boleto', label: 'Boleto', icon: 'ph-barcode' },
      { id: 'cartao', label: 'Cartão', icon: 'ph-credit-card' },
      { id: 'debitoAutomatico', label: 'Débito automático', icon: 'ph-bank' }
    ];
    fp = fp || {};
    var html = METHODS.filter(function (m) {
      var v = (m.id in fp) ? fp[m.id] : DEF[m.id];
      return v !== false;
    }).map(function (m) {
      return '<span class="payment-icon"><i class="ph-fill ' + m.icon + '"></i> ' + esc(m.label) + '</span>';
    }).join('');
    if (html) box.innerHTML = html;
  }

  // ─── Hero Slideshow (slides + dots gerados do config.heroSlides) ───
  // Substitui o slideshow hardcoded antigo. Cada slide leva pro checkout do
  // plano selecionado (data-plano -> wireCheckoutLinks fecha o href + clique).
  // Renderizador compartilhado do hero. items = [{ img, href, bgClass?, ariaLabel?,
  // plano?, title?, tag? }]. Slide com title ganha overlay (.hero-slide-shade +
  // .hero-slide-content) — usado pelo modo "páginas". Reusa ciclo/dots/setas.
  function renderHero(items) {
    var sl = document.getElementById('heroSlideshow');
    if (!sl) return;
    var arr = (items || []).filter(function (s) { return s && s.img; });
    if (!arr.length) { sl.style.display = 'none'; sl.classList.add('hero-ready'); return; }
    sl.style.display = '';

    // Foto recortada pra celular (s.imgM, vem do internet-hero.json). A condicao de tela e
    // lida do data-mq-m que o gerador (sync_hero_preload) escreve no #heroSlideshow: e a
    // MESMA string do par de preloads e do slide estatico, entao os tres escolhem sempre o
    // mesmo arquivo (se divergissem, o celular baixaria a foto duas vezes). Sem o atributo
    // (modo banner ou HTML antigo em cache), nenhum slide ganha a fonte de celular.
    var mqM = sl.getAttribute('data-mq-m') || '';

    var slidesHtml = arr.map(function (s, i) {
      var bg = s.bgClass || (i === 0 ? 'hero-bg-home' : 'hero-bg-essencial');
      var active = i === 0 ? ' is-active' : '';
      // So o slide 0 nasce com a imagem. Os demais nascem com data-src/data-srcset e sao
      // hidratados (hydrate) pouco antes de aparecer. Empilhados no hero, o loading="lazy"
      // nao adiava nada: a abertura da home baixava os 6 slides (587 KB fora da tela).
      var at = i === 0 ? '' : 'data-';
      var imgTag = '<img class="hero-slide-img" ' + at + 'src="' + esc(s.img) + '" alt="" loading="eager"' + (i === 0 ? ' fetchpriority="high"' : '') + ' onerror="var p=this.parentNode,so=p&&p.querySelector&&p.querySelector(\'source\');if(so){so.parentNode.removeChild(so);var j=this.getAttribute(\'src\');this.src=\'\';this.src=j;}else{this.onerror=null;this.style.display=\'none\';}">';
      // WebP (mesma img + .webp, convencao gen_webp.py) servido via <picture>; se o
      // .webp faltar (404), o onerror remove o <source> e recarrega o jpg/png original.
      // A fonte de celular vem ANTES da geral: o navegador usa a primeira que casar.
      var srcM = (mqM && s.imgM && /\.jpe?g$/i.test(s.imgM))
        ? '<source media="' + esc(mqM) + '" type="image/webp" ' + at + 'srcset="' + esc(s.imgM + '.webp') + '">'
        : '';
      var img = /\.(jpe?g|png)$/i.test(s.img)
        ? '<picture>' + srcM + '<source type="image/webp" ' + at + 'srcset="' + esc(s.img + '.webp') + '">' + imgTag + '</picture>'
        : imgTag;
      var aria = esc(s.ariaLabel || s.title || ('Slide ' + (i + 1)));

      // Modo "páginas": slide com título/CTA vira <div> (não dá pra aninhar <a> em <a>),
      // com overlay = tag + título + BOTÃO de checkout do plano da página.
      if (s.title || s.cta) {
        var cta = '';
        if (s.cta) {
          var ctaHref = s.plano ? 'checkout.html?plano=' + encodeURIComponent(s.plano) : safeHref(s.href || '#planos');
          cta = '<a class="hero-slide-cta" href="' + esc(ctaHref) + '"' +
            (s.plano ? ' data-plano="' + esc(s.plano) + '"' : '') + '>' +
            esc(s.cta) + ' <i class="ph ph-arrow-right"></i></a>';
        }
        return '<div class="hero-slide' + active + ' ' + esc(bg) + '" data-slide="' + i + '" aria-label="' + aria + '">' +
          img +
          '<div class="hero-slide-shade"></div>' +
          '<div class="hero-slide-content">' +
            (s.tag ? '<span class="hero-slide-tag hero-slide-tag-fire">' + esc(s.tag) + '</span>' : '') +
            (s.title ? '<h2 class="hero-slide-title">' + esc(s.title) + '</h2>' : '') +
            cta +
          '</div>' +
          '</div>';
      }

      // Modo banner (config.heroSlides): slide inteiro é o link.
      return '<a href="' + esc(safeHref(s.href || '#planos')) + '" class="hero-slide' + active + ' ' + esc(bg) + '"' +
        ' data-slide="' + i + '"' +
        (s.plano ? ' data-plano="' + esc(s.plano) + '"' : '') +
        ' aria-label="' + aria + '">' +
        img +
        '</a>';
    }).join('');

    var dotsHtml = arr.map(function (s, i) {
      return '<button class="hero-dot' + (i === 0 ? ' is-active' : '') + '" data-go="' + i + '" aria-label="' + esc(s.ariaLabel || s.title || ('Slide ' + (i + 1))) + '"></button>';
    }).join('');

    // Limpa slides antigos (se houver) mas preserva setas e container de dots
    var oldSlides = sl.querySelectorAll('.hero-slide');
    for (var k = 0; k < oldSlides.length; k++) oldSlides[k].parentNode.removeChild(oldSlides[k]);

    // Insere slides ANTES das setas (primeiros filhos)
    var firstArrow = sl.querySelector('.hero-arrow');
    if (firstArrow) firstArrow.insertAdjacentHTML('beforebegin', slidesHtml);
    else sl.insertAdjacentHTML('afterbegin', slidesHtml);

    var dotsBox = document.getElementById('heroDots');
    if (dotsBox) dotsBox.innerHTML = dotsHtml;

    // Liga checkout para os novos slides (só age em [data-plano]; slides "#planos" ficam)
    try { wireCheckoutLinks(sl); } catch (e) {}

    // cloneNode nas setas/dots remove listeners de IIFE inline antigo (o index-light.html
    // tinha o seu) — evita double-bind/timer duplicado. Pega as refs DEPOIS do clone.
    var prev = document.getElementById('heroPrev');
    var next = document.getElementById('heroNext');
    if (prev) { var cp = prev.cloneNode(true); prev.parentNode.replaceChild(cp, prev); prev = cp; }
    if (next) { var cn = next.cloneNode(true); next.parentNode.replaceChild(cn, next); next = cn; }
    if (dotsBox) { var cd = dotsBox.cloneNode(true); dotsBox.parentNode.replaceChild(cd, dotsBox); dotsBox = cd; }

    var slidesEls = sl.querySelectorAll('.hero-slide');
    var dotsEls = dotsBox ? dotsBox.querySelectorAll('.hero-dot') : [];
    var i = 0, n = slidesEls.length, timer, pre, espera = null, alvo = -1;

    // Hidrata o slide j: troca data-srcset/data-src pelos atributos reais. Os <source> vao
    // ANTES do <img>, senao o navegador comecaria a baixar o jpg e depois trocaria pelo webp.
    // TODOS os <source> de uma vez e na ordem do HTML (celular, depois geral): se so o
    // primeiro fosse hidratado, o desktop cairia no jpg e baixaria a foto duas vezes.
    function hydrate(j) {
      var el = slidesEls[((j % n) + n) % n];
      if (!el) return null;
      var im = el.querySelector('.hero-slide-img');
      var sos = el.querySelectorAll('source[data-srcset]');
      for (var q = 0; q < sos.length; q++) {
        sos[q].setAttribute('srcset', sos[q].getAttribute('data-srcset'));
        sos[q].removeAttribute('data-srcset');
      }
      if (im && im.hasAttribute('data-src')) { im.setAttribute('src', im.getAttribute('data-src')); im.removeAttribute('data-src'); }
      return im;
    }
    // Roda fn depois do load da pagina, em momento ocioso (nao disputa banda com o 1o paint).
    function quandoOcioso(fn) {
      var run = function () {
        if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: 3000 });
        else setTimeout(fn, 600);
      };
      if (document.readyState === 'complete') run();
      else window.addEventListener('load', run, { once: true });
    }
    function aplica(t) {
      i = t;
      for (var j = 0; j < n; j++) {
        slidesEls[j].classList.toggle('is-active', j === i);
        if (dotsEls[j]) dotsEls[j].classList.toggle('is-active', j === i);
      }
      // Busca o proximo slide 4 s antes da rotacao (que e de 10 s): da folga pra foto
      // chegar e quem sai da pagina nos primeiros segundos nao paga por ela.
      clearTimeout(pre);
      if (n > 1) pre = setTimeout(function () { quandoOcioso(function () { hydrate(i + 1); }); }, 6000);
    }
    function show(idx) {
      var t = ((idx % n) + n) % n;
      var im = hydrate(t);
      if (t === i || !im || im.complete) { espera = null; alvo = -1; aplica(t); return; }
      // Imagem do destino ainda baixando (clique em seta/bolinha ou rede lenta): troca
      // quando ela chegar, com teto de 2,5 s, pra nunca exibir o degrade de reserva.
      // alvo = slide que esta sendo esperado: a desidratacao (mais abaixo) nao mexe nele, e
      // ele e hidratado de novo antes de entrar, pra nunca virar o slide ativo sem foto.
      var tok = espera = {};
      alvo = t;
      var vai = function () { if (espera === tok) { espera = null; alvo = -1; hydrate(t); aplica(t); } };
      im.addEventListener('load', vai, { once: true });
      im.addEventListener('error', vai, { once: true });
      setTimeout(vai, 2500);
    }
    function play() { clearInterval(timer); if (n > 1) timer = setInterval(function () { show(i + 1); }, 10000); }

    // Tela mudou de faixa (celular virado de lado, janela redimensionada): o <picture> de
    // TODO slide ja hidratado trocaria de fonte e baixaria a outra foto de uma vez. Os
    // slides fora da tela voltam ao estado nao hidratado e buscam a foto certa quando
    // chegar a vez deles. Ficam de fora: o slide visivel (troca na hora, segurando a foto
    // atual ate a nova chegar), o proximo (ja pre-buscado, entra em segundos) e o que o
    // show() esta esperando.
    if (mqM && n > 1 && window.matchMedia) {
      var mqHero = window.matchMedia(mqM);
      var desidrata = function () {
        for (var j = 0; j < n; j++) {
          if (j === i || j === (i + 1) % n || j === alvo) continue;
          var im = slidesEls[j].querySelector('.hero-slide-img');
          if (!im || !im.hasAttribute('src') || !slidesEls[j].querySelector('source[media]')) continue;
          var sos = slidesEls[j].querySelectorAll('source[srcset]');
          for (var q = 0; q < sos.length; q++) {
            sos[q].setAttribute('data-srcset', sos[q].getAttribute('srcset'));
            sos[q].removeAttribute('srcset');
          }
          im.setAttribute('data-src', im.getAttribute('src'));
          im.removeAttribute('src');
        }
      };
      if (mqHero.addEventListener) mqHero.addEventListener('change', desidrata);
      else if (mqHero.addListener) mqHero.addListener(desidrata);
    }

    if (n > 1) {
      if (prev) prev.style.display = '';
      if (next) next.style.display = '';
      if (dotsBox) dotsBox.style.display = '';
      if (next) next.onclick = function (e) { e.preventDefault(); e.stopPropagation(); show(i + 1); play(); };
      if (prev) prev.onclick = function (e) { e.preventDefault(); e.stopPropagation(); show(i - 1); play(); };
      // Mouse chegando na seta/bolinha: adianta o download do slide de destino.
      if (prev) prev.onpointerenter = function () { hydrate(i - 1); };
      if (next) next.onpointerenter = function () { hydrate(i + 1); };
      for (var d = 0; d < dotsEls.length; d++) {
        (function (dot) {
          dot.onpointerenter = function () { hydrate(parseInt(dot.getAttribute('data-go'), 10)); };
          dot.onclick = function (e) {
            e.preventDefault(); e.stopPropagation();
            show(parseInt(dot.getAttribute('data-go'), 10));
            play();
          };
        })(dotsEls[d]);
      }
    } else {
      // 1 slide só → esconde setas e dots
      if (prev) prev.style.display = 'none';
      if (next) next.style.display = 'none';
      if (dotsBox) dotsBox.style.display = 'none';
    }

    show(0);
    play();

    // Revela o hero (remove o gate anti-flash #heroSlideshow:not(.hero-ready)) so
    // depois do conteudo correto montado → fade-in suave, sem flash do slideshow antigo.
    sl.classList.add('hero-ready');
  }

  // Modo padrão: banners do config.heroSlides (sem título; checkout via data-plano).
  function loadHeroSlides(slides) {
    var arr = (slides || []).filter(function (s) { return s && s.on !== false && s.imagem; });
    renderHero(arr.map(function (s) {
      return {
        img: s.imagem,
        href: s.plano ? 'checkout.html?plano=' + encodeURIComponent(s.plano) : (s.href || '#planos'),
        plano: s.plano || null,
        bgClass: s.bgClass || '',
        ariaLabel: s.ariaLabel || s.id || ''
      };
    }));
  }

  // Modo "páginas" (config.homeHero.usarPaginas): 1 slide por página de Internet,
  // título + botão de checkout do plano da página. Dados em internet-hero.json (Python).
  function loadHeroPaginas(fallbackSlides) {
    return fetch('internet-hero.json?v=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (pages) {
        var arr = (pages || []).filter(function (p) { return p && p.img; });
        if (!arr.length) { loadHeroSlides(fallbackSlides); return; }
        renderHero(arr.map(function (p) {
          return {
            img: p.img,
            imgM: p.imgM || '',
            href: p.href || '#planos',
            plano: p.plano || null,
            cta: p.cta || 'Quero esse plano',
            title: p.title || '',
            tag: p.tag || '',
            bgClass: 'hero-bg-home',
            ariaLabel: p.title || p.slug || ''
          };
        }));
      });
  }

  // ─── Popup da Copa (conteudo do config + on/off + abre 1x por sessao) ───
  function loadCopaPopup(cp) {
    var p = document.getElementById('copaPopup');
    if (!p) return;
    if (!cp || cp.on === false) return; // desligado no admin -> nunca abre

    setText('.copa-popup-flag span', cp.selo);
    var title = p.querySelector('.copa-popup-title');
    if (title && (cp.titulo || cp.destaque)) {
      title.innerHTML = esc(cp.titulo || '') + '<br><span class="copa-popup-highlight">' + esc(cp.destaque || '') + '</span>';
    }
    setText('.copa-popup-speed-num', cp.velocidade);
    setText('.copa-popup-speed-unit', cp.unidade);
    var prefix = p.querySelector('.copa-popup-price-prefix');
    if (prefix && cp.precoDe) prefix.innerHTML = 'de <s>R$ ' + esc(cp.precoDe) + '</s> por apenas';
    setText('.copa-popup-amount', cp.precoPor);
    var cents = p.querySelector('.copa-popup-side sup');
    if (cents && cp.precoCentavos != null && cp.precoCentavos !== '') cents.textContent = cp.precoCentavos;
    var disc = p.querySelector('.copa-popup-discount-tag');
    if (disc && cp.descontoTag) disc.innerHTML = '<i class="ph-fill ph-tag"></i> ' + esc(cp.descontoTag);

    if (cp.apps && cp.apps.length) {
      var al = p.querySelector('.copa-popup-apps-list');
      if (al) al.innerHTML = cp.apps.map(function (a) {
        return '<div class="copa-popup-app"><img class="copa-popup-app-logo" src="' + esc(a.logo || '') + '" alt="' + esc(a.nome || '') + '"><span class="copa-popup-app-name">' + esc(a.nome || '') + '</span></div>';
      }).join('');
    }
    if (cp.features && cp.features.length) {
      var fl = p.querySelector('.copa-popup-features');
      if (fl) fl.innerHTML = cp.features.map(function (f) {
        return '<li><i class="ph-fill ph-check-circle"></i> ' + esc(f) + '</li>';
      }).join('');
    }
    var ctaOld = p.querySelector('.copa-popup-cta');
    if (ctaOld) {
      // Clona pra DROPAR listeners ja ligados no botao. O smooth-scroll de ancora
      // se liga no CTA no load (o href nasce "#planos") e da preventDefault — isso
      // prendia o clique e impedia de ir pro checkout. O clone vem sem esses listeners;
      // e o onclick abaixo forca a navegacao (a prova de qualquer preventDefault).
      var cta = ctaOld.cloneNode(false);
      var label = cp.ctaLabel || (ctaOld.textContent || 'Quero esse plano').replace(/\s+/g, ' ').trim();
      cta.innerHTML = esc(label) + ' <i class="ph ph-arrow-right"></i>';
      // Destino: o PLANO (dropdown do admin = cp.ctaPlano) tem prioridade; ctaHref
      // legado é fallback. Resolvido aqui → tira o data-plano pra não duplicar com
      // o wireCheckoutLinks.
      var dest = cp.ctaPlano ? ('checkout.html?plano=' + encodeURIComponent(cp.ctaPlano)) : safeHref(cp.ctaHref || '');
      cta.removeAttribute('data-plano');
      if (dest) cta.setAttribute('href', dest);
      cta.onclick = function (e) {
        if (e && e.preventDefault) e.preventDefault();
        try { if (typeof closeCopaPopup === 'function') closeCopaPopup(); } catch (err) {}
        if (dest) window.location.href = dest;
      };
      ctaOld.parentNode.replaceChild(cta, ctaOld);
    }
    setText('.copa-popup-fine', cp.fine);

    try { if (sessionStorage.getItem('copa-popup-closed')) return; } catch (e) {}
    setTimeout(function () {
      p.classList.add('is-open');
      document.body.classList.add('copa-locked');
    }, 700);
  }

  // ─── Vídeo da seção "Indique e Ganhe" (config.indique.video) ───
  // Aceita YouTube (watch/youtu.be/shorts/embed), Vimeo e arquivo de vídeo
  // (.mp4/.webm/.ogv/.mov — relativo ou absoluto). YouTube/Vimeo entram como
  // FACADE (capa + botão play; o iframe só nasce no clique) pra não custar
  // ~700KB de terceiros no load — a home é CWV-sensível.
  // posicao: 'lado'   → ocupa o lugar da ilustração (amigos → cupom)
  //          'abaixo' → faixa cheia embaixo, mantendo a ilustração
  // formato: 'horizontal' (16:9) | 'vertical' (9:16) | 'quadrado' (1:1)
  function loadIndique(ind, emp, seo) {
    var sec = document.getElementById('indique');
    if (!sec) return;
    var inner = sec.querySelector('.referral-inner');
    if (!inner) return;

    // Idempotente: limpa render anterior antes de decidir
    var prev = inner.querySelector('.referral-video');
    if (prev) prev.parentNode.removeChild(prev);
    inner.classList.remove('has-video', 'has-video-lado', 'has-video-abaixo');
    var ldAntigo = document.getElementById('schema-video-indique');
    if (ldAntigo) ldAntigo.parentNode.removeChild(ldAntigo);

    var v = ind && ind.video;
    if (!v || v.on === false || !v.url) return;

    var media = parseVideoUrl(String(v.url).trim());
    if (!media) {
      console.warn('[SiteLoader] indique.video.url não reconhecida (use YouTube, Vimeo ou .mp4):', v.url);
      return;
    }

    var pos = (v.posicao === 'abaixo') ? 'abaixo' : 'lado';
    var fmt = (v.formato === 'vertical' || v.formato === 'quadrado') ? v.formato : 'horizontal';

    var wrap = document.createElement('div');
    wrap.className = 'referral-video is-' + fmt + ' is-' + pos;

    var frame = document.createElement('div');
    frame.className = 'referral-video-frame';
    wrap.appendChild(frame);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'referral-video-play';
    btn.setAttribute('aria-label', 'Assistir ao vídeo' + (v.titulo ? ': ' + v.titulo : ''));

    var capa = v.poster || media.thumb || '';
    if (capa) {
      var img = document.createElement('img');
      img.className = 'referral-video-thumb';
      img.setAttribute('alt', '');
      img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');
      // Capa que nao existe (Shorts sem oardefault, ID errado, video privado)
      // cai pro fallback e, se ele tambem falhar, some — sobra o fundo escuro
      // com o play, em vez do icone de imagem quebrada.
      var capaFalhou = function () {
        if (!img._tentouAlt && media.thumbAlt) { img._tentouAlt = true; img.src = media.thumbAlt; return; }
        if (img.parentNode) img.parentNode.removeChild(img);
      };
      img.onerror = capaFalhou;
      // O YouTube responde 200 com um placeholder cinza 120x90 quando o ID nao
      // existe / o video e privado — trata igual a erro (senao vira um borrao).
      img.onload = function () {
        if (img.naturalWidth <= 120 && img.naturalHeight <= 90) capaFalhou();
      };
      img.setAttribute('src', capa);
      btn.appendChild(img);
    }

    var badge = document.createElement('span');
    badge.className = 'referral-video-btn';
    badge.innerHTML = '<i class="ph-fill ph-play"></i>';
    btn.appendChild(badge);

    btn.addEventListener('click', function () {
      var el;
      if (media.tipo === 'file') {
        el = document.createElement('video');
        el.className = 'referral-video-el';
        el.setAttribute('controls', '');
        el.setAttribute('playsinline', '');
        el.setAttribute('preload', 'auto');
        if (capa) el.setAttribute('poster', capa);
        el.setAttribute('src', media.src);
      } else {
        el = document.createElement('iframe');
        el.className = 'referral-video-el';
        el.setAttribute('src', media.embed);
        el.setAttribute('title', v.titulo || 'Vídeo Indique e Ganhe — MasterInfo');
        el.setAttribute('frameborder', '0');
        el.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
        el.setAttribute('allowfullscreen', '');
      }
      frame.innerHTML = '';
      frame.appendChild(el);
      if (media.tipo === 'file') { var pl = el.play(); if (pl && pl.catch) pl.catch(function () {}); }
    });

    frame.appendChild(btn);

    if (v.titulo) {
      var cap = document.createElement('span');
      cap.className = 'referral-video-cap';
      cap.textContent = v.titulo;
      wrap.appendChild(cap);
    }

    injetarSchemaVideo(v, media, emp, seo);

    var visual = inner.querySelector('.referral-visual');
    if (pos === 'lado') {
      inner.classList.add('has-video', 'has-video-lado');
      if (visual) visual.parentNode.insertBefore(wrap, visual);
      else inner.appendChild(wrap);
    } else {
      inner.classList.add('has-video', 'has-video-abaixo');
      inner.appendChild(wrap);
    }
  }

  // VideoObject do vídeo da seção — é o que habilita rich result de vídeo pra
  // ESTA página (o vídeo self-hosted conta pro domínio; YouTube/Vimeo viram
  // embedUrl). Sem uploadDate o Google descarta o rich result, então o admin
  // carimba a data ao ligar/trocar o vídeo.
  function injetarSchemaVideo(v, media, emp, seo) {
    try {
      var abs = function (u) { return u ? new URL(u, location.href).href : ''; };
      var capa = abs(v.poster || media.thumb);
      var d = {
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        'name': v.titulo || 'Indique e Ganhe — MasterInfo Internet',
        'description': v.descricao || 'Cliente MasterInfo conta como funciona o Indique e Ganhe: cada amigo indicado que fecha plano vira um mês grátis na fatura.'
      };
      if (capa) d.thumbnailUrl = [capa];
      if (v.data) d.uploadDate = v.data;
      if (v.duracao) d.duration = v.duracao;
      if (media.tipo === 'file') d.contentUrl = abs(media.src);
      else d.embedUrl = media.embed.split('?')[0];
      d.publisher = {
        '@type': 'Organization',
        'name': (emp && emp.nome) || 'MasterInfo Internet',
        'logo': { '@type': 'ImageObject', 'url': abs((seo && seo.ogImage) || 'imgs/logo.png') }
      };
      var el = document.createElement('script');
      el.type = 'application/ld+json';
      el.id = 'schema-video-indique';
      el.textContent = JSON.stringify(d, null, 2);
      document.head.appendChild(el);
    } catch (e) {
      console.warn('[SiteLoader] falha no JSON-LD do vídeo:', e);
    }
  }

  // Reconhece a URL do vídeo e devolve {tipo, embed/src, thumb}. null = não serve.
  function parseVideoUrl(url) {
    if (!url) return null;

    // Arquivo de vídeo (aceita caminho relativo do próprio site)
    if (/\.(mp4|webm|ogv|ogg|mov|m4v)(\?|#|$)/i.test(url)) {
      if (/^(https?:)?\/\//i.test(url) || url.charAt(0) === '/' || /^[\w.\-]+\//.test(url)) {
        return { tipo: 'file', src: url };
      }
      return null;
    }

    if (!/^https?:\/\//i.test(url)) return null;

    // YouTube: watch?v= | youtu.be/ | /embed/ | /shorts/ | /live/
    var yt = url.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
    if (yt) {
      var id = yt[1];
      var ehShort = /\/shorts\//i.test(url);
      return {
        tipo: 'youtube',
        embed: 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&modestbranding=1&playsinline=1',
        // Shorts: oardefault vem no formato original (vertical); demais, hqdefault
        thumb: 'https://i.ytimg.com/vi/' + id + (ehShort ? '/oardefault.jpg' : '/hqdefault.jpg'),
        thumbAlt: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'
      };
    }

    // Vimeo: vimeo.com/ID | player.vimeo.com/video/ID (thumb só via API → usa capa do admin)
    var vm = url.match(/vimeo\.com\/(?:video\/)?(\d{6,})/i);
    if (vm) {
      return {
        tipo: 'vimeo',
        embed: 'https://player.vimeo.com/video/' + vm[1] + '?autoplay=1&title=0&byline=0&portrait=0',
        thumb: ''
      };
    }

    return null;
  }

  // ─── Links de checkout declarativos (CONVENÇÃO data-plano) ───
  // REGRA ÚNICA: pra mandar QUALQUER elemento pro checkout com um plano, ponha
  //   data-plano="lite-home-office"   (aceita ID nominal OU alias legado 600/800/
  //   1000/ultra-800/ultra-1000 — o checkout.js traduz). IDs de plano (config.planos):
  //   lite-casa | lite-familia | lite-home-office | ultra-familia | ultra-home-office.
  // Liga href + clique FORÇADO (window.location.href) — imune ao smooth-scroll do
  // script.js e funciona até em <button>/<div>. Idempotente (não duplica listener).
  function wireCheckoutLinks(rootEl) {
    var root = rootEl || document;
    var els = root.querySelectorAll('[data-plano]');
    for (var i = 0; i < els.length; i++) {
      (function (el) {
        var plano = (el.getAttribute('data-plano') || '').trim();
        if (!plano) return;
        var url = 'checkout.html?plano=' + encodeURIComponent(plano);
        if (el.tagName === 'A') el.setAttribute('href', url);
        if (el._ckWired) return;
        el._ckWired = true;
        el.addEventListener('click', function (e) {
          if (e && e.preventDefault) e.preventDefault();
          window.location.href = url;
        });
      })(els[i]);
    }
  }

  // ─── Helpers ───
  function setText(sel, val) {
    var el = document.querySelector(sel);
    if (el && val != null && val !== '') el.textContent = val;
  }
  function setHTML(sel, val) {
    var el = document.querySelector(sel);
    if (el && val != null && val !== '') el.innerHTML = val;
  }
  function setHref(sel, val) {
    var el = document.querySelector(sel);
    if (el && val) el.setAttribute('href', safeHref(val));
  }
  function setMeta(sel, val, attr) {
    var el = document.querySelector(sel);
    if (el && val != null && val !== '') el.setAttribute(attr || 'content', val);
  }
  function esc(str) {
    if (str == null) return '';
    // Escapa tambem aspas: o resultado vai dentro de atributos (href, src, class, alt).
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  // Link vindo do config: so passa http(s), mailto, tel e caminho relativo/ancora.
  // Qualquer outro esquema (javascript:, data:, vbscript:) vira '#'. O navegador ignora
  // espacos e caracteres de controle antes do esquema, por isso sao removidos no teste.
  function safeHref(u) {
    if (u == null) return '';
    u = String(u);
    var m = /^([a-z][a-z0-9+.-]*):/i.exec(u.replace(/[\u0000-\u0020]/g, ''));
    if (m && !/^(https?|mailto|tel)$/i.test(m[1])) return '#';
    return u;
  }
  // Markdown mínimo para os textos livres do admin: escapa tudo e reabilita **negrito**.
  // Assim o Philipe controla a ênfase sem que o campo vire um vetor de HTML solto.
  function mdBold(str) {
    return esc(str).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }
  // Normaliza link interno de diretorio p/ terminar em "/" (evita o redirect 301
  // que o nginx faz de /familia -> /familia/). Deixa intactos: externos, ancoras (#),
  // com query (?), com extensao (.html/.php) e a raiz. Espelha o footer_href do gerador.
  function slashify(href) {
    if (!href || href.charAt(0) !== '/' || href.charAt(1) === '/') return href;
    if (/[#?]/.test(href) || /\.[a-z0-9]+$/i.test(href)) return href;
    return href.charAt(href.length - 1) === '/' ? href : href + '/';
  }
  function stripTags(html) {
    if (html == null) return '';
    var d = document.createElement('div');
    d.innerHTML = html;
    return (d.textContent || d.innerText || '').replace(/\s+/g, ' ').trim();
  }
})();
