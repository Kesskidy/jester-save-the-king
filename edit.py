s=open('index.html',encoding='utf-8').read()
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a)
    s=s.replace(a,b)
r("la chronologie réelle du crime et les corrections","les déclencheurs et animations de chaque salle, la répartition Web et Mul, la chronologie réelle du crime et les corrections")
r("<h1>Chaque objet trouvé doit servir plus loin</h1>","<h1>Chaque objet sert une seule fois, plus loin</h1>")
r("C'est la règle qui rend l'histoire logique : aucune salle ne s'ouvre par hasard et aucun indice ne reste inutile.","C'est la consigne du projet et ce qui rend l'histoire logique : un objet utilisé disparaît de l'inventaire, et aucun ne reste inutile.")
r("['Flacon vide',1,4,7]","['Flacon vide',1,4]")
r("['Livre de comptes',5,6,7]","['Livre de comptes',5,6]")
r("['Ordre de réquisition',6,7]]","['Ordre de réquisition',6,7],['Second flacon*',6,7],[\"Décret d'audit*\",6,7]]")
r("puis lui montrer le flacon.","puis lui donner le flacon, qu'il garde.")
r("Croiser la date de l'audit et les écarts du livre de comptes pour ouvrir le coffret.","Repérer les écarts d'or dans le livre de comptes : ils donnent le code du coffret. Le livre reste sur le bureau.")
r("Ordre de réquisition falsifié. Sceau doré. Second flacon.","Décret d'audit, posé sur le bureau. Dans le coffret : ordre de réquisition falsifié et second flacon.")
r("Le sceau est celui de l'ordre d'arrestation.","Le sceau du Chambellan, posé là, est celui de l'ordre d'arrestation.")
r("['Avec quoi ?','Le flacon volé',\"Même poinçon que le second flacon, trouvé dans le coffret.\"]","['Avec quoi ?','Le second flacon',\"C'est la belladone volée à l'Apothicaire, trouvée dans le coffret du Chambellan.\"]")
r("['Pourquoi ?','Le livre de comptes',\"Il vole le trésor et l'audit est demain.\"]","['Pourquoi ?',\"Le décret d'audit\",\"Ses comptes sont vérifiés demain, sauf si le Roi meurt.\"]")
r("rows('fix',['','Problème','Correction'],[","rows('fix',['','Problème','Correction'],[\n['Usage unique',\"Le flacon et le livre de comptes servaient en route, puis encore au final. La consigne l'interdit.\",\"Le premier flacon reste chez l'Apothicaire et le livre au cabinet. Au final, le second flacon et le décret d'audit les remplacent.\"],")
r('''<section class="band"><div class="in">
<h2>Cinq suspects''','''<section class="band"><div class="in">
<h2>Un geste différent dans chaque salle</h2>
<p>Le Web est noté sur l'originalité des déclencheurs, le Mul sur le graphisme et les animations. Chaque effet raconte donc quelque chose.</p>
<table class="stack"><thead><tr><th>Salle</th><th>Déclencheur (Web)</th><th>Animation et son (Mul)</th><th>Ce que ça raconte</th></tr></thead><tbody id="trig"></tbody></table>
</div></section>

<section><div class="in">
<h2>Ce que le site doit gérer</h2>
<dl id="site"></dl>
</div></section>

<section class="band"><div class="in">
<h2>Cinq suspects''')
# garder l'alternance des fonds après l'ajout de deux sections
r("rows('sus',",'''rows('trig',['','Déclencheur','Animation et son','Ce que ça raconte'],[
['1. Office',"Glisser la tige sur le crochet, puis tirer la clé sous la porte.","Bougie qui vacille, clé qui racle la pierre, lumière du couloir qui entre.","Le Bouffon est seul et enfermé."],
['2. Cuisine',"Maintenir le clic pour rester caché, relâcher pour fouiller quand le chef a le dos tourné.","Vapeur, casseroles, cri du chef juste avant qu'il se retourne.","Il n'a rien à faire là."],
['3. Armes',"Faire tourner les boucliers en les saisissant, comme des cadrans.","Choc métallique à chaque cran, reflets, serrure qui cède.","Le rang des seigneurs est la clé."],
['4. Prison',"Poser le chapeau sur le crâne, puis l'agiter comme une marionnette.","Mâchoire qui claque, rire de l'Apothicaire qui monte, vers qui s'écrivent à la plume.","Le Bouffon gagne par son métier."],
['5. Couloirs',"Éclairer les portraits avec une torche qui suit le curseur, puis tourner la manivelle en cercle.","Yeux qui brillent dans le noir, engrenages, mur qui pivote.","Le château cache des secrets."],
['6. Cabinet',"Feuilleter le livre, puis écarter la tenture pour regarder par la porte.","Poudre d'or qui tombe des pages, silhouette qui s'éloigne, pas étouffés.","Le coupable est tout près."],
['7. Banquet',"Cliquer quand le Roi lève sa coupe, puis glisser chaque preuve vers lui.","Ralenti, pirouette, vin qui se répand, silence, puis la foule.","Tout se joue maintenant."]]);
$('site').innerHTML=[
['Première page',"L'office, avec le rat, le flacon et un court texte : le Roi sera empoisonné au premier toast, il reste 10 minutes."],
['Inventaire',"Un objet quitte l'inventaire dès qu'il a servi. Les décors (crâne, chapeau, boucliers) restent dans leur salle et ne servent qu'une fois."],
['Retour en arrière',"Une petite carte permet de revenir dans toute salle déjà ouverte. Entrer au banquet est définitif, et on ne peut y entrer qu'avec les quatre preuves."],
['Chrono',"Il continue pendant les changements de salle. Le plus simple est une seule page HTML, avec une section par salle : chrono, inventaire et musique ne sont jamais coupés."],
['Équipe Web, 2 personnes',"Personne A : inventaire, chrono, carte, salles 1 à 3. Personne B : salles 4 à 7. Anime.js suffit pour les animations."],
['Équipe Mul, 3 ou 4 personnes',"Un décor par salle avec les objets détachés sur fond transparent, les personnages, les sons. À livrer en premier : l'office complet, pour fixer le style."]].map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('');
rows('sus',''')
open('index.html','w',encoding='utf-8',newline='\n').write(s)
import re
c=re.search(r'const chain=(.*);',s)[1]
assert len(re.findall(r',\d+,\d+\]',c))==12 and not re.search(r'\d,\d,\d',c); print('12 objets, un seul usage chacun')
