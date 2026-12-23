// Testi: italiano se il browser è in italiano, altrimenti inglese. La chiave è il testo italiano.
export const LANG = /^it\b/i.test(navigator.language || '') ? 'it' : 'en'
export const LOCALE = navigator.language || LANG

const EN = {
  // Accesso
  'Accesso': 'Sign in', 'Entra': 'Sign in', 'Crea': 'Create', 'Password': 'Password', 'Ripeti la password': 'Repeat the password', 'Scegli la password': 'Choose a password',
  'Almeno 10 caratteri. Se la dimentichi non si può recuperare e i dati salvati vanno reinseriti.': 'At least 10 characters. If you forget it, it cannot be recovered and saved data must be entered again.',
  'Le due password sono diverse': 'The two passwords do not match',
  // Pagina
  'Terminale': 'Terminal', 'Stato': 'Status', 'Sessioni': 'Sessions', 'Nuova': 'New', 'Impostazioni': 'Settings', 'Esci': 'Sign out', 'Mostra o nascondi le sessioni': 'Show or hide sessions',
  'Collegamento interrotto, riprovo…': 'Connection lost, retrying…', 'Collegamento interrotto': 'Connection lost', 'Collegamento interrotto: sto riprovando': 'Connection lost: retrying', 'Il server non risponde': 'The server is not responding',
  'Continua': 'Continue', 'Annulla': 'Cancel', 'Salva': 'Save', 'Chiudi': 'Close', 'Chiudi {0}': 'Close {0}', 'Elimina': 'Delete', 'Riprova': 'Retry',
  'Uscire?': 'Sign out?', 'Il terminale aperto resta attivo sul server per il tempo scelto nelle impostazioni.': 'The open terminal stays alive on the server for the time chosen in the settings.',
  'I {0} terminali aperti restano attivi sul server per il tempo scelto nelle impostazioni.': 'The {0} open terminals stay alive on the server for the time chosen in the settings.',
  'Scegli una sessione dall’elenco per aprire il terminale.': 'Pick a session from the list to open its terminal.', 'Non c’è ancora nessuna sessione.': 'There are no sessions yet.', 'Aggiungi il primo server': 'Add your first server',
  'Chiudere il terminale?': 'Close the terminal?', 'Chiudere {0} terminali?': 'Close {0} terminals?', 'Chiudi le altre': 'Close others', 'Chiudi tutte': 'Close all',
  // Sessioni
  'Modifica': 'Edit', 'Modifica sessione': 'Edit session', 'Nuova sessione': 'New session', 'Nome': 'Name', 'Gruppo': 'Group', 'Server': 'Server', 'Porta': 'Port', 'Utente': 'User', 'Accesso con': 'Sign in with',
  'Chiave privata': 'Private key', 'es. Raspberry': 'e.g. Raspberry', 'salvata': 'saved', 'Lascia vuoto per tenere quella salvata.': 'Leave empty to keep the saved one.', 'Lascia vuoto per scriverla a ogni collegamento.': 'Leave empty to type it at every connection.',
  'Dimentica la password salvata': 'Forget the saved password', 'Incollala, oppure scegli il file qui sotto.': 'Paste it, or choose the file below.', 'Passphrase della chiave': 'Key passphrase', 'Solo se la chiave ne ha una.': 'Only if the key has one.',
  'Eliminare la sessione?': 'Delete the session?', '{0}\n\nSi cancellano anche le credenziali salvate qui. Sul server non cambia niente.': '{0}\n\nThe credentials saved here are deleted too. Nothing changes on the server.',
  // Impostazioni
  'giorni': 'days', 'ore': 'hours', 'minuti': 'minutes', 'Unità': 'Unit', 'Richiedi la password dopo': 'Ask for the password after', 'Conta da quando chiudi la pagina: finché è aperta non scade.': 'Counted from when you close the page: it does not expire while open.', 'Resta collegato anche se chiudo il browser': 'Stay signed in when I close the browser', 'Terminali': 'Terminals', 'Terminali attivi a pagina chiusa': 'Keep terminals after closing', 'Dopo questo tempo senza nessuno collegato, i terminali si chiudono. 0 = subito.': 'Terminals close after this time with nobody connected. 0 = immediately.',
  'Grandezza del testo': 'Text size', 'Vale solo per questo browser.': 'Applies to this browser only.', 'Cambia password': 'Change password', 'Cambia': 'Change', 'Password attuale': 'Current password', 'Password nuova': 'New password',
  'Almeno 10 caratteri.': 'At least 10 characters.', 'Ripeti la nuova': 'Repeat the new one', 'Le due password nuove sono diverse': 'The two new passwords do not match', 'Password cambiata. Gli altri dispositivi devono rientrare.': 'Password changed. Other devices must sign in again.',
  // File
  'Dimensione': 'Size', 'Modificato': 'Modified', 'Ordina per': 'Sort by', 'Nome A-Z': 'Name A-Z', 'Nome Z-A': 'Name Z-A', 'Più grandi': 'Largest', 'Più piccoli': 'Smallest', 'Più recenti': 'Newest', 'Meno recenti': 'Oldest',
  'Percorso': 'Path', 'Nascosti': 'Hidden', 'Cartella superiore': 'Parent folder', 'Aggiorna': 'Refresh', 'Nuova cartella': 'New folder', 'Carica': 'Upload', 'Azioni': 'Actions', 'collegamento': 'link',
  'Le cartelle non si possono trascinare: carico solo i file': 'Folders cannot be dropped: uploading files only', 'Carico…': 'Loading…', 'Rinomina': 'Rename', 'Nuovo nome': 'New name', 'Permessi': 'Permissions', 'Leggi': 'Read', 'Scrivi': 'Write', 'Esegui': 'Execute', 'Accedi': 'Enter', 'Proprietario': 'Owner', 'Altri': 'Others', 'In numero': 'As a number', 'Tre o quattro cifre da 0 a 7': 'Three or four digits from 0 to 7', 'Proprietario e gruppo: {0}': 'Owner and group: {0}', 'Applica anche al contenuto': 'Apply to the contents too', 'I file ricevono l’esecuzione solo se l’avevano già.': 'Files only get execute if they already had it.', 'Ci sono solo file nascosti.': 'Only hidden files here.', 'Cartella vuota.': 'Empty folder.',
  'Scaricare il file?': 'Download the file?', '{0}\n{1}, modificato il {2}': '{0}\n{1}, modified {2}', 'Scarica': 'Download', 'Eliminare la cartella?': 'Delete the folder?', 'Eliminare il file?': 'Delete the file?',
  'Viene eliminato anche tutto quello che contiene. Non si può annullare.': 'Everything inside is deleted too. This cannot be undone.', 'Non si può annullare.': 'This cannot be undone.',
  'Sovrascrivere?': 'Overwrite?', 'In questa cartella ci sono già:': 'This folder already contains:', 'Sovrascrivi': 'Overwrite', 'il server non ha risposto': 'the server did not respond', 'caricamento interrotto': 'upload interrupted', 'caricamento annullato': 'upload cancelled',
  // Terminale
  'Incolla': 'Paste', 'Invia al terminale': 'Send to terminal', 'Tieni premuto qui e scegli Incolla': 'Press and hold here, then choose Paste', 'Il browser non permette di copiare': 'The browser does not allow copying', 'Il browser non permette di incollare da qui': 'The browser does not allow pasting from here',
  'Su': 'Up', 'Giù': 'Down', 'Sinistra': 'Left', 'Destra': 'Right', 'Ricollega': 'Reconnect', 'Mi collego a {0}…': 'Connecting to {0}…', 'Sessione terminata.': 'Session ended.',
  // Stato
  'Questo server non fornisce i dati: serve Linux': 'This server does not provide the data: Linux is required', 'Leggo i dati…': 'Reading data…', 'Acceso da': 'Uptime', 'Collegati via SSH': 'Connected over SSH', 'nessuno': 'nobody', 'Chi è collegato': 'Who is connected', 'dal {0}': 'since {0}', 'adesso': 'now', '{0} s fa': '{0} s ago', '{0} min fa': '{0} min ago', 'min {0} · max {1}': 'min {0} · max {1}', 'Temperatura': 'Temperature', 'alta': 'high', 'molto alta': 'very high', '{0} g {1} h': '{0} d {1} h', '{0} core · carico {1}': '{0} cores · load {1}', '{0} di {1}': '{0} of {1}', 'Swap {0} di {1}': 'Swap {0} of {1}',
  'Processore': 'Processor', 'Memoria': 'Memory', 'Rete in entrata': 'Network in', 'Rete in uscita': 'Network out', 'Temperature': 'Temperatures', 'Dischi': 'Disks', 'Processi più attivi': 'Busiest processes', 'Servizi in errore': 'Failed services',
  // Colori
  'Colori': 'Colours', 'Tema e colori di pagina e terminale': 'Theme and colours of page and terminal', 'Quella con cui entri in questa pagina': 'The one you sign in to this page with', 'Tema di partenza': 'Starting theme', 'Interfaccia': 'Interface', 'I 16 colori dei programmi': 'The 16 program colours', 'Ripristina il tema': 'Reset to theme', 'Vedi subito il risultato. I colori valgono solo per questo browser.': 'Changes show immediately. Colours apply to this browser only.',
  'Sfondo': 'Background', 'Pannelli': 'Panels', 'Bordi': 'Borders', 'Testo': 'Text', 'Testo secondario': 'Secondary text', 'Accento': 'Accent', 'Cursore': 'Cursor', 'Selezione': 'Selection',
  'Nero': 'Black', 'Rosso': 'Red', 'Verde': 'Green', 'Giallo': 'Yellow', 'Blu': 'Blue', 'Magenta': 'Magenta', 'Ciano': 'Cyan', 'Bianco': 'White', '{0} chiaro': 'Bright {0}', 'Originale': 'Original', 'Chiaro': 'Light', 'Solarized scuro': 'Solarized dark', 'Solarized chiaro': 'Solarized light',
  'Testo e sfondo dell’interfaccia sono troppo simili: si legge male.': 'Interface text and background are too similar to read well.', 'Testo e sfondo del terminale sono troppo simili: si legge male.': 'Terminal text and background are too similar to read well.',
}
// Messaggi che arrivano dal server
const SERVER = {
  'Richiesta troppo grande': 'Request too large', 'Origine non valida': 'Invalid origin', 'Troppi tentativi: riprova fra {0} min': 'Too many attempts: try again in {0} min', 'Scrivi la password': 'Type the password', 'Servono almeno 10 caratteri': 'At least 10 characters are needed',
  'Password sbagliata': 'Wrong password', 'Accesso scaduto': 'Session expired: sign in again', 'La password attuale è sbagliata': 'The current password is wrong', 'Non trovato': 'Not found', 'Errore': 'Error', '{0}: testo troppo lungo': '{0}: text too long', '{0}: valore non valido': '{0}: invalid value',
  'Servono server e utente': 'Server and user are required', 'Incolla la chiave privata': 'Paste the private key', 'Chiave troppo lunga': 'Key too long', 'Durata': 'Duration', 'Colonne': 'Columns', 'Righe': 'Rows', 'Esiste già un elemento con questo nome': 'An item with this name already exists', 'Non si può cancellare la radice': 'The root cannot be deleted', 'Comando sconosciuto': 'Unknown command',
  'Accesso rifiutato: controlla utente, password o chiave': 'Access denied: check user, password or key', 'Connessione rifiutata: SSH non risponde su questa porta': 'Connection refused: SSH is not answering on this port', 'Server non raggiungibile': 'Server unreachable', 'Nome del server non trovato': 'Server name not found',
  'Passphrase della chiave mancante o sbagliata': 'Key passphrase missing or wrong', 'Formato della chiave privata non riconosciuto': 'Private key format not recognised', 'Sessione non trovata': 'Session not found', 'Il server non risponde (10 secondi)': 'The server is not responding (10 seconds)', 'Password di {0}': 'Password for {0}', 'Annullato': 'Cancelled', 'Connessione chiusa dal server': 'Connection closed by the server',
  'Attenzione: il server è cambiato': 'Warning: the server has changed', 'Primo collegamento': 'First connection', 'Accetta la nuova chiave': 'Accept the new key', 'Fidati e collega': 'Trust and connect', 'Chiave del server non accettata': 'Server key not accepted',
  'La chiave di {0} non è quella salvata. Succede dopo una reinstallazione, ma anche se qualcuno si è messo in mezzo.\n\nPrima: {1}\nAdesso: {2}': 'The key of {0} is not the saved one. This happens after a reinstall, but also if someone is intercepting the connection.\n\nBefore: {1}\nNow: {2}', 'Chiave di {0}:\n{1}': 'Key of {0}:\n{1}',
  'Permessi': 'Permissions', 'Permesso negato: serve il proprietario o root': 'Permission denied: only the owner or root can do this', 'Non si possono cambiare i permessi di tutto il server': 'The permissions of the whole server cannot be changed', 'Permessi non cambiati per {0} elementi: non sono di questo utente': 'Permissions not changed for {0} items: they do not belong to this user',
  'Terminale chiuso': 'Terminal closed', 'Connessione chiusa: riapri i file': 'Connection closed: open the files again', 'Questo server non offre SFTP': 'This server does not offer SFTP', 'Archivio chiuso': 'Vault locked: sign in again', 'La password principale esiste già': 'The main password already exists',
}
const fill = (s, a) => s.replace(/\{(\d)\}/g, (_, i) => a[i])
export const tr = (s, ...a) => fill(LANG === 'it' ? s : EN[s] ?? s, a)

const patterns = Object.entries(SERVER).filter(([k]) => k.includes('{')).map(([k, v]) => [new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+?)') + '$', 's'), v])
export function trServer(s) {
  if (LANG === 'it' || typeof s !== 'string') return s
  if (Object.hasOwn(SERVER, s)) return SERVER[s]
  if (Object.hasOwn(EN, s)) return EN[s]
  for (const [re, v] of patterns) { const m = re.exec(s); if (m) return fill(v, m.slice(1).map(x => SERVER[x] ?? EN[x] ?? x)) }
  return s
}
