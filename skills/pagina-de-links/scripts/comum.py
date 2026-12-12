"""Regras usadas pelos dois níveis: lê o dados.json, confere tudo, escolhe a cor do texto e prepara a imagem.

Só biblioteca padrão. Python 3.8 ou mais novo.
"""
import json
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path
from urllib.parse import urlsplit

MAX_BOTOES = 30
AVISAR_ACIMA = 600 * 1024
RECUSAR_ACIMA = 4 * 1024 * 1024
# Caracteres de controle e invisíveis, inclusive os que invertem o texto para disfarçar um link.
INVISIVEIS = re.compile("[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿]")


class ErroDados(Exception):
    """Problema nos dados da pessoa. A mensagem já é a explicação para ela."""


# ---------- Cores ----------

def cor(valor, nome):
    v = str(valor or "").strip().lower()
    if re.fullmatch(r"#?[0-9a-f]{3}", v):
        v = "#" + "".join(c * 2 for c in v.lstrip("#"))
    elif re.fullmatch(r"[0-9a-f]{6}", v):
        v = "#" + v
    if not re.fullmatch(r"#[0-9a-f]{6}", v):
        raise ErroDados(f'A cor de "{nome}" precisa ser um código como #143329. Recebi: {valor!r}.')
    return v


def luminancia(hexa):
    canais = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    r, g, b = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in canais]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contraste(a, b):
    x, y = sorted((luminancia(a), luminancia(b)), reverse=True)
    return (x + 0.05) / (y + 0.05)


def texto_sobre(hexa):
    """Preto ou branco, o que der mais leitura sobre a cor."""
    return max(("#000000", "#ffffff"), key=lambda t: contraste(hexa, t))


def paleta(cores):
    """Cores finais da página e a lista de avisos."""
    f, b, d = cores["fundo"], cores["botoes"], cores["destaque"]
    p = {
        "fundo": f, "sobre-fundo": texto_sobre(f),
        "botao": b, "sobre-botao": texto_sobre(b),
        "destaque": d, "sobre-destaque": texto_sobre(d),
    }
    avisos = []
    for nome, chave in (("fundo", "fundo"), ("botões", "botao"), ("destaque", "destaque")):
        if contraste(p[chave], p["sobre-" + chave]) < 4.5:
            avisos.append(f"A cor de {nome} ({p[chave]}) não dá leitura com texto preto nem branco. Escolha uma mais clara ou mais escura.")
    # Botão quase da cor do fundo some: ganha um contorno na cor do texto.
    p["borda-botao"] = p["sobre-fundo"] if contraste(f, b) < 1.5 else b
    p["borda-destaque"] = p["sobre-fundo"] if contraste(f, d) < 1.5 else d
    if contraste(f, b) < 1.5:
        avisos.append("A cor dos botões é quase igual à do fundo. Coloquei um contorno para eles não sumirem; uma cor mais diferente funciona melhor.")
    if contraste(f, d) < 1.5:
        avisos.append("A cor do destaque é quase igual à do fundo. Coloquei um contorno; uma cor mais diferente funciona melhor.")
    if b == d:
        avisos.append("O destaque está com a mesma cor dos botões. Ele vai se diferenciar só pelo tamanho.")
    return p, avisos


def css_das_cores(p):
    return ":root{" + "".join(f"--{k}:{v};" for k, v in p.items()) + "}"


# ---------- Textos e links ----------

def texto(valor, nome, maximo, obrigatorio=False):
    if valor is None:
        valor = ""
    if not isinstance(valor, str):
        raise ErroDados(f'"{nome}" precisa ser um texto.')
    v = re.sub(r"\s+", " ", INVISIVEIS.sub("", valor)).strip()
    if obrigatorio and not v:
        raise ErroDados(f'Falta preencher "{nome}".')
    if len(v) > maximo:
        raise ErroDados(f'"{nome}" aceita até {maximo} caracteres e tem {len(v)}.')
    return v


def link(valor, nome):
    v = texto(valor, f"link de {nome}", 2000, True)
    if " " in v or "\\" in v:
        raise ErroDados(f'O link de "{nome}" tem espaço ou barra invertida. Copie o endereço de novo.')
    try:
        u = urlsplit(v)
        dominio = u.hostname or ""
        u.port  # porta inválida dá erro aqui
    except ValueError:
        raise ErroDados(f'O link de "{nome}" não é um endereço válido.')
    esquema = u.scheme.lower()
    if esquema in ("http", "https"):
        if "." not in dominio.strip(".") or dominio.endswith("."):
            raise ErroDados(f'O link de "{nome}" está sem o domínio do site (ex.: https://www.exemplo.com.br).')
        if "@" in u.netloc:
            raise ErroDados(f'O link de "{nome}" tem usuário ou senha embutidos. Esse formato é usado em golpe e não é aceito.')
    elif esquema == "mailto":
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", u.path):
            raise ErroDados(f'O e-mail de "{nome}" precisa ficar assim: mailto:nome@exemplo.com.br')
    elif esquema == "tel":
        if not re.fullmatch(r"\+?[0-9().-]{3,25}", u.path):
            raise ErroDados(f'O telefone de "{nome}" precisa ficar assim: tel:+55 e o número com DDD, sem espaço.')
    else:
        raise ErroDados(f'O link de "{nome}" precisa começar com https://, http://, mailto: ou tel:. Recebi: {v[:60]}')
    return v


def identificador(base, padrao="botao"):
    s = unicodedata.normalize("NFD", base)
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:40].strip("-") or padrao


# ---------- Imagem ----------

def _tipo_da_imagem(b):
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if b[:3] == b"\xff\xd8\xff":
        return "jpg"
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        return "webp"
    if b[4:8] == b"ftyp" and b[8:12] in (b"heic", b"heix", b"mif1", b"hevc", b"msf1"):
        return "heic"
    return None


def _orientacao(exif):
    """Posição em que o celular tirou a foto (1 a 8), lida do EXIF."""
    try:
        t = exif[6:]
        e = "<" if t[:2] == b"II" else ">"
        ini = struct.unpack(e + "I", t[4:8])[0]
        for i in range(struct.unpack(e + "H", t[ini:ini + 2])[0]):
            p = ini + 2 + i * 12
            if struct.unpack(e + "H", t[p:p + 2])[0] == 0x0112:
                v = struct.unpack(e + "H", t[p + 8:p + 10])[0]
                return v if 1 <= v <= 8 else 1
    except (struct.error, IndexError):
        pass
    return 1


def _limpar_jpg(b):
    """Tira os dados escondidos da foto (local onde foi tirada, aparelho). Mantém só a posição."""
    saida, i, giro = bytearray(), 2, 1
    while i + 4 <= len(b) and b[i] == 0xFF:
        marca = b[i + 1]
        if marca == 0xFF:
            i += 1
            continue
        if marca == 0xDA:
            break
        tam = struct.unpack(">H", b[i + 2:i + 4])[0]
        trecho = b[i:i + 2 + tam]
        if marca == 0xE1 and trecho[4:10] == b"Exif\0\0":
            giro = _orientacao(trecho[4:])
        elif marca not in (0xE1, 0xED, 0xFE):
            saida += trecho
        i += 2 + tam
    extra = b""
    if giro != 1:
        tiff = b"MM\0*\0\0\0\x08\0\x01" + struct.pack(">HHIHH", 0x0112, 3, 1, giro, 0) + b"\0\0\0\0"
        corpo = b"Exif\0\0" + tiff
        extra = b"\xff\xe1" + struct.pack(">H", len(corpo) + 2) + corpo
    return b[:2] + extra + bytes(saida) + b[i:]


def _limpar_png(b):
    saida, i = bytearray(b[:8]), 8
    while i + 12 <= len(b):
        tam = struct.unpack(">I", b[i:i + 4])[0]
        if b[i + 4:i + 8] not in (b"eXIf", b"tEXt", b"iTXt", b"zTXt", b"tIME"):
            saida += b[i:i + 12 + tam]
        i += 12 + tam
    return bytes(saida)


def imagem(valor, pasta):
    """Devolve (extensão, conteúdo, avisos)."""
    caminho = Path(texto(valor, "imagem", 1000, True)).expanduser()
    if not caminho.is_absolute():
        caminho = pasta / caminho
    if not caminho.is_file():
        raise ErroDados(f"Não achei a imagem de perfil em {caminho}.")
    b = caminho.read_bytes()
    tipo, avisos = _tipo_da_imagem(b), []
    if tipo is None:
        raise ErroDados("A imagem de perfil precisa ser JPG, PNG ou WebP. Este arquivo não é nenhum dos três por dentro, mesmo que o nome diga que é.")
    if tipo == "heic" or len(b) > AVISAR_ACIMA:
        sips = shutil.which("sips") if sys.platform == "darwin" else None
        if sips and tipo != "webp":
            with tempfile.TemporaryDirectory() as tmp:
                formato = "png" if tipo == "png" else "jpeg"
                alvo = Path(tmp) / f"perfil.{formato}"
                r = subprocess.run([sips, "-Z", "800", "-s", "format", formato, str(caminho), "--out", str(alvo)], capture_output=True)
                if r.returncode == 0 and alvo.is_file():
                    b = alvo.read_bytes()
                    tipo = _tipo_da_imagem(b)
                    avisos.append("A foto era grande ou estava no formato do iPhone. Usei uma cópia menor; a original não mudou.")
    if tipo == "heic":
        raise ErroDados("A foto está no formato do iPhone (HEIC), que o navegador não abre. Exporte como JPG e tente de novo.")
    if len(b) > RECUSAR_ACIMA:
        raise ErroDados("A imagem de perfil passa de 4 MB. Use uma versão menor, de uns 800 pixels de lado.")
    if len(b) > AVISAR_ACIMA:
        avisos.append(f"A imagem tem {len(b) // 1024} KB e deixa a página lenta no celular. O ideal é até 600 KB.")
    if tipo == "jpg":
        b = _limpar_jpg(b)
    elif tipo == "png":
        b = _limpar_png(b)
    else:
        avisos.append("Imagem WebP entra como está: se for foto de celular, ela pode guardar o local onde foi tirada. Prefira JPG ou PNG.")
    return tipo, b, avisos


# ---------- Tudo junto ----------

def _so_campos(d, permitidos, onde):
    if not isinstance(d, dict):
        raise ErroDados(f"{onde} está no formato errado.")
    extras = sorted(set(d) - set(permitidos))
    if extras:
        raise ErroDados(f"{onde} tem campo que esta página não usa: {', '.join(extras)}. A página só mostra nome, frase, foto e links; não guarda dado de ninguém.")


def carregar(caminho):
    caminho = Path(caminho).expanduser().resolve()
    try:
        d = json.loads(caminho.read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        raise ErroDados(f"Não achei o arquivo {caminho}.")
    except (json.JSONDecodeError, UnicodeDecodeError) as e:
        raise ErroDados(f"O arquivo {caminho.name} está com erro de formato: {e}.")
    _so_campos(d, ("nome", "frase", "imagem", "cores", "botoes"), "O arquivo")
    _so_campos(d.get("cores"), ("fundo", "botoes", "destaque"), '"cores"')
    nomes = {"fundo": "fundo", "botoes": "botões", "destaque": "botão de destaque"}
    cores = {k: cor(d["cores"].get(k), n) for k, n in nomes.items()}
    lista = d.get("botoes")
    if not isinstance(lista, list) or not lista:
        raise ErroDados("Coloque pelo menos um botão.")
    if len(lista) > MAX_BOTOES:
        raise ErroDados(f"A página aceita até {MAX_BOTOES} botões. Menos botões funcionam melhor.")
    botoes = []
    for i, b in enumerate(lista, 1):
        _so_campos(b, ("titulo", "apoio", "link", "destaque"), f"O botão {i}")
        titulo = texto(b.get("titulo"), f"título do botão {i}", 80, True)
        marca = b.get("destaque", False)
        if not isinstance(marca, bool):
            raise ErroDados(f'O destaque do botão "{titulo}" precisa ser true ou false.')
        botoes.append({
            "titulo": titulo,
            "apoio": texto(b.get("apoio"), f'linha de apoio de "{titulo}"', 160),
            "link": link(b.get("link"), titulo),
            "destaque": marca,
        })
    if sum(b["destaque"] for b in botoes) > 1:
        raise ErroDados("Só um botão pode ser o destaque. Escolha o mais importante.")
    botoes.sort(key=lambda b: not b["destaque"])  # o destaque abre a lista; o resto mantém a ordem
    p, avisos = paleta(cores)
    tipo, conteudo, avisos_img = imagem(d.get("imagem"), caminho.parent)
    return {
        "nome": texto(d.get("nome"), "nome", 60, True),
        "frase": texto(d.get("frase"), "frase", 160),
        "cores": cores, "paleta": p, "botoes": botoes,
        "imagem_tipo": tipo, "imagem": conteudo,
        "avisos": avisos + avisos_img,
    }


def relatar_cores(p):
    print("Leitura do texto sobre cada cor (mínimo 4,5):")
    for nome, chave in (("fundo", "fundo"), ("botões", "botao"), ("destaque", "destaque")):
        t = p["sobre-" + chave]
        c = f"{contraste(p[chave], t):.1f}".replace(".", ",")
        print(f"  {nome:<9} {p[chave]}  texto {'preto' if t == '#000000' else 'branco'}  {c}:1")
