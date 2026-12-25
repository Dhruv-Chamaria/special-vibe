// =====================================================================
//  EDIT THIS FILE — it is the only file you need to change.
//  Put photos in  photos/  and songs in  songs/  (names below).
// =====================================================================

window.CONFIG = {
  herName: "My love",                 // her name / nickname
  fromName: "Me",                     // your name, shown at the end
  unlockAt: "2026-12-25T00:00:00",    // opens at 12:00 am (her device's local time)

  lockedTitle: "Something is waiting for you…",
  lockedSubtitle: "It opens at midnight. Merry Christmas, my love.",

  finalTitle: "Thank you, for everything",
  finalMessage:
    "Write your big thank-you message here. This appears after she has opened all 25 gifts.",
};

// 25 gifts. For each: photo, song, title, message.
// Optional extras for any gift:
//   date:  "March 2023"          -> small line of text on the card
// If a photo or song file is missing, a pretty placeholder / silence is used,
// so the site never breaks while you fill things in.
window.GIFTS = [
  { photo: "photos/01.jpg", song: "songs/01.mp3", title: "Gift 1",  message: "Message 1 goes here." },
  { photo: "photos/02.jpg", song: "songs/02.mp3", title: "Gift 2",  message: "Message 2 goes here." },
  { photo: "photos/03.jpg", song: "songs/03.mp3", title: "Gift 3",  message: "Message 3 goes here." },
  { photo: "photos/04.jpg", song: "songs/04.mp3", title: "Gift 4",  message: "Message 4 goes here." },
  { photo: "photos/05.jpg", song: "songs/05.mp3", title: "Gift 5",  message: "Message 5 goes here." },
  { photo: "photos/06.jpg", song: "songs/06.mp3", title: "Gift 6",  message: "Message 6 goes here." },
  { photo: "photos/07.jpg", song: "songs/07.mp3", title: "Gift 7",  message: "Message 7 goes here." },
  { photo: "photos/08.jpg", song: "songs/08.mp3", title: "Gift 8",  message: "Message 8 goes here." },
  { photo: "photos/09.jpg", song: "songs/09.mp3", title: "Gift 9",  message: "Message 9 goes here." },
  { photo: "photos/10.jpg", song: "songs/10.mp3", title: "Gift 10", message: "Message 10 goes here." },
  { photo: "photos/11.jpg", song: "songs/11.mp3", title: "Gift 11", message: "Message 11 goes here." },
  { photo: "photos/12.jpg", song: "songs/12.mp3", title: "Gift 12", message: "Message 12 goes here." },
  { photo: "photos/13.jpg", song: "songs/13.mp3", title: "Gift 13", message: "Message 13 goes here." },
  { photo: "photos/14.jpg", song: "songs/14.mp3", title: "Gift 14", message: "Message 14 goes here." },
  { photo: "photos/15.jpg", song: "songs/15.mp3", title: "Gift 15", message: "Message 15 goes here." },
  { photo: "photos/16.jpg", song: "songs/16.mp3", title: "Gift 16", message: "Message 16 goes here." },
  { photo: "photos/17.jpg", song: "songs/17.mp3", title: "Gift 17", message: "Message 17 goes here." },
  { photo: "photos/18.jpg", song: "songs/18.mp3", title: "Gift 18", message: "Message 18 goes here." },
  { photo: "photos/19.jpg", song: "songs/19.mp3", title: "Gift 19", message: "Message 19 goes here." },
  { photo: "photos/20.jpg", song: "songs/20.mp3", title: "Gift 20", message: "Message 20 goes here." },
  { photo: "photos/21.jpg", song: "songs/21.mp3", title: "Gift 21", message: "Message 21 goes here." },
  { photo: "photos/22.jpg", song: "songs/22.mp3", title: "Gift 22", message: "Message 22 goes here." },
  { photo: "photos/23.jpg", song: "songs/23.mp3", title: "Gift 23", message: "Message 23 goes here." },
  { photo: "photos/24.jpg", song: "songs/24.mp3", title: "Gift 24", message: "Message 24 goes here." },
  { photo: "photos/25.jpg", song: "songs/25.mp3", title: "Gift 25", message: "Message 25 goes here." },
];

// A 26th golden gift that appears under the tree after she opens gift 25.
// Put something special here (a photo of a real present, a promise, plans...).
// To remove it, delete this whole block.
window.BONUS_GIFT = {
  photo: "photos/26.jpg", song: "songs/26.mp3", date: "", title: "One more thing…",
  message: "Your special last message goes here.",
};
