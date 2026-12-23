# Terminal Web

[English](README.md)

Un client SSH leggero da ospitare in casa e usare dal browser: terminali a schede, file SFTP e stato dei server. Un solo container Docker, nessun database, poche decine di MB di RAM.

![Terminale](docs/it/terminal.png)

| SFTP | Stato |
|---|---|
| ![SFTP](docs/it/files.png) | ![Stato](docs/it/status.png) |

| Colori | Impostazioni |
|---|---|
| ![Colori](docs/it/colours.png) | ![Impostazioni](docs/it/settings.png) |

**Da telefono**

| Terminale | SFTP | Menu | Stato |
|---|---|---|---|
| ![Terminale](docs/it/phone-terminal.png) | ![SFTP](docs/it/phone-files.png) | ![Menu](docs/it/phone-menu.png) | ![Stato](docs/it/phone-status.png) |

## Cosa fa

- **SSH** a schede, con le sessioni salvate in gruppi; password, chiave privata o keyboard-interactive (2FA del server)
- **I terminali restano vivi** se chiudi la pagina o cade la linea, per il tempo che scegli
- **SFTP**: sfoglia, carica (anche trascinando), scarica, rinomina, elimina, cambia i permessi (anche a tutto il contenuto di una cartella), ordina per nome, dimensione o data
- **Schede**: tasto destro (o pressione lunga) per chiuderne una, le altre o tutte
- **Stato**: tempo di accensione, grafici dal vivo di processore, memoria, rete e temperatura (dove c'è), chi è collegato via SSH e da dove, dischi, processi e servizi in errore, letti via SSH senza installare niente sul server (Linux)
- **Copia e incolla** con qualsiasi carattere, anche senza HTTPS
- **Colori**: temi pronti, poi ogni colore di interfaccia e terminale (compresi i 16 ANSI) si cambia a piacere; colori e grandezza del testo valgono per il singolo browser
- Funziona da telefono, con una riga di tasti in più

L'interfaccia segue la lingua del browser: in italiano se il browser è in italiano, altrimenti in inglese. I commenti nel codice sono in italiano.

## Installazione

Serve Docker con Compose.

```bash
git clone https://github.com/vinciraia99/terminal-web.git
cd terminal-web
cp .env.example .env
mkdir -p data && chmod 700 data
docker compose up -d --build
```

Se `id -u` non è 1000, imposta prima `PUID` e `PGID` in `.env`.

Apri <http://localhost:8098> e scegli **subito** la password principale: finché non lo fai, può sceglierla chiunque raggiunga la pagina. Se la dimentichi non si può recuperare.

## Impostazioni (`.env`)

| Variabile | Significato |
|---|---|
| `ORIGINS` | Indirizzi da cui apri la pagina, separati da virgola, es. `https://example.com,http://192.168.1.10:8098` |
| `DIRECT_NET` | Reti che possono collegarsi direttamente, separate da virgola, es. `192.168.1.0/24` |
| `PROXY_IPS` | IP del reverse proxy; solo a lui si crede per l'intestazione `X-Real-IP` |
| `BASE_PATH` | Percorso della pagina (di base `/term`) |
| `PUID`, `PGID` | Utente padrone di `./data` |
| `PORT`, `BIND` | Porta e indirizzo pubblicati (di base `8098`, `0.0.0.0`) |
| `SUBNET` | Sottorete della rete Docker (di base `172.30.98.0/24`) |
| `TZ` | Fuso orario |

Le connessioni da ogni altro indirizzo vengono chiuse. Per usarlo dalla rete di casa aggiungi la rete a `DIRECT_NET` **e** l'indirizzo che scrivi nel browser a `ORIGINS`. Se cambi `SUBNET`, cambia anche `172.30.98.1` in `DIRECT_NET`.

Dopo una modifica: `docker compose up -d`.

## Dietro un reverse proxy

La pagina sta sotto `/term/` (si cambia con `BASE_PATH`). Esempio per nginx:

```nginx
location ^~ /term/ {
    # allow 203.0.113.10;   # consigliato: solo i tuoi indirizzi
    # deny all;
    proxy_pass http://192.168.1.10:8098;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    client_max_body_size 0;
    proxy_request_buffering off;
    proxy_buffering off;
    proxy_read_timeout 7200s;
}
```

Il proxy deve usare HTTPS: il cookie di accesso rilasciato attraverso di lui è `Secure`.

## Sicurezza

- Sessioni e credenziali sono cifrate in `data/vault.json` (scrypt + AES-256-GCM). La chiave sta solo in memoria: dopo un riavvio bisogna rifare l'accesso.
- Le password e le chiavi salvate non vengono mai rimandate al browser.
- La chiave di ogni server si conferma al primo collegamento, con un avviso se cambia.
- Di base si esce chiudendo il browser, o dopo 6 ore a pagina chiusa: durata e accesso permanente si cambiano in Impostazioni.
- Dopo 5 password sbagliate l'indirizzo viene bloccato, ogni volta più a lungo.
- Il container gira senza privilegi e con il file system in sola lettura.

Da questa pagina si entra nei tuoi server: **non esporla a tutta internet**. Tienila in rete locale o VPN, oppure filtra per IP. Senza HTTPS usala solo su una rete già cifrata, come WireGuard o ZeroTier. L'accesso alla pagina non ha il 2FA. Il software è fornito senza alcuna garanzia.

## Aggiornamento e backup

```bash
git pull && docker compose up -d --build
```

L'aggiornamento chiude i terminali aperti. Per il backup copia `data/` e `.env`.

## Licenza

[PolyForm Noncommercial 1.0.0](LICENSE) (vale il testo inglese): puoi usarlo, copiarlo, modificarlo e condividerlo **solo per scopi non commerciali**, mantenendo la licenza e la nota di copyright. Il codice è pubblico, ma non è "open source" secondo la definizione OSI. Le dipendenze (xterm.js, ssh2, ws) mantengono le loro licenze.
