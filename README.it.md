<p align="center">
  <img src="public/icons/icon-512.png" alt="Logo di Mestolo" width="128" height="128">
</p>

<h1 align="center">Mestolo</h1>

<p align="center"><em>Ladle · "mestolo" in inglese</em></p>

<p align="center">Il ricettario privato: cosa hai cucinato, quando, e un'idea per oggi.</p>

<p align="center">
  <a href="https://github.com/sbaurizio/Mestolo/releases/latest"><img src="https://img.shields.io/badge/scarica-APK-FFB59E" alt="Scarica APK"></a>
  <img src="https://img.shields.io/badge/Android-3A2D29" alt="Android">
  <img src="https://img.shields.io/badge/license-GPL--3.0-3A2D29" alt="GPL-3.0">
</p>

<p align="center"><a href="README.md">English</a> | Italiano</p>

<p align="center">
  <img src="docs/screenshots/home.webp" alt="Home con il consiglio del giorno" width="200">
  <img src="docs/screenshots/add.webp" alt="Aggiunta di un piatto" width="200">
  <img src="docs/screenshots/calendar.webp" alt="Calendario" width="200">
  <img src="docs/screenshots/book.webp" alt="Ricettario" width="200">
</p>

Fatta per la mamma e la nonna, custodi delle ricette di famiglia. Mestolo si ricorda cosa hai cucinato
al posto tuo: ogni giorno un'idea nuova tra i piatti che già ami, un calendario di cosa è arrivato in
tavola e quando, e tutte le ricette con link e foto. In italiano e in inglese, tema chiaro e scuro.

## Privacy

- Tutto (piatti, link, foto) resta **solo sul telefono**, nell'archivio privato dell'app.
- L'app Android **non ha il permesso Internet**: non può inviare dati a nessuno.
- Niente account, niente server, niente statistiche. Il backup automatico di Android su cloud è disattivato.
- Le foto vengono ridimensionate e ri-salvate: si perdono i metadati nascosti, come la posizione GPS.
- I link alle ricette si aprono nel browser del telefono e solo se iniziano con `http(s)://`.
- Per cambiare telefono: *Privato → Salva backup* crea un file che tieni dove vuoi tu.

## Funzioni

- **Home**: saluto in base all'ora con il tuo nome ("Buongiorno / Ciao / Buonasera Anna"), chiesto al primo avvio e modificabile in *Privato → Il tuo nome*, e il consiglio del giorno,
  scelto a caso tra i piatti già cucinati. "Un'altra" ne mostra uno diverso.
- **Calendario**: vista del mese con un puntino nei giorni in cui hai cucinato; tocca un giorno per vedere cosa.
- **Ricettario**: tutti i piatti fatti nel tempo, con ricerca e ordinamento (più fatti, recenti, A–Z).
- **Pulsante +**: aggiungi un piatto con link alla ricetta facoltativo e foto (fotocamera, galleria o incolla).
- Scorri a destra e a sinistra per passare tra le tre sezioni.
- **Tema**: il pulsante sole/luna in alto nella Home passa da chiaro a scuro;
  in *Privato → Tema* c'è anche "Automatico", che segue l'impostazione del telefono.
- **Lingua**: segue il telefono (italiano o inglese) e si cambia in *Privato → Lingua*.

## Installare l'APK sul telefono

1. Dal telefono apri la pagina **Releases** di questo repository e scarica `Mestolo-x.y.z.apk` dall'ultima versione
   (oppure copia sul telefono un `dist/Mestolo.apk` creato in locale, con cavo USB, Drive o una email a te stesso).
2. Aprilo dal telefono. Android chiede di consentire l'installazione da quella fonte: consentila solo questa volta.
3. Apri **Mestolo** dall'elenco delle app.

## Sviluppo

Le istruzioni per sviluppatori (test, server locale, ricreare l'APK) sono nel [README in inglese](README.md#development).

Per pubblicare una nuova versione basta creare e inviare un tag come `v1.2.0`: GitHub prova l'app, crea l'APK firmato
e lo mette nelle **Releases**. Servono i quattro "secrets" descritti nel [README in inglese](README.md#publishing-a-new-version).

**Importante:** la chiave di firma è `tools/mestolo-release.jks` e la password è in `android/keystore.properties`.
Conservale: gli aggiornamenti futuri devono essere firmati con la stessa chiave per installarsi sopra l'app
senza perdere i dati. Non condividerle mai e non metterle su git (sono già escluse).

## Riconoscimenti

Creata e mantenuta da **sbaurizio**.
Sviluppata con il supporto di Claude (Anthropic) come assistente di programmazione.

## Licenza

Copyright (C) 2026 sbaurizio. Mestolo è software libero, distribuito con licenza
[GNU GPL versione 3 o successiva](LICENSE): puoi usarlo, studiarlo, modificarlo e ridistribuirlo,
a patto che anche le versioni modificate restino libere con la stessa licenza. Nessuna garanzia.
