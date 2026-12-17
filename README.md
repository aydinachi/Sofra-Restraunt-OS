# Sofra Restaurant OS — Sistem za upravljanje restoranom

Kompletna full-stack web aplikacija i instalabilna progresivna web aplikacija (**PWA**) za digitalizaciju rada restorana (**Restoran Sofra Baščaršija**). Platforma povezuje goste, konobare, kuhinju, vlasnika i računovodstvo u jedinstvenom real-time sistemu, zamjenjujući usmeno i papirno vođenje narudžbi i prometa.

---

## Sadržaj

- [Pregled projekta](#pregled-projekta)
- [Korisničke uloge i funkcionalnosti](#korisničke-uloge-i-funkcionalnosti)
- [Ključne mogućnosti](#ključne-mogućnosti)
- [Prikaz aplikacije (Screenshots)](#prikaz-aplikacije-screenshots)
- [Tehnološki stack](#tehnološki-stack)
- [Struktura projekta](#struktura-projekta)
- [Sigurnost i baza podataka](#sigurnost-i-baza-podataka)
- [Lokalno pokretanje](#lokalno-pokretanje)
- [Skripte](#skripte)

---

## Pregled projekta

**Sofra Restaurant OS** je dizajniran po uzoru na komercijalne SaaS platforme za ugostiteljstvo, s fokusom na **mobile-first** upotrebu za goste i konobare, **widescreen KDS** preglednost za kuhinju i **analitičko-računovodstvene** alate za menadžment.

Aplikacija podržava:
- **Demo režim (lokalni sandbox)** sa kompletnim realističnim skupom podataka u `localStorage` za brzo testiranje i prezentacije.
- **Cloud režim (Firebase Firestore + Google Auth)** sa sinhronizacijom u realnom vremenu, sigurnosnim pravilima po ulogama i offline redom čekanja za sinhronizaciju.

---

## Korisničke uloge i funkcionalnosti

Sistem implementira **5 odvojenih uloga** sa prilagođenim interfejsima i pravima pristupa:

| Uloga | Primarni uređaj | Glavne funkcionalnosti |
| :--- | :--- | :--- |
| **Gost (Kupac)** | Mobitel | Pregled kategorija i jela sa slikama, prebacivanje jezika (`BS`/`EN`/`DE`), **Studentski meni** i automatski popusti, prilagodba jela i unos alergija, online plaćanje karticom ili gotovinom, praćenje statusa i procjene vremena pripreme uživo, rezervacija stolova, ocjene i žalbe. |
| **Konobar** | Mobitel / Tablet | Pregled zauzetosti stolova po zonama, brzi POS unos narudžbi (u lokalu ili za ponijeti), izmjena aktivnih narudžbi, upozorenja kada kuhinja označi jelo spremnim, evidencija gotovinskih naplata, upravljanje rezervacijama. |
| **Kuhar (KDS)** | Kuhinjski monitor | Kitchen Display System sa hronološkim karticama, zvučnim signalom za nove narudžbe, istaknutim crvenim upozorenjima za alergije, unosom procijenjenog vremena pripreme (ETA), praćenjem protoka vremena i brzim ažuriranjem utroška zaliha. |
| **Vlasnik / Menadžer** | PC / Laptop | Izvršni pregled poslovanja uživo, upravljanje menijem i kategorijama (CRUD), upravljanje zalihama i historija kretanja namirnica, upravljanje rezervacijama i stolovima, odgovori na ocjene i žalbe gostiju, poslovna analitika (najprodavanija jela, vršni sati, udio plaćanja), postavke restorana i dodjela uloga osoblju. |
| **Računovođa** | PC / Laptop | Finansijska glavna knjiga (samo za čitanje) računata direktno iz realizovanih transakcija, dnevni/sedmični/mjesečni i prilagođeni obračun prometa, automatski izračun PDV-a (`17%`), arhiviranje izvještaja, **Export CSV**, **Export PDF** i priprema za štampu. |

---

## Ključne mogućnosti

- **Višejezičnost (`BS` / `EN` / `DE`)**: Kompletan interfejs, nazivi jela, kategorija, sastojaka, alergena i PDF izvještaja prilagođen domaćim gostima i turistima, sa brzim odabirom jezika i zastavama.
- **Studentski meni i popusti**: Prikaz sniženih cijena i specijalnih studentskih kombinacija uz automatsku kalkulaciju uštede u korpi.
- **Zaštita od grešaka kod alergija**: Alergeni na nivou jela i individualne napomene gosta ističu se crvenim upozorenjem na kuhinjskom ekranu i u obavijestima.
- **Mobile-first UX & PWA**: Eliminisan horizontalni skrol, donja navigaciona traka za rad jednom rukom na mobitelu, `vite-plugin-pwa` manifest i offline Workbox keširanje.
- **Izolacija podataka po korisniku**: Gosti u svom pregledu vide isključivo vlastite narudžbe, rezervacije i žalbe.

---

## Prikaz aplikacije (Screenshots)

### Gost — Mobitel (`390×844`)

| Meni i studentski popusti | Praćenje narudžbe uživo | Moje rezervacije |
| :---: | :---: | :---: |
| ![Gost Meni](public/screenshots/01_gost_meni_mobitel.png) | ![Gost Narudžbe](public/screenshots/02_gost_narudzbe_mobitel.png) | ![Gost Rezervacije](public/screenshots/03_gost_rezervacije_mobitel.png) |

### Konobar — Mobitel (`390×844`)

| Pregled sale i stolova | Brzi POS unos narudžbe |
| :---: | :---: |
| ![Konobar Stolovi](public/screenshots/04_konobar_stolovi_mobitel.png) | ![Konobar POS](public/screenshots/05_konobar_pos_mobitel.png) |

### Kuhinja (KDS), Vlasnik i Računovođa — Monitor (`1440×900`)

#### Kuhinjski ekran (KDS)
![Kuhinjski KDS ekran](public/screenshots/06_kuhinja_kds_monitor.png)

#### Vlasnik — Izvršni pregled i analitika
| Izvršni pregled poslovanja | Poslovna analitika i metrike |
| :---: | :---: |
| ![Vlasnik Pregled](public/screenshots/07_vlasnik_pregled_pc.png) | ![Vlasnik Analitika](public/screenshots/08_vlasnik_analitika_pc.png) |

#### Računovođa — Glavna knjiga transakcija
![Računovođa Glavna knjiga](public/screenshots/09_racunovodja_transakcije_pc.png)

---

## Tehnološki stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Vizualizacija podataka:** Recharts (`AreaChart`, `BarChart`, `PieChart`)
- **Izvještaji i izvoz:** `jspdf` + `jspdf-autotable` (PDF), CSV generator, `@media print` stilovi
- **Baza i autentifikacija:** Firebase (`firebase/auth`, `firebase/firestore`)
- **PWA i Offline:** `vite-plugin-pwa` (Workbox Service Worker + Web App Manifest)

---

## Struktura projekta

```text
.
├── public/
│   ├── screenshots/            # Prezentacioni screenshotovi po ulogama i uređajima
│   ├── icon.svg                # Aplikaciona ikona
│   ├── apple-touch-icon.png    # iOS ikona
│   ├── pwa-192x192.png         # PWA manifest ikona (192x192)
│   ├── pwa-512x512.png         # PWA manifest ikona (512x512)
│   └── pwa-maskable-512x512.png
├── src/
│   ├── assets/images/          # Fotografije jela i interijera restorana
│   ├── components/             # LayoutShell, StatusBadge, LanguageFlag, PWAInstallButton, OfflineIndicator, ErrorBoundary
│   ├── context/
│   │   └── AppContext.tsx      # Globalni state, sinhronizacija (Demo + Firestore) i offline red čekanja
│   ├── data/
│   │   └── demoData.ts         # Početni podaci za meni, stolove, zalihe, narudžbe i transakcije
│   ├── hooks/                  # useOnlineStatus, usePWAInstall
│   ├── i18n/
│   │   └── translations.ts     # Rječnici za BS, EN i DE
│   ├── lib/
│   │   ├── analytics.ts        # Finansijski obračuni, analitičke serije, CSV i PDF izvoz
│   │   ├── firebase.ts         # Inicijalizacija Firebase SDK-a
│   │   ├── soundAlert.ts       # Web Audio API zvučni signal za KDS
│   │   └── validation.ts       # BAM formatiranje i zaokruživanje
│   ├── services/
│   │   └── paymentService.ts   # Abstrakcija obrade plaćanja
│   ├── types/
│   │   └── models.ts           # TypeScript modeli domena
│   ├── views/
│   │   ├── CustomerPortal.tsx
│   │   ├── WaiterDashboard.tsx
│   │   ├── KitchenDisplay.tsx
│   │   ├── OwnerDashboard.tsx
│   │   └── AccountantDashboard.tsx
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── firebase-blueprint.json     # Šema Firestore kolekcija
├── firestore.rules             # RBAC sigurnosna pravila za Firestore
├── firestore.rules.test.ts     # Testovi za Firestore pravila
├── security_spec.md            # Specifikacija sigurnosnih kontrola
├── .env.example                # Primjer varijabli okruženja
├── package.json
└── vite.config.ts
```

---

## Sigurnost i baza podataka

- Struktura Firestore kolekcija definisana je u `firebase-blueprint.json`.
- Kontrola pristupa po ulogama (RBAC) i validacija zapisa definisani su u `firestore.rules` i pokriveni testovima u `firestore.rules.test.ts`.
- Detaljna sigurnosna specifikacija nalazi se u `security_spec.md`.

---

## Lokalno pokretanje

1. **Klonirajte repozitorij:**
   ```bash
   git clone <URL_REPOZITORIJA>
   cd <IME_FOLDERA>
   ```

2. **Instalirajte zavisnosti:**
   ```bash
   npm install
   ```

3. **Podesite varijable okruženja:**
   Kopirajte `.env.example` u `.env` i po potrebi popunite vrijednosti (za osnovni demo režim nije potrebna dodatna konfiguracija):
   ```bash
   cp .env.example .env
   ```

4. **Pokrenite razvojni server:**
   ```bash
   npm run dev
   ```
   Aplikacija će biti dostupna na `http://localhost:3000`.

---

## Skripte

| Komanda | Opis |
| :--- | :--- |
| `npm run dev` | Pokreće lokalni Vite razvojni server na portu `3000`. |
| `npm run build` | Kompajlira produkcijski bundle u `dist/` folder i kopira statičke resurse. |
| `npm run preview` | Pokreće lokalni pregled produkcijskog builda. |
| `npm run lint` | Pokreće TypeScript provjeru tipova (`tsc --noEmit`). |
| `npm run clean` | Briše generisane `dist` i `server.js` fajlove. |
