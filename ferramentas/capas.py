"""Capas das cenas padrão (8.1.0): gera no Stable Diffusion local e converte as escolhidas.

Mesmo caminho e mesmo estilo dos retratos do catálogo (ferramentas/avatares.py): Animagine XL 4.0 no
ComfyUI, tags no estilo Danbooru, traço limpo e cor chapada. A capa é só o cenário, sem gente: quem
joga escolhe os personagens, e a capa vira o fundo borrado e escurecido da conversa.

Gerar (usa a skill criar-imagem, que confere antes se o PC está livre; uma sessão de 5 min por capa):
    python ferramentas/capas.py gerar <pasta das tentativas> [chave ...]
Converter as escolhidas em public/capas/<chave>.webp (1280 x 720):
    python ferramentas/capas.py converter <pasta das tentativas>
"""

import os
import subprocess
import sys
from pathlib import Path

from PIL import Image

SD = Path(os.environ["USERPROFILE"]) / ".claude" / "skills" / "criar-imagem" / "sd.py"
BASE = "no humans, scenery, detailed background, cinematic lighting, wide shot"

PROMPTS = {
    "depois-que-o-cafe-fecha": "cozy small cafe interior at night, closed sign on glass door, heavy rain on window, warm dim lamps, two chairs by the counter, two coffee cups, steam",
    "elevador-parado": "cramped elevator interior, view from inside the elevator car, closed brushed steel doors, button panel with glowing numbers on the side wall, handrail, flickering ceiling light, emergency light, small enclosed space, tense mood",
    "o-namoro-de-mentira": "elegant family house dining room at night, long table set for a birthday dinner, birthday cake, candles, wine glasses, front door slightly open in background",
    "a-luz-do-farol": "lighthouse on a rocky island during a storm, night, light off, huge waves crashing, lightning, a small lantern glowing among the rocks, ship lights far at sea",
    "o-cofre-do-baile": "grand palace library at night, ornate safe hidden behind bookshelf, chandelier light from ballroom through doorway, clock showing almost midnight, luxury",
    "cheguei-cedo-demais": "living room being decorated for a surprise party, half inflated balloons, unfinished cake without frosting, party banner, ribbons on the floor, late afternoon sunlight",
    "a-carta-antiga": "dusty attic, old open wooden trunk, sealed old letter with wax seal on top, light rays through small window, floating dust, cloudy afternoon",
    "tempestade-na-estalagem": "mountain inn at night during a blizzard, warm windows, snow covered road, footprints in the snow leading away from the back door, pine trees, fantasy",
    "duelo-ao-amanhecer": "fencing club courtyard at dawn, fog, two fencing sabers crossed on a stone bench, sunrise light, stone arches, cold morning",
    "primeira-noite-na-republica": "shared student house at night, entrance hall with suitcases by the door, string lights, mismatched furniture, posters on walls, warm night",
    "baile-de-mascaras": "palace ballroom masquerade at night, silver masquerade mask on a balcony railing, chandeliers, open doors to a moonlit garden, summer night",
    "naufragio-em-kerys": "shipwreck near an uncharted tropical island at dusk, broken mast in the surf, rough sea, wooden debris on the beach, a lantern glowing on the sand, mysterious island",
    "a-noite-da-lua-cheia": "huge full moon over a tropical island at night, low tide revealing ancient underwater ruins, stone pillars, glowing tide pools, clear sky, mystical",
    "prazo-as-seis-da-manha": "advertising agency office late at night, empty desks, two computer monitors glowing, coffee cups, crumpled papers, jammed printer, city lights through windows",
    "o-presente": "small wrapped gift box with ribbon on a bench in a city square, autumn evening, warm streetlights, fallen leaves",
    "verdade-ou-desafio": "living room after a party, late night, empty bottle lying on the floor in the middle of cushions, dim warm lights, confetti, cups on the table",
    "apagao-no-calor": "rooftop terrace of an apartment building at night during a blackout, whole city dark, one candle burning, two water bottles with condensation, stars, hot summer night",
    "interrogatorio": "police interrogation room without windows, metal table, two chairs, single hanging lamp, a gold pocket watch in an evidence bag on the table, grey morning",
    "a-coisa-debaixo-da-ponte": "old arched stone bridge seen from the river bank at night, dark river below, thick fog over the water, flashlight beam pointing under the bridge arch, glowing eyes in the shadow under the arch, eerie, horror atmosphere, outdoors",
    "vespera-da-coroacao": "fantasy capital city streets at night, cold starry sky, castle on a hill in background, lanterns, a crown resting on a windowsill, festive banners for a coronation",
    # 9.0.0: as 12 do modo +18 (aprovadas em 13/12/2026). Só o lugar e o clima, sem gente e sem nada sugestivo.
    "adulto-apagao-no-predio": "apartment living room at night during a blackout, many lit candles, open bottle of red wine and two glasses on a coffee table, city outside the window completely dark, warm candlelight, hot summer night",
    "adulto-ultima-sessao-do-dia": "calm massage studio at night, massage table with folded white towels, warm dim lamps, candles, small plants, essential oil bottles on a wooden shelf, closed blinds",
    "adulto-depois-do-expediente": "executive office on the top floor at night, large desk, leather chair, glass wall with city lights, closed door, desk lamp on, papers, empty open plan office behind the glass",
    "adulto-uma-cama-so": "hotel room at night, one double bed, two suitcases by the door, rain on the window, city lights outside, bedside lamp, neckties and a blazer on a chair",
    "adulto-a-aposta": "cozy living room at night, wall clock showing nine thirty, two glasses on a table, a handwritten note that says bet, sofa with cushions, warm lamp light",
    "adulto-ex-na-porta": "apartment front door seen from inside at night, door slightly open, light from the hallway, drizzle reflected on the floor, a jacket hanging on a hook, dim moody light",
    "adulto-aula-de-danca": "empty dance studio at night, wooden floor, wall of mirrors, ballet barre, warm spotlight, a small speaker on the floor, city lights through tall windows",
    "adulto-ensaio-fora-do-roteiro": "photography studio at night, softbox lights, camera on a tripod, a camera lying on a table, backdrop paper, warm light, empty studio",
    "adulto-pacto-de-uma-noite": "living room at night, sofa with a blanket and popcorn bowl, television showing a paused movie, rain on the window, dim warm light, two mugs",
    "adulto-casa-de-praia": "beach house wooden veranda at night, empty bottle lying on the floor, string lights, ocean and moon in background, cushions, glasses on a small table, warm breeze",
    "adulto-festa-a-fantasia": "upstairs bedroom of a mansion during a masquerade party at night, two masquerade masks on a velvet armchair, candles, music and light from the open door, ornate wallpaper",
    "adulto-uma-barraca-so": "single camping tent in a forest clearing during a thunderstorm at night, warm light glowing inside the tent, rain, two collapsed tents nearby, mud, lightning",
}

# chave -> arquivo escolhido (dentro de <pasta>/<chave>/)
# gerados em 12/12/2026 (Animagine XL 4.0, receita cheia, semente no nome); o elevador e a ponte na segunda leva
ESCOLHIDOS: dict[str, str] = {
    "a-carta-antiga": "a-carta-antiga/a-carta-antiga_152221_1260681765.png",
    "a-coisa-debaixo-da-ponte": "a-coisa-debaixo-da-ponte/a-coisa-debaixo-da-ponte_152709_4040940295.png",
    "a-luz-do-farol": "a-luz-do-farol/a-luz-do-farol_152132_1379242789.png",
    "a-noite-da-lua-cheia": "a-noite-da-lua-cheia/a-noite-da-lua-cheia_152408_1594095677.png",
    "apagao-no-calor": "apagao-no-calor/apagao-no-calor_152521_2670664975.png",
    "baile-de-mascaras": "baile-de-mascaras/baile-de-mascaras_152334_931740812.png",
    "cheguei-cedo-demais": "cheguei-cedo-demais/cheguei-cedo-demais_152212_3932163071.png",
    "depois-que-o-cafe-fecha": "depois-que-o-cafe-fecha/depois-que-o-cafe-fecha_152050_1567510778.png",
    "duelo-ao-amanhecer": "duelo-ao-amanhecer/duelo-ao-amanhecer_152253_1144837703.png",
    "elevador-parado": "elevador-parado/elevador-parado_152653_1680068702.png",
    "interrogatorio": "interrogatorio/interrogatorio_152529_4170554427.png",
    "naufragio-em-kerys": "naufragio-em-kerys/naufragio-em-kerys_152350_1711867310.png",
    "o-cofre-do-baile": "o-cofre-do-baile/o-cofre-do-baile_152156_3972450763.png",
    "o-namoro-de-mentira": "o-namoro-de-mentira/o-namoro-de-mentira_152124_1924606927.png",
    "o-presente": "o-presente/o-presente_152448_3256993080.png",
    "prazo-as-seis-da-manha": "prazo-as-seis-da-manha/prazo-as-seis-da-manha_152432_1655036573.png",
    "primeira-noite-na-republica": "primeira-noite-na-republica/primeira-noite-na-republica_152310_4191909195.png",
    "tempestade-na-estalagem": "tempestade-na-estalagem/tempestade-na-estalagem_152237_335597836.png",
    "verdade-ou-desafio": "verdade-ou-desafio/verdade-ou-desafio_152505_3123053730.png",
    "vespera-da-coroacao": "vespera-da-coroacao/vespera-da-coroacao_152609_4102804324.png",
    # 9.0.0: as 12 do modo +18, geradas em 13/12/2026 (Animagine XL 4.0, receita cheia, semente no nome)
    "adulto-a-aposta": "adulto-a-aposta/adulto-a-aposta_174337_382208082.png",
    "adulto-apagao-no-predio": "adulto-apagao-no-predio/adulto-apagao-no-predio_174222_63940256.png",
    "adulto-aula-de-danca": "adulto-aula-de-danca/adulto-aula-de-danca_174413_3660466193.png",
    "adulto-casa-de-praia": "adulto-casa-de-praia/adulto-casa-de-praia_174459_1763459739.png",
    "adulto-depois-do-expediente": "adulto-depois-do-expediente/adulto-depois-do-expediente_174300_1577746585.png",
    "adulto-ensaio-fora-do-roteiro": "adulto-ensaio-fora-do-roteiro/adulto-ensaio-fora-do-roteiro_174423_1922319478.png",
    "adulto-ex-na-porta": "adulto-ex-na-porta/adulto-ex-na-porta_174355_1262772399.png",
    "adulto-festa-a-fantasia": "adulto-festa-a-fantasia/adulto-festa-a-fantasia_174518_298902516.png",
    "adulto-pacto-de-uma-noite": "adulto-pacto-de-uma-noite/adulto-pacto-de-uma-noite_174441_1059904487.png",
    "adulto-ultima-sessao-do-dia": "adulto-ultima-sessao-do-dia/adulto-ultima-sessao-do-dia_174242_1446355943.png",
    "adulto-uma-barraca-so": "adulto-uma-barraca-so/adulto-uma-barraca-so_174545_2753544838.png",
    "adulto-uma-cama-so": "adulto-uma-cama-so/adulto-uma-cama-so_174318_2977254244.png",
}

LARGURA, ALTURA = 1280, 720


def gerar(pasta: Path, chaves: list[str]) -> None:
    # --ignorar-pc passa adiante só quando ele mandou gerar com o PC "ocupado" (como o launcher da Epic aberto).
    extra = [a for a in chaves if a == "--ignorar-pc"]
    chaves = [a for a in chaves if a != "--ignorar-pc"]
    for chave in chaves or list(PROMPTS):
        subprocess.run([sys.executable, str(SD), "sessao", "--nova"], check=True)
        r = subprocess.run(
            [sys.executable, str(SD), "gerar", f"{PROMPTS[chave]}, {BASE}", "--modelo", "animagine",
             "--formato", "16:9", "--n", "2", "--saida", str(pasta / chave), "--prefixo", chave, *extra],
        )
        if r.returncode != 0:
            print(f"{chave}: o gerador parou (código {r.returncode})")
            sys.exit(r.returncode)


def converter(pasta: Path) -> None:
    destino = Path(__file__).resolve().parent.parent / "public" / "capas"
    destino.mkdir(parents=True, exist_ok=True)
    for chave, arquivo in ESCOLHIDOS.items():
        if not (pasta / arquivo).exists():
            print(f"{chave}: não está em {pasta}, pulando")
            continue
        img = Image.open(pasta / arquivo).convert("RGB")
        alvo = LARGURA / ALTURA
        if img.width / img.height > alvo:
            w = round(img.height * alvo)
            img = img.crop(((img.width - w) // 2, 0, (img.width - w) // 2 + w, img.height))
        else:
            h = round(img.width / alvo)
            img = img.crop((0, (img.height - h) // 2, img.width, (img.height - h) // 2 + h))
        img = img.resize((LARGURA, ALTURA), Image.LANCZOS)
        saida = destino / f"{chave}.webp"
        img.save(saida, "WEBP", quality=82, method=6)
        print(f"{saida.name}: {saida.stat().st_size // 1024} KB")


if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] not in ("gerar", "converter"):
        print(__doc__)
        sys.exit(1)
    if sys.argv[1] == "gerar":
        gerar(Path(sys.argv[2]), sys.argv[3:])
    else:
        converter(Path(sys.argv[2]))
