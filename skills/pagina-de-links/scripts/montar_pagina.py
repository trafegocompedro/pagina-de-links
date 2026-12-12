#!/usr/bin/env python3
"""Nível 1: monta a página de links num arquivo só (index.html), sem conta, sem servidor e sem internet.

Uso: python3 montar_pagina.py dados.json saida/
"""
import argparse
import base64
import os
import sys
from html import escape
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import comum  # noqa: E402

MARCA = '<meta name="generator" content="pagina-de-links">'
SETA = ('<svg class="seta" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" '
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M13.5 5.5 20 12l-6.5 6.5"/></svg>')


def item(b):
    nova_aba = ' target="_blank" rel="noopener noreferrer"' if b["link"].lower().startswith("http") else ""
    apoio = f'<span class="apoio">{escape(b["apoio"])}</span>' if b["apoio"] else ""
    classe = ' class="destaque"' if b["destaque"] else ""
    return (f'      <li{classe}><a href="{escape(b["link"])}"{nova_aba}><span class="texto">'
            f'<span class="titulo">{escape(b["titulo"])}</span>{apoio}</span>{SETA}</a></li>')


def pagina(d):
    css = (Path(__file__).resolve().parent / "pagina.css").read_text(encoding="utf-8")
    mime = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}[d["imagem_tipo"]]
    foto = f"data:{mime};base64,{base64.b64encode(d['imagem']).decode()}"
    nome, frase = escape(d["nome"]), escape(d["frase"])
    descricao = f"{nome}. {frase}" if frase else f"Links de {nome}"
    itens = "\n".join(item(b) for b in d["botoes"])
    return f"""<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="strict-origin-when-cross-origin">
{MARCA}
<title>{nome} | Links</title>
<meta name="description" content="{descricao}">
<meta name="theme-color" content="{d['paleta']['fundo']}">
<meta property="og:title" content="{nome}">
<meta property="og:description" content="{descricao}">
<link rel="icon" href="data:,">
<style>
{comum.css_das_cores(d['paleta'])}
{css}</style>
</head>
<body>
<main>
  <header class="perfil">
    <img src="{foto}" width="120" height="120" alt="Imagem de perfil de {nome}">
    <h1>{nome}</h1>{f'''
    <p class="frase">{frase}</p>''' if frase else ''}
  </header>
  <nav aria-label="Links">
    <ul class="links">
{itens}
    </ul>
  </nav>
</main>
</body>
</html>
"""


def main():
    a = argparse.ArgumentParser(description="Monta a página de links num index.html único.")
    a.add_argument("dados", help="arquivo dados.json")
    a.add_argument("saida", help="pasta onde o index.html vai ficar")
    o = a.parse_args()
    try:
        d = comum.carregar(o.dados)
        pasta = Path(o.saida).expanduser().resolve()
        alvo = pasta / "index.html"
        if alvo.exists() and MARCA not in alvo.read_text(encoding="utf-8", errors="replace"):
            raise comum.ErroDados(f"Já existe outro site em {alvo}. Escolha uma pasta nova para não apagar nada.")
        pasta.mkdir(parents=True, exist_ok=True)
        temporario = pasta / ".index.html.novo"
        temporario.write_text(pagina(d), encoding="utf-8")
        os.replace(temporario, alvo)
    except comum.ErroDados as e:
        print(f"Não montei a página. {e}", file=sys.stderr)
        return 1
    comum.relatar_cores(d["paleta"])
    for aviso in d["avisos"]:
        print(f"AVISO: {aviso}")
    print(f"Página pronta: {alvo} ({alvo.stat().st_size // 1024} KB, {len(d['botoes'])} botões)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
