"""Desenha os ícones do app (anel de status coral com o ponto verde) em public/icones.

O desenho é o elemento do projeto: o anel do avatar com o ponto de "online". Sem letras.
Uso: python ferramentas/gerar_icones.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

FUNDO = (18, 13, 17, 255)  # #120D11
CORAL = (255, 138, 91, 255)  # #FF8A5B
VERDE = (127, 209, 166, 255)  # #7FD1A6
MIOLO = (38, 28, 36, 255)  # #261C24

SAIDA = Path(__file__).resolve().parent.parent / "public" / "icones"
SUPER = 4  # desenha em 4x e reduz, para a borda sair suave


def desenhar(tamanho: int, margem: float, cantos: float) -> Image.Image:
    """margem e cantos em fração do lado: margem maior deixa o desenho mais solto (ícone maskable)."""
    n = tamanho * SUPER
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, n - 1, n - 1), radius=int(n * cantos), fill=FUNDO)

    caixa = (n * margem, n * margem, n * (1 - margem), n * (1 - margem))
    lado = caixa[2] - caixa[0]
    espessura = lado * 0.1
    d.ellipse(caixa, fill=MIOLO)
    d.ellipse(caixa, outline=CORAL, width=int(espessura))

    # O ponto de status, no canto de baixo à direita do anel, com uma borda da cor do fundo.
    cx = caixa[0] + lado * 0.5 + lado * 0.5 * 0.7071
    cy = caixa[1] + lado * 0.5 + lado * 0.5 * 0.7071
    r = lado * 0.14
    d.ellipse((cx - r - espessura * 0.55, cy - r - espessura * 0.55, cx + r + espessura * 0.55, cy + r + espessura * 0.55), fill=FUNDO)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=VERDE)
    return img.resize((tamanho, tamanho), Image.LANCZOS)


def main() -> None:
    SAIDA.mkdir(parents=True, exist_ok=True)
    # Ícones comuns: cantos arredondados e o desenho grande.
    for lado in (192, 512):
        desenhar(lado, 0.2, 0.22).save(SAIDA / f"icone-{lado}.png")
    # Maskable: o sistema recorta a forma que quiser, então o desenho fica no miolo seguro (80%).
    desenhar(512, 0.29, 0.0).save(SAIDA / "icone-maskable-512.png")
    # iOS: o sistema arredonda sozinho, então o fundo vai cheio, sem canto.
    desenhar(180, 0.22, 0.0).convert("RGB").save(SAIDA / "apple-touch-icon.png")
    print("ícones gerados em", SAIDA)


if __name__ == "__main__":
    main()
