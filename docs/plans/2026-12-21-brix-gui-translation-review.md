# Brix GUI translation review

Keys added on `feat/brix-gui` (diff of `en.json` against `main`, after the unused-key cleanup), with the pl, nl and ro text beside the English source. Plural forms appear as separate keys. Placeholders in `{{double braces}}` must stay untouched. For a native-speaker pass; fix wording directly in the locale files.

Total: 106 keys.

| Key | en | pl | nl | ro |
|-----|----|----|----|----|
| `shell.mainNav` | Main navigation | Nawigacja główna | Hoofdnavigatie | Navigare principală |
| `shell.account` | Account | Konto | Account | Cont |
| `shell.buckets` | Buckets | Buckety | Buckets | Bucketuri |
| `shell.tasks` | Transfers | Transfery | Overdrachten | Transferuri |
| `shell.bucketSettings` | Bucket settings | Ustawienia bucketu | Bucketinstellingen | Setări bucket |
| `shell.taskFiles` | {{done}}/{{total}} files | {{done}}/{{total}} plików | {{done}}/{{total}} bestanden | {{done}}/{{total}} fișiere |
| `settings.general` | General | Ogólne | Algemeen | General |
| `settings.updates` | Updates | Aktualizacje | Updates | Actualizări |
| `settings.licenses` | Open source licenses | Licencje open source | Open-sourcelicenties | Licențe open source |
| `settings.licensePackage` | Package | Pakiet | Pakket | Pachet |
| `settings.licenseVersion` | Version | Wersja | Versie | Versiune |
| `settings.licenseType` | License | Licencja | Licentie | Licență |
| `accounts.saved` | Account saved | Konto zapisane | Account opgeslagen | Cont salvat |
| `accounts.edit` | Edit | Edytuj | Bewerken | Editează |
| `accounts.export` | Export | Eksportuj | Exporteren | Exportă |
| `accounts.remove` | Remove | Usuń | Verwijderen | Elimină |
| `accounts.exportSelected` | Export selected | Eksportuj zaznaczone | Selectie exporteren | Exportă selecția |
| `accounts.emptyTitle` | No accounts yet | Brak kont | Nog geen accounts | Încă nu există conturi |
| `accounts.emptyHelp` | Add an account to start browsing your buckets. | Dodaj konto, aby przeglądać swoje buckety. | Voeg een account toe om je buckets te bekijken. | Adaugă un cont pentru a răsfoi bucket-urile. |
| `accounts.editTitle` | Edit account | Edytuj konto | Account bewerken | Editează contul |
| `accounts.removeConfirm` | Remove account “{{label}}”? Its saved keys are deleted from this device. | Usunąć konto „{{label}}”? Zapisane klucze zostaną usunięte z tego urządzenia. | Account “{{label}}” verwijderen? De opgeslagen sleutels worden van dit apparaat gewist. | Elimini contul „{{label}}”? Cheile salvate sunt șterse de pe acest dispozitiv. |
| `accounts.removeConfirmLabel` | Remove account | Usuń konto | Account verwijderen | Elimină contul |
| `accounts.testing` | Testing… | Testowanie… | Testen… | Se testează… |
| `accounts.tableLabel` | Accounts | Konta | Accounts | Conturi |
| `accounts.selectionActions` | Actions for selected accounts | Akcje dla zaznaczonych kont | Acties voor geselecteerde accounts | Acțiuni pentru conturile selectate |
| `files.uploadLink.copyFailed` | Could not copy the link | Nie można skopiować linku | De link kon niet worden gekopieerd | Linkul nu a putut fi copiat |
| `files.upload` | Upload files | Prześlij pliki | Bestanden uploaden | Încarcă fișiere |
| `files.uploadFolder` | Upload folder | Prześlij folder | Map uploaden | Încarcă folder |
| `files.unreadable_one` | {{count}} file could not be read | Nie udało się odczytać {{count}} pliku | {{count}} bestand kon niet worden gelezen | {{count}} fișier nu a putut fi citit |
| `files.unreadable_other` | {{count}} files could not be read | Nie udało się odczytać {{count}} pliku | {{count}} bestanden konden niet worden gelezen | {{count}} de fișiere nu au putut fi citite |
| `files.refresh` | Refresh | Odśwież | Vernieuwen | Reîmprospătează |
| `files.bucketSettings` | Bucket settings | Ustawienia bucketu | Bucketinstellingen | Setări bucket |
| `files.download` | Download | Pobierz | Downloaden | Descarcă |
| `files.move` | Move… | Przenieś… | Verplaatsen… | Mută… |
| `files.open` | Open | Otwórz | Openen | Deschide |
| `files.tableLabel` | Contents of {{location}} | Zawartość {{location}} | Inhoud van {{location}} | Conținutul din {{location}} |
| `files.selectionActions` | Selection actions | Akcje dla zaznaczenia | Acties voor selectie | Acțiuni pentru selecție |
| `files.selectionLoadedOnly` | {{count}} loaded entries selected — more load as you scroll | Zaznaczono {{count}} załadowanych wpisów — kolejne doładują się podczas przewijania | {{count}} geladen items geselecteerd — meer items laden tijdens het scrollen | {{count}} intrări încărcate selectate — mai multe se încarcă la derulare |
| `files.loadMoreFailed` | Could not load more entries | Nie udało się wczytać kolejnych wpisów | Meer items laden is mislukt | Nu s-au putut încărca mai multe intrări |
| `files.folderEmptyHint` | Drop files here or upload them. | Upuść tutaj pliki lub je prześlij. | Sleep hier bestanden naartoe of upload ze. | Trage fișierele aici sau încarcă-le. |
| `files.detailLabel` | Details | Szczegóły | Details | Detalii |
| `files.detail.tabsLabel` | Object sections | Sekcje obiektu | Objectsecties | Secțiunile obiectului |
| `files.detail.tabDetails` | Details | Szczegóły | Details | Detalii |
| `files.detail.tabVersions` | Versions | Wersje | Versies | Versiuni |
| `files.detail.tabPermissions` | Permissions | Uprawnienia | Rechten | Permisiuni |
| `files.detail.tabMetadata` | Metadata | Metadane | Metadata | Metadate |
| `files.detail.tabRetention` | Retention | Retencja | Bewaring | Retenție |
| `files.detail.publicAccess` | Public access | Dostęp publiczny | Openbare toegang | Acces public |
| `files.detail.public` | Public | Publiczny | Openbaar | Public |
| `files.detail.private` | Private | Prywatny | Privé | Privat |
| `files.detail.retentionDisabled` | Object lock is not enabled on this bucket, so retention and legal hold are not available. | Object Lock nie jest włączony na tym buckecie, więc retencja i legal hold są niedostępne. | Object Lock is niet ingeschakeld op deze bucket, dus bewaring en legal hold zijn niet beschikbaar. | Object Lock nu este activat pe acest bucket, deci retenția și legal hold nu sunt disponibile. |
| `files.detail.columnVersion` | Version | Wersja | Versie | Versiune |
| `files.detail.columnGrantee` | Grantee | Odbiorca | Begunstigde | Beneficiar |
| `files.detail.columnPermission` | Permission | Uprawnienie | Recht | Permisiune |
| `files.detail.retentionCurrent` | Current retention | Bieżąca retencja | Huidige bewaring | Retenția curentă |
| `files.detail.legalHold` | Legal hold | Legal hold | Legal hold | Legal hold |
| `files.detail.retainUntil` | Retain until | Zachowaj do | Bewaren tot | Reține până la |
| `files.detail.removeGrant` | Remove grant | Usuń uprawnienie | Toekenning verwijderen | Elimină acordarea |
| `files.detail.urlCopied` | Signed URL copied | Podpisany adres URL skopiowany | Ondertekende URL gekopieerd | URL semnat copiat |
| `files.detail.copyFailed` | Could not copy the URL | Nie można skopiować adresu URL | URL kopiëren mislukt | Nu s-a putut copia URL-ul |
| `files.detail.actionFailed` | The action failed | Akcja nie powiodła się | De actie is mislukt | Acțiunea a eșuat |
| `files.downloadConflict.title` | Download to a folder | Pobierz do folderu | Downloaden naar een map | Descarcă într-un folder |
| `files.downloadConflict.label` | If a file already exists | Jeśli plik już istnieje | Als een bestand al bestaat | Dacă un fișier există deja |
| `files.downloadConflict.skip` | Skip | Pomiń | Overslaan | Omite |
| `files.downloadConflict.overwrite` | Overwrite | Zastąp | Overschrijven | Suprascrie |
| `files.downloadConflict.keepBoth` | Keep both | Zachowaj oba | Beide behouden | Păstrează ambele |
| `files.downloadConflict.help` | Keep both saves the download as “name (1).ext”. | „Zachowaj oba” zapisuje pobrany plik jako „nazwa (1).ext”. | “Beide behouden” slaat de download op als “naam (1).ext”. | „Păstrează ambele” salvează descărcarea ca „nume (1).ext”. |
| `files.downloadConflict.continue` | Choose folder… | Wybierz folder… | Map kiezen… | Alege folderul… |
| `files.deleteManyConfirm_one` | Delete {{first}} and {{count}} more item? | Usunąć {{first}} i {{count}} inny element? | {{first}} en {{count}} ander item verwijderen? | Ștergi {{first}} și încă {{count}} element? |
| `files.deleteManyConfirm_other` | Delete {{first}} and {{count}} more items? | Usunąć {{first}} i {{count}} innego elementu? | {{first}} en {{count}} andere items verwijderen? | Ștergi {{first}} și încă {{count}} de elemente? |
| `files.moveSomeFailed` | {{failed}} of {{total}} not moved | Nie przeniesiono {{failed}} z {{total}} | {{failed}} van {{total}} niet verplaatst | {{failed}} din {{total}} nu au fost mutate |
| `files.deleteSomeFailed` | {{failed}} of {{total}} not deleted | Nie usunięto {{failed}} z {{total}} | {{failed}} van {{total}} niet verwijderd | {{failed}} din {{total}} nu au fost șterse |
| `files.deleted` | Deleted | Usunięto | Verwijderd | Șters |
| `files.pickFailed` | Could not read the selected files | Nie można odczytać wybranych plików | De gekozen bestanden konden niet worden gelezen | Fișierele alese nu au putut fi citite |
| `files.alreadyExists` | {{name}} already exists | {{name}} już istnieje | {{name}} bestaat al | {{name}} există deja |
| `cors.rule.allowedMethods` | Allowed methods | Dozwolone metody | Toegestane methoden | Metode permise |
| `cors.empty` | No CORS rules. Add one to allow browsers to access this bucket from other origins. | Brak reguł CORS. Dodaj regułę, aby zezwolić przeglądarkom na dostęp do tego bucketu z innych źródeł. | Geen CORS-regels. Voeg een regel toe om browsers toegang tot deze bucket vanaf andere origins toe te staan. | Nicio regulă CORS. Adaugă una pentru a permite browserelor să acceseze acest bucket din alte origini. |
| `cors.jsonError.invalidJson` | Invalid JSON: {{detail}} | Nieprawidłowy JSON: {{detail}} | Ongeldige JSON: {{detail}} | JSON nevalid: {{detail}} |
| `cors.jsonError.notArray` | CORS config must be a JSON array of rules. | Konfiguracja CORS musi być tablicą reguł w formacie JSON. | De CORS-configuratie moet een JSON-array van regels zijn. | Configurarea CORS trebuie să fie o matrice JSON de reguli. |
| `cors.jsonError.ruleObject` | Rule {{rule}}: each rule must be an object. | Reguła {{rule}}: każda reguła musi być obiektem. | Regel {{rule}}: elke regel moet een object zijn. | Regula {{rule}}: fiecare regulă trebuie să fie un obiect. |
| `cors.jsonError.ruleField` | Rule {{rule}}: {{field}} must be {{expected}}. | Reguła {{rule}}: {{field}} musi być {{expected}}. | Regel {{rule}}: {{field}} moet {{expected}} zijn. | Regula {{rule}}: {{field}} trebuie să fie {{expected}}. |
| `cors.jsonError.stringArray` | an array of strings | tablicą ciągów znaków | een array van strings | o matrice de șiruri |
| `cors.jsonError.number` | a number | liczbą | een getal | un număr |
| `cors.jsonError.string` | a string | ciągiem znaków | een tekenreeks | un șir de caractere |
| `sync.bucketsFailed` | Could not list the buckets | Nie udało się wyświetlić listy bucketów | De buckets konden niet worden opgehaald | Nu s-au putut lista bucket-urile |
| `sync.reason.missing` | new | nowy | nieuw | nou |
| `sync.reason.size` | size differs | inny rozmiar | grootte verschilt | dimensiune diferită |
| `transfer.copyFailed` | Could not copy the export | Nie udało się skopiować eksportu | Export kopiëren mislukt | Exportul nu a putut fi copiat |
| `transfer.saveFailed` | Could not save the file | Nie udało się zapisać pliku | Bestand opslaan mislukt | Fișierul nu a putut fi salvat |
| `transfer.loadFailed` | Could not read the file | Nie udało się odczytać pliku | Bestand lezen mislukt | Fișierul nu a putut fi citit |
| `transfer.moveManyTitle_one` | Move {{count}} item to… | Przenieś {{count}} element do… | {{count}} item verplaatsen naar… | Mută {{count}} element în… |
| `transfer.moveManyTitle_other` | Move {{count}} items to… | Przenieś {{count}} elementu do… | {{count}} items verplaatsen naar… | Mută {{count}} de elemente în… |
| `bucketSettings.title` | {{bucket}} settings | Ustawienia {{bucket}} | Instellingen van {{bucket}} | Setările pentru {{bucket}} |
| `bucketSettings.back` | Back to files | Wróć do plików | Terug naar bestanden | Înapoi la fișiere |
| `bucketSettings.tabsLabel` | Bucket settings sections | Sekcje ustawień bucketu | Secties van bucketinstellingen | Secțiunile setărilor bucketului |
| `bucketSettings.saveFailed` | Could not save the change | Nie udało się zapisać zmiany | Wijziging kon niet worden opgeslagen | Modificarea nu a putut fi salvată |
| `tasks.failed` | {{label}} failed | Niepowodzenie: {{label}} | {{label}} mislukt | Eșuat: {{label}} |
| `tasks.bulkDownload_one` | Downloading {{count}} item | Pobieranie: {{count}} element | {{count}} item downloaden | Se descarcă {{count}} element |
| `tasks.bulkDownload_other` | Downloading {{count}} items | Pobieranie: {{count}} elementu | {{count}} items downloaden | Se descarcă {{count}} de elemente |
| `tasks.bulkDone_one` | {{count}} item downloaded | Pobrano {{count}} element | {{count}} item gedownload | S-a descărcat {{count}} element |
| `tasks.bulkDone_other` | {{count}} items downloaded | Pobrano {{count}} elementu | {{count}} items gedownload | S-au descărcat {{count}} de elemente |
| `tasks.conflictsSkipped_one` | {{count}} file already existed and was skipped | Pominięto {{count}} plik, który już istniał | {{count}} bestand bestond al en is overgeslagen | S-a omis {{count}} fișier care exista deja |
| `tasks.conflictsSkipped_other` | {{count}} files already existed and were skipped | Pominięto {{count}} pliku, który już istniał | {{count}} bestanden bestonden al en zijn overgeslagen | S-au omis {{count}} de fișiere care existau deja |
| `tasks.bulkPartlyFailed` | {{failed}} of {{total}} files could not be downloaded | Nie udało się pobrać plików: {{failed}} z {{total}} | {{failed}} van {{total}} bestanden konden niet worden gedownload | {{failed}} din {{total}} fișiere nu au putut fi descărcate |
| `tasks.syncPartlyFailed` | Objects that could not be synced: {{count}} | Obiekty, których nie udało się zsynchronizować: {{count}} | Objecten die niet konden worden gesynchroniseerd: {{count}} | Obiecte care nu au putut fi sincronizate: {{count}} |
| `tasks.syncBusy` | Another sync is running | Trwa inna synchronizacja | Er loopt al een andere synchronisatie | O altă sincronizare este în curs |

## Changed after the close-out

Existing keys reworded, and `transfer.duplicateWarning` split into plural forms. Empty cells: that plural form does not exist in the language.

| Key | en | pl | nl | ro |
|-----|----|----|----|----|
| `settings.linkExpiryHelp` | Applies to "Copy URL" links generated from the object details panel. | Dotyczy linków „Kopiuj URL” generowanych w panelu szczegółów obiektu. | Geldt voor "URL kopiëren"-links die in het detailpaneel van een object worden gegenereerd. | Se aplică linkurilor „Copiază URL” generate din panoul de detalii al unui obiect. |
| `settings.appearanceHelp` | Choose how S3 Manager looks. "System" follows your OS appearance. | Wybierz wygląd S3 Manager. „System” podąża za wyglądem systemu operacyjnego. | Kies hoe S3 Manager eruitziet. "Systeem" volgt de weergave van je besturingssysteem. | Alege cum arată S3 Manager. „System” urmează aspectul sistemului de operare. |
| `transfer.duplicateWarning_one` | {{count}} name already exists | {{count}} nazwa już istnieje | {{count}} naam bestaat al | {{count}} nume există deja |
| `transfer.duplicateWarning_few` |  | {{count}} nazwy już istnieją |  | {{count}} nume există deja |
| `transfer.duplicateWarning_many` |  | {{count}} nazw już istnieje |  |  |
| `transfer.duplicateWarning_other` | {{count}} names already exist | {{count}} nazwy już istnieje | {{count}} namen bestaan al | {{count}} de nume există deja |
