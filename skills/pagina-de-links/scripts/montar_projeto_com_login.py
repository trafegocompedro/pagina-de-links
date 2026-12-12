#!/usr/bin/env python3
"""Nível 2: gera a pasta do projeto com área de login a partir do mesmo dados.json. Não publica nada.

Uso: python3 montar_projeto_com_login.py dados.json pasta-do-projeto/ [--nome padaria-sol]
"""
import argparse
import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import comum  # noqa: E402

AQUI = Path(__file__).resolve().parent
MODELO = AQUI.parent / "modelo-com-login"
IGNORAR = shutil.ignore_patterns("node_modules", ".wrangler", ".DS_Store", "*.log", ".dev.vars*", ".env*")


def sql(v):
    return "'" + v.replace("'", "''") + "'"


def conteudo_inicial(d, foto):
    linhas = [
        f"  ({sql('destaque' if b['destaque'] else 'normal')}, {sql(b['titulo'])}, {sql(b['apoio'])}, {sql(b['link'])}, 1, {i * 10})"
        for i, b in enumerate(d["botoes"], 1)
    ]
    config = {
        "perfil_nome": d["nome"], "perfil_descricao": d["frase"], "foto": foto,
        "cor_fundo": d["cores"]["fundo"], "cor_botoes": d["cores"]["botoes"], "cor_destaque": d["cores"]["destaque"],
    }
    pares = [f"  ({sql(k)}, {sql(v)})" for k, v in config.items()]
    return (
        "-- Conteúdo de partida, gerado a partir do dados.json. Depois de publicado, tudo muda pelo painel.\n\n"
        "INSERT INTO botoes (tipo, titulo, apoio, url, ativo, ordem) VALUES\n" + ",\n".join(linhas) + ";\n\n"
        "INSERT INTO config (chave, valor) VALUES\n" + ",\n".join(pares) + ",\n"
        "  -- Sal aleatório: o endereço de quem tenta entrar fica guardado só como resumo, nunca legível.\n"
        "  ('sal_ip', lower(hex(randomblob(16))));\n"
    )


def main():
    a = argparse.ArgumentParser(description="Gera o projeto da página com login.")
    a.add_argument("dados")
    a.add_argument("pasta", help="pasta nova para o projeto")
    a.add_argument("--nome", help="nome do projeto, sem acento nem espaço (padrão: o nome da página)")
    o = a.parse_args()
    try:
        d = comum.carregar(o.dados)
        nome = comum.identificador(o.nome or d["nome"], "pagina")
        if not nome.endswith("-links"):
            nome = nome[:34].strip("-") + "-links"
        pasta = Path(o.pasta).expanduser().resolve()
        if pasta.exists() and (not pasta.is_dir() or any(pasta.iterdir())):
            raise comum.ErroDados(f"A pasta {pasta} já tem arquivos. Escolha uma pasta nova para não apagar nada.")
        shutil.copytree(MODELO, pasta, dirs_exist_ok=True, ignore=IGNORAR)
        for arq in ("package.json", "package-lock.json", "wrangler.toml"):
            p = pasta / arq
            p.write_text(p.read_text(encoding="utf-8").replace("__NOME_DO_PROJETO__", nome), encoding="utf-8")
        foto = f"perfil.{d['imagem_tipo']}"
        (pasta / "public" / "estatico" / foto).write_bytes(d["imagem"])
        estilo = (AQUI / "pagina.css").read_text(encoding="utf-8")
        (pasta / "src" / "estilo.ts").write_text(
            "// Visual da página pública. Texto fixo: nada do banco entra aqui.\nexport const ESTILO = `\n"
            + estilo.replace("\\", "\\\\").replace("`", "\\`").replace("${", "\\${") + "`;\n", encoding="utf-8")
        (pasta / "migrations" / "0002_conteudo_inicial.sql").write_text(conteudo_inicial(d, foto), encoding="utf-8")
        # Os testes de segurança leem daqui o que a página deve mostrar.
        resumo = {"nome": d["nome"], "foto": foto, "cores": d["cores"], "botoes": d["botoes"]}
        (pasta / "testes" / "esperado.json").write_text(json.dumps(resumo, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except comum.ErroDados as e:
        print(f"Não montei o projeto. {e}", file=sys.stderr)
        return 1
    comum.relatar_cores(d["paleta"])
    for aviso in d["avisos"]:
        print(f"AVISO: {aviso}")
    print(f"Projeto pronto: {pasta}\nNome na Cloudflare: {nome}\nNada foi publicado. Próximo passo: npm install e npm run testar, dentro da pasta.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
