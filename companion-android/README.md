# Digi-Deck Remote (Android)

A small Android app for the Digi-Deck companion link. It finds Digi-Deck on your home network by itself, pairs with the code
Digi-Deck shows (📱 in its top bar), and opens the remote that Digi-Deck serves - playback, the playlist, the deck selector, the
library and the album queue, in the colours of Digi-Deck's theme.

**Build:** GitHub Actions > "Companion app (Android)" > Run workflow; download `digi-deck-remote-apk` from the run, unzip, and
install `Digi-Deck-Remote.apk` on the phone (allow installing from this source when Android asks). It is signed with a debug key,
so it can't go on the Play Store as it is.

**Local build:** Android Studio (open this folder), or `gradle assembleRelease` with the Android SDK and Gradle 8.7.

Back on the remote returns to the launcher (to choose another computer); the launcher remembers the computers it has paired with.
