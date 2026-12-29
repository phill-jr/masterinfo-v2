# MasterInfo v2 — PROJETO ATIVO do site MasterInfo ✅

Você está na pasta **certa**. Esta é a versão ATIVA / produção do site MasterInfo (masterinfointernet.com).

- Pasta: `C:\Users\Philipe Alves\Masterinfo\masterinfo-v2` · remote `github.com/phill-jr/masterinfo-v2` · branch `main`.
- `C:\Users\Philipe Alves\Masterinfo` é só a pasta-pai; o site antigo (`sitemaster`) foi removido em 15/06/2026.
- ⚠️ `Masterinfo` (este site) ≠ `SysMaster` (ERP de RH/EPI): projetos sem relação.

**As regras de trabalho (git, deploy, config, gerador, conteúdo) estão no `AGENTS.md`, importado abaixo. Valem para qualquer agente.**

@AGENTS.md

## Dev local

- `php -S localhost:8091 -t "C:\Users\Philipe Alves\Masterinfo\masterinfo-v2"`. **Não** usar `python -m http.server`: ele serve `.php` como texto e quebra o salvar do admin, a cobertura, os boletos da Marina e os formulários.
- Admin: `http://localhost:8091/admin.html` (exige login em `admin-login.html`) · site: `http://localhost:8091/index-light.html`. Ver `COMO-EDITAR.md`.

## Arquitetura (o essencial pra não errar)

- **Conteúdo é config-driven.** `admin.html` (CMS) edita o `config.json`, salvo via `api/admin-config.php` (PHP + CSRF, backup em `secrets/config.json.bak`). Depois de salvar, o admin roda `gerar_subpaginas.py` no modo `--menus`.
- **`site-loader.js`** faz `fetch('config.json')` e injeta o conteúdo nas homes em runtime, por **id** ou atributo `data-*`. ⚠️ **Regra de ouro: se o elemento no HTML não tiver o id/atributo que o `site-loader` espera, o valor do admin NÃO aparece no site.**
- Crawler de IA e de rede social não roda JS: o que precisa ser lido por eles (JSON-LD, preços, títulos) tem que estar no HTML estático.
- `index.html` = tema escuro. `index-light.html` = tema claro, é a home servida em `/`. São dois arquivos; conteúdo se replica nos dois.
- Subpáginas são geradas por `gerar_subpaginas.py`. Menus, rodapé, planos e CTAs de checkout sincronizam do config (`--menus`, padrão). Textos de blog, pilares e bairros vêm de `conteudo_blog.py` (`--content`). Nunca `--full`.
- Links de checkout: `data-plano="<id>"` ou `href="checkout.html?plano=<id>"`. Nunca `#...` em CTA de checkout.
- `api/form-submit.php`, `api/checkout.php`, `api/admin/bitrix-*.php`, `secrets/bitrix-mapping.json` = captação de lead (Bitrix24). O mapping não é versionado nem deployado: edita-se pelo admin de produção.
- `/promo/<slug>/` = landings de campanha em PHP server-side (criadas pelo admin de produção).

## ⚠️ Tema claro — armadilha de cor (a "faixa branca", 15/06/2026)

Antes de mexer na **cor de fundo das seções** do `index-light.html`, leia o bloco de aviso no **topo do `styles-light.css`**. Resumo:
- O light **inverte** os neutros (`--black:#ffffff`, `--bg-base`→#fff). Qualquer regra herdada do `styles.css` (tema dark) com `#fff`/`var(--black)`/`var(--bg-base)` de **fundo** vira BRANCO sólido no claro.
- A **"faixa branca"** entre os cards de plano e a Cobertura era o pseudo `.plans-light::after` virando `#fff→#fff`. Já está `display:none` no fim do `styles-light.css` — **não reative**.
- **Sempre** testar cor em `localhost:8091` e verificar **no DOM** (`getComputedStyle(el,'::after').display`), nunca em screenshot do Chrome MCP: ele tem o scroll travado sob `body{zoom}` e renderiza fixo em 1536px. Para celular, usar puppeteer em `temporarios/pptr/`.

Histórico e detalhes mais finos ficam na memória do projeto (`v2-arquitetura`, `v2-deploy`, `faixa-branca-licao`, `config-producao-edicao-direta`).
