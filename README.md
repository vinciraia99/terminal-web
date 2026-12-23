# Terminal Web

[Italiano](README.it.md)

A lightweight, self-hosted SSH client that runs in the browser: terminals in tabs, SFTP files and server status. One Docker container, no database, a few dozen MB of RAM.

![Terminal](docs/en/terminal.png)

| SFTP | Status |
|---|---|
| ![SFTP](docs/en/files.png) | ![Status](docs/en/status.png) |

| Colours | Settings |
|---|---|
| ![Colours](docs/en/colours.png) | ![Settings](docs/en/settings.png) |

**On a phone**

| Terminal | SFTP | Menu | Status |
|---|---|---|---|
| ![Terminal](docs/en/phone-terminal.png) | ![SFTP](docs/en/phone-files.png) | ![Menu](docs/en/phone-menu.png) | ![Status](docs/en/phone-status.png) |

## Features

- **SSH** in tabs, with sessions saved in groups; password, private key or keyboard-interactive (server-side 2FA)
- **Terminals survive** a closed page or a dropped connection for as long as you choose
- **SFTP**: browse, upload (also drag and drop), download, rename, delete, change permissions (also for everything in a folder), sort by name, size or date
- **Tabs**: right-click (or long press) to close one, the others or all of them
- **Status**: uptime, live charts for CPU, memory, network and temperature (where available), who is connected over SSH and from where, disks, processes and failed services, read over SSH with nothing to install on the (Linux) server
- **Copy and paste** with any characters, also without HTTPS
- **Colours**: ready-made themes, then every colour of the interface and the terminal (16 ANSI ones included) is yours to change; colours and text size are kept per browser
- Works on phones, with a row of extra keys

The interface follows the browser language: Italian if the browser is in Italian, English otherwise. Code comments are in Italian.

## Installation

You need Docker with Compose.

```bash
git clone https://github.com/vinciraia99/terminal-web.git
cd terminal-web
cp .env.example .env
mkdir -p data && chmod 700 data
docker compose up -d --build
```

If `id -u` is not 1000, set `PUID` and `PGID` in `.env` first.

Open <http://localhost:8098> and choose the main password **straight away**: until you do, anyone who can reach the page can choose it. If you forget it, it cannot be recovered.

## Settings (`.env`)

| Variable | Meaning |
|---|---|
| `ORIGINS` | Addresses you open the page from, comma separated, e.g. `https://example.com,http://192.168.1.10:8098` |
| `DIRECT_NET` | Networks allowed to connect directly, comma separated, e.g. `192.168.1.0/24` |
| `PROXY_IPS` | IP of the reverse proxy; only its `X-Real-IP` header is trusted |
| `BASE_PATH` | Path of the page (default `/term`) |
| `PUID`, `PGID` | User that owns `./data` |
| `PORT`, `BIND` | Published port and address (default `8098`, `0.0.0.0`) |
| `SUBNET` | Subnet of the Docker network (default `172.30.98.0/24`) |
| `TZ` | Time zone |

Connections from any other address are dropped. To use it from your LAN, add the LAN to `DIRECT_NET` **and** the address you type to `ORIGINS`. If you change `SUBNET`, `172.30.98.1` in `DIRECT_NET` changes too.

After a change: `docker compose up -d`.

## Behind a reverse proxy

The page lives under `/term/` (change it with `BASE_PATH`). Example for nginx:

```nginx
location ^~ /term/ {
    # allow 203.0.113.10;   # recommended: only your own addresses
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

The proxy must serve HTTPS: the login cookie issued through it is `Secure`.

## Security

- Sessions and credentials are encrypted in `data/vault.json` (scrypt + AES-256-GCM). The key stays in memory only, so after a restart you have to log in again.
- Saved passwords and keys are never sent back to the browser.
- Server host keys are confirmed on first use, with a warning if they change.
- By default you are signed out when the browser closes, or after 6 hours with the page closed: change the duration, or stay signed in, in Settings.
- After 5 wrong passwords the address is locked out, for longer each time.
- The container runs without privileges and with a read-only file system.

This page opens your servers: **do not expose it to the whole internet**. Keep it on a LAN or VPN, or filter by IP. Without HTTPS, use it only on a network that already encrypts, such as WireGuard or ZeroTier. There is no 2FA on the page's own login. The software comes without any warranty.

## Update and backup

```bash
git pull && docker compose up -d --build
```

Updating closes the open terminals. For a backup, copy `data/` and `.env`.

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE): you may use, copy, modify and share it **for noncommercial purposes only**, keeping the licence and the copyright notice. It is source-available, not "open source" in the OSI sense. Dependencies (xterm.js, ssh2, ws) keep their own licences.
