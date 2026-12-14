Microcassette pre-built database
================================
albums.json lists the albums (artist, title, J-card image, side label images) that are filed in the microcassette
library automatically. The image files (tribe-midjcard.png, tribe-midsidea.png, ...) can be in THIS folder or in
"dont delete\Microcassette pre built database" in the project folder: the app and the build look in both. Before each
build, scripts/check-prebuilt.js gathers albums.json and the images into build\prebuilt-micro for the installer and lists
anything missing in missing-images.txt (run it on its own with: npm run check-prebuilt).

* Albums whose images are not here yet are skipped, and picked up the next time the microcassette library is opened.
* Images are copied into the app's own art folder and saved in micro.db (jcard, label_a ... label_d).
* Anything you edit in the app is never overwritten: each image is only imported once.
* Album entries match by artist + title, so when you later open the real music for one of them, it uses this artwork.
