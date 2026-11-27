"""Converte os retratos escolhidos do catálogo em WebP 512x512 dentro de public/avatares.

Os retratos foram gerados no Stable Diffusion local com tags no estilo Danbooru, receita da skill
criar-imagem: os 8 primeiros no Illustrious XL (1.3.0), os 6 da 3.0.0 no Animagine XL 4.0
(23/11/2026, a pedido dele), em retrato do peito para cima, traço limpo, cor chapada e fundo
simples do cenário. Este script só recorta o centro, reduz e grava; refazer um retrato é gerar de
novo, trocar o arquivo escolhido aqui e rodar de novo. Os arquivos que não estiverem na pasta
passada são pulados (cada leva de retratos ficou numa pasta diferente).

Uso: python ferramentas/avatares.py <pasta com as tentativas>
"""

import sys
from pathlib import Path

from PIL import Image

# chave do catálogo -> arquivo escolhido (dentro de <pasta>/<personagem>/)
ESCOLHIDOS = {
    "nerys-vael": "nerys/nerysc_143952_580057110.png",
    "elowen-marsh": "elowen/elowen2_145127_52442504.png",
    "tamsin-corvelle": "tamsin/tamsin_144335_3833901931.png",
    "soren-hallvard": "soren/soren_144429_2522553748.png",
    "sorcha-reeve": "sorcha/sorcha_144613_1993679233.png",
    "kestrel-oduya": "kes/kes_144655_1165824899.png",
    "marit-lindqvist": "marit/marit_144757_336404463.png",
    "emrys-calloway": "emrys/emrys2_145154_3295743934.png",
    # 3.0.0, gerados em 23/11/2026 (Animagine XL 4.0, receita cheia, sementes no nome)
    "caspian-rook": "caspian/caspian2_133248_3436610540.png",
    "vesna-korhal": "vesna/vesna2_133507_1231803270.png",
    "ansel-thorne": "ansel/ansel_133428_27962419.png",
    "ilse-varga": "ilse/ilse_133547_1011156339.png",
    "lucan-ferrow": "lucan/lucan_133606_3832307168.png",
    "ondine-halloway": "ondine/ondine_133634_1933658824.png",
}

LADO = 512


def main() -> None:
    origem = Path(sys.argv[1])
    destino = Path(__file__).resolve().parent.parent / "public" / "avatares"
    destino.mkdir(parents=True, exist_ok=True)
    for chave, arquivo in ESCOLHIDOS.items():
        if not (origem / arquivo).exists():
            print(f"{chave}: não está em {origem}, pulando")
            continue
        img = Image.open(origem / arquivo).convert("RGB")
        lado = min(img.size)
        esq, topo = (img.width - lado) // 2, (img.height - lado) // 2
        img = img.crop((esq, topo, esq + lado, topo + lado)).resize((LADO, LADO), Image.LANCZOS)
        saida = destino / f"{chave}.webp"
        img.save(saida, "WEBP", quality=88, method=6)
        print(f"{saida.name}: {saida.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
