# BüroKlarNie Admin App

Eigenständige Desktop-App zur Verwaltung und Prüfung hochgeladener Belege.

## Funktionen

- Anmeldung mit dem bestehenden Supabase-Administrator-Konto
- Kundenauswahl und Auftragsfilter
- Sortierung nach Datum, Kategorie oder Verwendungszweck
- Filter nach Zeitraum, Kategorie, Auftrag und Volltext
- Bearbeitung von Kategorie, Verwendungszweck, Belegdatum, Betrag, Empfänger und Prüfstatus
- Speicherung von Steuer-Metadaten in den vorhandenen Feldern `description` und `tags`
- Download aller gefilterten Originaldateien in einen gewählten Ordner
- Erstellung einer geordneten PDF-Akte mit Deckblatt, Belegregister und eingebetteten PDF-/Bilddateien; die fertige Akte wird zusätzlich privat im Kundenkonto bereitgestellt
- Geführte Admin-Schulung und geteilter Büro-Mandant mit mehreren Admin-Konten
- AES-256-GCM-verschlüsselte Backups mit Datenbanktabellen und Originaldateien
- Cloud-Backup in Supabase Storage, lokales Backup, SHA-256-Prüfsumme und Backuphistorie
- Entschlüsseltes Backup kann zur manuellen Wiederherstellung lokal entpackt werden
- Excel-/CSV-Import mit Vorschau, Zuordnung zu App-Belegen und Anlage externer Buchungszeilen
- Excel-Export mit Belegjournal, monatlicher GuV, Prüfhinweisen und revisionsorientiertem Import-/Exportprotokoll
- Automatische OCR beim Website-Upload sowie manuelle OCR in der Desktop-App
- Lokale E-Rechnungsprüfung mit Mustangproject: PDF/XML erkennen, eingebettetes XML extrahieren, Validierungsbericht speichern und XML lokal exportieren
- Mitgelieferte Java-21-JRE für Windows x64 und Linux x64; Belegdateien werden für die Mustang-Prüfung nicht an einen externen Prüfdienst gesendet

Der Mandant ist entsprechend der gewählten Betriebsart ein gemeinsames Büro. Die Mandantenstruktur unterstützt mehrere Admin-Konten innerhalb dieses Büros; sie trennt noch keine voneinander unabhängigen Buchhaltungsbüros.

## Supabase-Sicherheit und Einrichtung

1. Im Supabase SQL Editor die Datenbankmigrationen in Zeitstempel-Reihenfolge ausführen, einschließlich `20261207005500_audit_immutable_documents.sql`, `20261207012000_accounting_import_export.sql`, `20261207013000_einvoice_mustang_validation.sql` und `20261208010000_customer_deliveries.sql`. Danach `../supabase/reset_rls_policies.sql` ausführen, damit die Tabellenrichtlinien und API-Rechte konsistent gesetzt werden.
2. Im Supabase Dashboard unter **Storage** sicherstellen, dass `documents`, `admin-backups` und `customer-exports` **private** Buckets sind. `customer-exports` und seine Zugriffsrichtlinien werden durch die Migration eingerichtet; diese Richtlinien nicht löschen.
3. Unter **Storage → Policies** alle bisherigen Policies für `documents` und `admin-backups` entfernen. Policies auf `storage.objects` können sich addieren; eine alte, weiter gefasste Policy würde die neuen Regeln aushebeln.
4. Danach dieses SQL im SQL Editor ausführen. Es erstellt nur `SELECT`- und `INSERT`-Policies; es gibt absichtlich keine `UPDATE`- oder `DELETE`-Policies:

   ```sql
   drop policy if exists documents_authenticated_select on storage.objects;
   create policy documents_authenticated_select
   on storage.objects for select to authenticated
   using (
     bucket_id = 'documents'
     and (
       public.is_admin()
       or (storage.foldername(name))[1] = auth.uid()::text
     )
   );

   drop policy if exists documents_authenticated_insert on storage.objects;
   create policy documents_authenticated_insert
   on storage.objects for insert to authenticated
   with check (
     bucket_id = 'documents'
     and (
       public.is_admin()
       or (storage.foldername(name))[1] = auth.uid()::text
     )
   );

   drop policy if exists admin_backups_authenticated_select on storage.objects;
   create policy admin_backups_authenticated_select
   on storage.objects for select to authenticated
   using (bucket_id = 'admin-backups' and public.is_admin());

   drop policy if exists admin_backups_authenticated_insert on storage.objects;
   create policy admin_backups_authenticated_insert
   on storage.objects for insert to authenticated
   with check (bucket_id = 'admin-backups' and public.is_admin());
   ```

   `DROP POLICY` entfernt hier nur gleichnamige Policies. Alte Policies mit anderen Namen müssen vorher im Dashboard entfernt werden.
5. Im Website-Adminbereich unter **Büro-Team** können bestehende Konten dem gemeinsamen Büro hinzugefügt werden. Das Konto muss sich vorher registriert haben.

Die Website und Desktop-App verwenden kurzlebige Signed URLs. Dokumentdateien können über Storage-Policies weder überschrieben noch gelöscht werden. Metadatenänderungen bleiben RLS-geschützt; Kategorie- und Statusänderungen sowie Uploads und Exporte werden in `audit_logs` protokolliert.

Neue Uploads erhalten einen SHA-256-Hash. Bereits vorhandene Dateien haben bis zu einer gesonderten Bestandsprüfung keinen gespeicherten Hash. Das ist eine GoBD-orientierte Integritätsspur, keine Bescheinigung vollständiger GoBD-Konformität.

Die älteren Storage-Policies für `documents` und `admin-backups` werden wie oben beschrieben im Dashboard abgestimmt. Die Migration für `customer-exports` richtet die separaten Kunden-Downloadrechte ein.

## Gemeinsames Web-Dashboard und Desktop-App

- Im Website-Adminbereich öffnet **Buchhaltung & Sicherungen** in der Navigation die browserbasierte Admin-App mit Buchhaltung/GuV, Excel-Import/-Export, erweiterten Belegwerkzeugen und verschlüsselten Cloud-Backups. Der **Lokale Tresor** und die Mustang-E-Rechnungsprüfung bleiben Desktop-Funktionen.
- Website-Admin: **Admin → Belegakten & PDFs**. Dort Kundenbelege auswählen, Reihenfolge ändern, eine geordnete PDF-Akte erstellen und direkt im Kunden-Dashboard bereitstellen.
- Desktop-App und Website arbeiten auf denselben Supabase-Daten. Eine separat erstellte PDF wird ebenfalls im privaten Kundenkonto veröffentlicht; das lokale Speichern bleibt optional.
- In der Website-Kundenakte und auf der Belegakten-Seite öffnet **Desktop-App öffnen** die installierte Anwendung direkt bei diesem Kunden. Die Desktop-App muss auf dem Rechner installiert sein; beim ersten Öffnen meldet sich der Admin in der App separat mit seinem Supabase-Admin-Konto an.
- Kunden finden bereitgestellte PDFs im eigenen Website-Dashboard unter **Fertige Belegakten**. Zugriff erfolgt über kurzlebige signierte Download-Links und ist durch RLS auf den jeweiligen Kunden beschränkt.

## OCR und E-Rechnungen

- Website-Uploads von PDFs und Bildern starten OCR im Browser automatisch. Erkannte Rechnungsnummer, Belegdatum, Lieferant, Verwendungszweck sowie Netto-, Brutto- und Steuerwerte werden in noch leere Belegfelder übernommen; nachträgliche OCR in der Desktop-App macht dasselbe. Werte bitte prüfen, da die Texterkennung keine verlässliche Buchungsprüfung ersetzt. Wenn OCR fehlschlägt, bleibt der Originalupload erhalten.
- Die PDF-Vorschau in der Desktop-App ist über ihre Titelleiste verschiebbar und in der Größe veränderbar, damit Beleg und Eingabefelder gleichzeitig sichtbar sein können.
- Bei der ersten Desktop-App-Ausführung wird ein lokales Tresorpasswort eingerichtet und bei jedem Start abgefragt. Desktop-Exporte und aus Backups entpackte Dateien werden im Benutzerprofil verschlüsselt gespeichert; unter **Lokaler Tresor** können sie ausdrücklich entschlüsselt exportiert werden. Entschlüsselte Kopien außerhalb des Tresors sind nicht geschützt. Das Tresorpasswort kann nicht zurückgesetzt werden; ohne es sind die Tresordateien nicht wiederherstellbar. Browser-Downloads bleiben normale Browser-Downloads.
- In der Desktop-App **E-Rechnung prüfen** bei PDF oder XML auswählen. Mustangproject läuft vollständig lokal mit der gebündelten Java-21-Laufzeit. PDFs werden auf eingebettete XML-Daten geprüft und diese können anschließend über **XML speichern** lokal exportiert werden.
- Status, ermitteltes Profil und begrenzte Prüfausgabe werden in `uploaded_files` und `audit_logs` gespeichert. Der XML-Inhalt wird nicht zusätzlich in Supabase abgelegt.
- Die Validierung ist eine technische Prüfung und keine steuerliche oder rechtliche Bestätigung.

Zum Vorbereiten der Laufzeit ohne Desktop-Build:

```bash
npm --prefix "Bueroklarnie Admin App" run prepare:mustang:linux
npm --prefix "Bueroklarnie Admin App" run prepare:mustang:windows
```

Die Windows-Laufzeit muss auf einem Windows-x64-System vorbereitet bzw. das Windows-Paket dort gebaut werden. Die Mustang-CLI und Java-Laufzeit werden beim Vorbereiten heruntergeladen und per SHA-256 geprüft; die Runtime wird nicht ins Git-Repository eingecheckt.

## Excel-Import und GuV

- In der Kundenauswahl **Buchhaltung** öffnen und eine `.xlsx`- oder `.csv`-Datei in der Vorschau prüfen. Eine Importvorlage kann direkt in der App erstellt werden.
- Vorhandene App-Belege werden über App-ID oder interne Belegnummer erkannt. Externe IDs werden nicht als neue Buchungen übernommen. Neue Zeilen ohne App-ID werden als externe Buchungen gespeichert und ausdrücklich als ohne Originaldatei markiert.
- Leere Zellen überschreiben keine vorhandenen Werte. Fehlerhafte Zeilen werden in der Vorschau abgewiesen; Übernahmen, Dateihash und Ergebnis werden in Supabase protokolliert.
- Der Excel-Export enthält ein Buchungsjournal, eine monatliche GuV nach Belegdatum und eine Liste mit Prüfhinweisen. Nicht klassifizierte oder stornierte Belege fließen nicht in die GuV ein.
- Berechnungsbasis: Einnahmen netto (ersatzweise Brutto abzüglich erfasster Steuer); Aufwendungen netto bei bestätigter abzugsfähiger Vorsteuer, andernfalls brutto. Der betriebliche Anteil wird auf Aufwendungen angewendet. Fehlen Netto-/Steuerangaben, dient Brutto als Näherung und wird als Prüfhinweis ausgewiesen; ungeklärter Vorsteuerabzug wird vorsorglich wie nicht abzugsfähig behandelt.
- Die GuV ist eine prüfbare Arbeitsübersicht, keine Steuerberatung und keine Steuererklärung. Die steuerliche Behandlung muss für den jeweiligen Betrieb geprüft werden.

## Backup und Wiederherstellung

- Passphrase mit mindestens 12 Zeichen eingeben und bestätigen.
- Die Passphrase wird nicht gespeichert und nie an Supabase übertragen.
- AES-256-GCM-Schlüsselableitung verwendet PBKDF2-SHA-256 mit 310.000 Iterationen.
- Backup umfasst Datenbanktabellen und Originaldateien. Es wird zuerst lokal angeboten und anschließend verschlüsselt in Supabase Storage abgelegt.
- Zum Entpacken ein Backup und die ursprüngliche Passphrase auswählen. Die Entpackdateien sind Klartext und müssen in einem entsprechend geschützten Ordner gespeichert werden.
- Das Entpacken erzeugt wiederherstellbare JSON- und Originaldateien, spielt sie aber bewusst nicht automatisch in die Live-Datenbank ein.

## Start

Lege im Repository-Hauptordner (eine Ebene über `Bueroklarnie Admin App`) eine `.env`-Datei mit diesen beiden Vite-Variablen an. Du kannst die Vorlage `Bueroklarnie Admin App/.env.example` in den Hauptordner kopieren:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

Du kannst dafür `.env.example` kopieren und die Platzhalter durch die Supabase-Projekt-URL und den öffentlichen Anon-Key ersetzen. Verwende hier niemals einen `service_role`-Key. Die `.env` wird nicht mit Git versioniert.

Im Repository-Hauptordner für eine reproduzierbare Installation ausführen:

```bash
npm run admin:install
npm run admin:dev
```

`npm run admin:install` installiert die in der Admin-App-Lockdatei festgelegten Abhängigkeiten. Zugriff erhalten ausschließlich Administratoren, deren Profil die Rolle `admin` besitzt.
