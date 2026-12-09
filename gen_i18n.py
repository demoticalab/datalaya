import re,json
exec(open('tr1.py').read());exec(open('tr2.py').read());exec(open('tr3.py').read());exec(open('tr4.py').read());exec(open('tr5.py').read());exec(open('tr6.py').read());exec(open('tr7.py').read());exec(open('tr8.py').read());exec(open('tr9.py').read());exec(open('tr10.py').read());exec(open('tr11.py').read())
def norm(s): return re.sub(r'\s+',' ',re.sub(r'\d+(?:[.,]\d+)?','{n}',s)).strip()
# prefix rules keep the remainder (column names, labels)
PRE=[("Affect plane — ","Plano afectivo — "),("Affect ↔ ","Afecto ↔ "),("Cross-correlation — ","Correlación cruzada — "),
("Distinctive language — ","Lenguaje distintivo — "),("Distribution — ","Distribución — "),("Dominant emotion by group","Emoción dominante por grupo"),
("Drivers of ","Determinantes de "),("Summary statistics — ","Estadísticos descriptivos — "),("Top emojis — ","Emojis principales — "),
("What distinguishes high vs low ","Qué distingue valores altos y bajos de "),("Topic × platform: ","Tema × plataforma: "),
("Platform means with and without topic-mix adjustment — ","Medias por plataforma con y sin ajuste por mezcla de temas — "),
("Posts in ","Posts en "),("Time series — ","Serie temporal — "),("Correlations — ","Correlaciones — "),("Heatmap — ","Mapa de calor — "),
("Interaction mix — ","Composición de la interacción — "),(" (log-log)"," (log-log)"),("messages carrying each","mensajes que llevan cada uno"),("total reactions","reacciones totales"),
(" vs "," vs "),]
PRE=[(norm(a),b) for a,b in PRE if not a.startswith(' ')]
EX={};LONG=[]
for k,v in TR+TR2+TR3+TR4+TR5+TR6+TR7+TR8+TR9+TR10+TR11:
    k=norm(k);EX[k]=v
    if len(k)>=12 and k not in [x[0] for x in LONG]: LONG.append((k,v))
LONG.sort(key=lambda x:-len(x[0]))
RX=[["^Top (\\d+) — rows by ","Top $1 — filas por "],["^Top (\\d+) — posts by ","Top $1 — posts por "],["^Top (\\d+) — ","Top $1 — "],["^What predicts (.+)\\?$","¿Qué predice $1?"],["^series: (.+) per (hour|day|week|month|quarter|year)$","serie: $1 por $2"],["^“(.+)” is an exact combination of the other predictors \\(collinear\\) — remove it or one of its components$","“$1” es combinación exacta de los demás predictores (colineal) — elimínala o elimina uno de sus componentes"],["^(.+) (?:are|is) constant in the complete-case rows\\. Pick at least one predictor that varies\\.$","$1: constante(s) en las filas completas. Elige al menos un predictor que varíe."],["^Excluded as constant in the complete-case rows \\(no information here\\): (.+)\\.$","Excluido por ser constante en las filas completas (sin información aquí): $1."],["^Network — (.+)$","Red — $1"],["^No edges with weight ≥ (\\d+)\\. Lower “min edge weight”\\.$","No hay aristas con peso ≥ $1. Baja «peso mínimo de arista»."]]
js="const I18N={rx:%s,ex:%s,long:%s,pre:%s};"%(json.dumps(RX,ensure_ascii=False),json.dumps(EX,ensure_ascii=False),json.dumps(LONG,ensure_ascii=False),json.dumps(PRE,ensure_ascii=False))
open('i18n_data.js','w').write(js);print(len(EX),len(LONG),len(js))
