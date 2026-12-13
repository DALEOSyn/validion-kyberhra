# Hra „Validko · internetové prípady“: údaje v skratke pre zodpovednú osobu školy

> **Návrh bez právnej kontroly.** Tento list pripravil vývojový tím bez právnika. VALIDION ho dá skontrolovať pred
> vydaním verzie 1.0. Hodnoty doplnil Roman 30. 11. 2026. Znenie pre verejnosť je v hre:
> „O hre“ → „Zásady ochrany súkromia“ (`content/legal.yaml`). Pri zmene upravte oba texty.

Stav k 13. decembru 2026, verzia 0.3.0 (školská verzia ešte nie je spustená).

## Prevádzkovateľ

DALEO Synergy s. r. o., IČO 48209040, Galvaniho 15/A, 821 04 Bratislava-Ružinov, zapísaná v Obchodnom registri Mestského súdu Bratislava III, oddiel Sro, vložka č. 105006/B. Spoločnosť prevádzkuje značku VALIDION, kým VALIDION nebude zapísaný v obchodnom registri.
Kontakt vo veciach ochrany osobných údajov: DPO@daleosynergy.eu.

## Čo hra o dieťati spracúva

| Otázka | Odpoveď |
| --- | --- |
| Účet, prihlásenie, meno, trieda, škola | Nie. Hra sa na nič z toho nepýta. Školská verzia sa na zariadení pýta na prístupový kód školy; kód nie je osobný a neukladá sa. |
| Analytika, reklama, sledovanie | Nie. Stránka má prísnu politiku obsahu (CSP), ktorá povolí spojenie len s vlastnou adresou hry, prípadne so serverom pre pripomienky. |
| Cookies, adresa pre domácnosti | Nie. |
| Cookies, školská verzia (adresa pre školy s licenciou) | Jeden nevyhnutný súbor cookie `vk_skola`: označenie licencie, dátum jej konca a kontrolný podpis (HMAC). Bez osobných údajov. Platí do konca licencie; vymaže ho vymazanie údajov stránky (Roman, 2026-12-13). |
| Postup v hre | Hviezdy, uzavreté prípady a diely, posledná trasa, tapeta telefónu a nastavenie zvuku sú len v úložisku prehliadača (localStorage) v danom zariadení. Neodosielajú sa. Tlačidlo „Vymazať postup“ vymaže hviezdy, uzavreté prípady a diely aj tapetu; všetko vymaže vymazanie údajov stránky v prehliadači. |
| Hra bez internetu | Prehliadač si uloží súbory hry (service worker). Neobsahujú údaje o dieťati. |
| Čo hra odosiela o dieťati | Nič. |

Na zdieľaných školských počítačoch zostáva postup v prehliadači pre ďalšieho používateľa. Odporúčame ho po hodine
vymazať tlačidlom „Vymazať postup“ alebo použiť súkromné okno prehliadača.

## Toky údajov

### 1. Pripomienka od dospelého

- Dospelý (učiteľ, rodič) môže na obrazovke „O hre“ napísať pripomienku a sám ju odoslať tlačidlom „Odoslať“.
  Odošle sa len: kto píše (Zo školy, Z rodiny, Odborná verejnosť, Iné), prípad, hodnotenie 1 až 5, text najviac
  500 znakov a verzia hry. Nič o dieťati ani o zariadení.
- Cesta: prehliadač → server pre pripomienky na službe Cloudflare Workers (Cloudflare, Inc., USA), ktorý ju len
  posunie ďalej a neukladá → neverejný záznam (issue) v súkromnom repozitári na službe GitHub (GitHub, Inc., USA).
  Údaje sa teda spracúvajú aj mimo EÚ. Záruky prenosu: rámec ochrany údajov medzi EÚ a USA (EU-U.S. Data Privacy Framework), podľa vlastných vyhlásení oboch spoločností; pred verziou 1.0 overiť na dataprivacyframework.gov/list. Cloudflare ako
  poskytovateľ siete pri spojení vidí IP adresu a bežné údaje o spojení, podobne ako GitHub Pages pri načítaní hry.
- Server nezapisuje ani neukladá IP adresu ani údaje o prehliadači (user agent). Na obmedzenie počtu pripomienok
  si v pamäti drží len jednosmerný odtlačok (hash) IP adresy s náhodnou soľou. Workers Logs a Logpush sú vypnuté.
- Server pred uložením nahradí e-mailové adresy, telefónne čísla, odkazy a čísla účtov textom „[odstránené]“.
- Pripomienky číta poverená osoba z tímu VALIDION.
- Doba uchovávania v súkromnom repozitári: kým sa pripomienka nevybaví, najdlhšie 12 mesiacov od doručenia.
  Pripomienka, ktorú zrejme napísalo dieťa alebo ktorá obsahuje
  niečo osobné o dieťati, sa nezverejní a vymaže sa hneď po vybavení.
- Schválená pripomienka bez osobných údajov sa môže exportovať do verejného súboru `docs/feedback/feedback.csv` vo
  verejnom repozitári hry. Ten má verejnú históriu zmien, preto tam pripomienka zostane verejná aj po uplynutí doby
  uchovávania.
- Účel: zlepšovanie hry. Právny základ: oprávnený záujem prevádzkovateľa zlepšovať hru (čl. 6 ods. 1 písm. f) GDPR).
- Pripomienku možno namiesto odoslania aj skopírovať alebo poslať vlastným e-mailom. Pri e-maile VALIDION dostane
  adresu odosielateľa. Pripomienka sa po kontrole prepíše bez adresy do verejného záznamu (issue) v repozitári hry a
  e-mail sa vymaže, najneskôr 12 mesiacov po skončení pilotu.

### 2. Kód školy (len školská verzia)

- Na adrese pre školy s licenciou sa kód školy odošle (na zariadení znova až po vymazaní súboru cookie alebo po konci licencie) na server školskej verzie na službe Cloudflare
  Workers (Cloudflare, Inc., USA). Server ho porovná s odtlačkami (SHA-256) platných licencií. Samotný kód sa neukladá.
- Pri správnom kóde server nastaví súbor cookie `vk_skola` (pozri tabuľku). Prehliadač ho posiela späť pri každej
  požiadavke na adresu pre školy.
- Server nezapisuje ani neukladá IP adresu ani údaje o prehliadači. Proti hádaniu kódu počíta len nesprávne pokusy
  (10 za 10 minút) podľa jednosmerného odtlačku (hash) IP adresy s náhodnou soľou, len v pamäti. Workers Logs a
  Logpush sú vypnuté.
- Účel: overenie školskej licencie a ochrana kódu pred hádaním. Právny základ: na overenie advokátom (návrh: plnenie
  licenčnej zmluvy so školou a oprávnený záujem, čl. 6 ods. 1 písm. b) a f) GDPR).
- Prenos do USA a záruky: ako pri pripomienkach (EU-U.S. Data Privacy Framework).

## Webhosting

Hra je statická stránka na službe GitHub Pages (GitHub, Inc., USA), neskôr na adrese hra.validion.sk. Ako
pri každej webovej stránke, GitHub pri načítaní vidí bežné údaje o spojení (IP adresa, typ prehliadača). VALIDION
tieto údaje nedostáva.

Školská verzia beží na samostatnej adrese na službe Cloudflare Workers (Cloudflare, Inc., USA). Cloudflare pri
spojení vidí IP adresu a bežné údaje o spojení. VALIDION tieto údaje nedostáva.

## Práva a dozor

Dotknuté osoby majú práva podľa GDPR (prístup, oprava, vymazanie, obmedzenie, námietka). Pripomienka neobsahuje meno
ani kontakt, ak ich odosielateľ sám nenapíše do textu, preto ju možno nájsť len podľa textu, prípadu a času
odoslania. Dozorný orgán: Úrad na ochranu osobných údajov
Slovenskej republiky, Hraničná 12, 820 07 Bratislava 27.

## Odporúčanie pre školu

Na hodine deti nič nevypĺňajú a nič neodosielajú. Pripomienky posiela len učiteľ. Hra sama údaje o deťoch
nespracúva. Či škola potrebuje ďalšie kroky, posúdi zodpovedná osoba školy.
