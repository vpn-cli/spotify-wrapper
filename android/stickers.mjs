// The friends on the Android widget: the name in the app, and the file in public/stickers/.
// android/build.sh and tools/widget-lab/android.mjs read this list.
console.log(JSON.stringify({
  scooter: 'snoopy-v1/r5c2.png', // the song plays, as in the small player
  sitting: 'snoopy-v1/r1c2.png', // paused
  sleeping: 'snoopy/snoopy-sleeping.webp', // paused, on the record player
  flower: 'snoopy-v1/r2c2.png', // no song yet
  kitty: 'hello-kitty/hello-kitty-peeking.webp', // no song yet, on the record player
  tulips: 'snoopy-v1/r3c4.png', // the memory of the day
}));
