/* =========================================================================
   LISTEN AND GO!  -  TEACHER FILE
   Edit the words, questions and settings here. Nothing else needs to change.
   After you change any sentence, run   npm run build:audio   to make new voice
   clips. (If you forget, the game still works: it makes the voice live instead.)
   ========================================================================= */

/* ---------- Settings ---------- */
export const SETTINGS = {
  // true = play your own recordings from audio/teacher/<key>.mp3 when the file exists
  //   Level 1 + practice: audio/teacher/bicycle.mp3 ... (say "Bicycle.")
  //   Level 2:            audio/teacher/q1.mp3 ... audio/teacher/q8.mp3
  USE_RECORDINGS: false,
  RECORDINGS_FOLDER: 'audio/teacher/',

  // Kokoro voice used for the ready-made clips and the live voice.
  // Other good voices: 'bf_emma', 'bf_isabella', 'am_michael', 'bm_george'
  VOICE: 'af_heart',
  NORMAL_SPEED: 1.0,    // Listen button: the voice's natural speed (slower settings sound distorted)
  SLOW_STRETCH: 1.2,    // Slowly button: the same recording made 20% longer (pitch stays the same)

  PRACTICE_ROUNDS: 5,   // Level 1 practice rounds
  L3_TURNS_EACH: 3      // Level 3: turns for each player
};

/* ---------- The 10 words ----------
   where = where the vehicle moves in the 3D town: 'land', 'sea' or 'air' */
export const WORDS = [
  { key: 'bicycle',    word: 'bicycle',    where: 'land' },
  { key: 'motorbike',  word: 'motorbike',  where: 'land' },
  { key: 'plane',      word: 'plane',      where: 'air'  },
  { key: 'ship',       word: 'ship',       where: 'sea'  },
  { key: 'coach',      word: 'coach',      where: 'land' },
  { key: 'tram',       word: 'tram',       where: 'land' },
  { key: 'lorry',      word: 'lorry',      where: 'land' },
  { key: 'helicopter', word: 'helicopter', where: 'air'  },
  { key: 'ferry',      word: 'ferry',      where: 'sea'  },
  { key: 'yacht',      word: 'yacht',      where: 'sea'  }
];

/* ---------- Sentences ---------- */
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// Level 1: said when a pupil taps a vehicle (just the word).
export const learnSentence = word => cap(word) + '.';
// Level 1 practice: said in each practice round.
export const practiceSentence = word => cap(word) + '.';
// Level 3: the quiz sentence a pupil builds.
export const quizSentence = (person, place, transport) => person + ' goes to ' + place + ' by ' + transport + '.';

/* ---------- Level 2: the 8 scored questions ----------
   options = the 4 pictures shown (the answer must be one of them) */
export const LEVEL2_QUESTIONS = [
  { key: 'q1', text: 'Ali goes to school by bicycle. How does Ali go to school?',
    answer: 'bicycle', options: ['bicycle', 'motorbike', 'coach', 'tram'] },
  { key: 'q2', text: 'Mei Ling goes to the shops by motorbike with her father. How does Mei Ling go to the shops?',
    answer: 'motorbike', options: ['motorbike', 'bicycle', 'lorry', 'helicopter'] },
  { key: 'q3', text: 'Ravi visits his grandmother in Sabah. He goes by plane. How does Ravi go to Sabah?',
    answer: 'plane', options: ['plane', 'ship', 'helicopter', 'coach'] },
  { key: 'q4', text: 'This transport carries large, heavy things from one place to another. What is it?',
    answer: 'lorry', options: ['lorry', 'coach', 'tram', 'motorbike'] },
  { key: 'q5', text: 'This transport carries people by air in an emergency. What is it?',
    answer: 'helicopter', options: ['helicopter', 'plane', 'yacht', 'lorry'] },
  { key: 'q6', text: 'This transport carries people and cars on short journeys across the sea. What is it?',
    answer: 'ferry', options: ['ferry', 'yacht', 'ship', 'tram'] },
  { key: 'q7', text: 'This transport takes large groups of people on long journeys by road. What is it?',
    answer: 'coach', options: ['coach', 'tram', 'lorry', 'bicycle'] },
  { key: 'q8', text: "Siti's uncle sails around the islands on a small boat with a big white sail. What is it?",
    answer: 'yacht', options: ['yacht', 'ferry', 'ship', 'plane'] }
];

/* ---------- Level 3: cards for making a quiz ---------- */
export const L3_PEOPLE = ['Ali', 'Mei Ling', 'Ravi', 'Siti'];
export const L3_PLACES = ['school', 'the beach', 'the shops', 'the island', 'Kuala Lumpur'];

/* ---------- Every sentence the game can say (used to pre-make voice clips) ----------
   Returns [{ id, text, speed, stretch }]. id is a safe file name (no extension). */
export function allSpokenItems() {
  const items = [];
  const both = (id, text) => {
    items.push({ id, text, speed: SETTINGS.NORMAL_SPEED });
    items.push({ id: id + '-slow', text, speed: SETTINGS.NORMAL_SPEED, stretch: SETTINGS.SLOW_STRETCH });
  };
  WORDS.forEach(w => both('word-' + w.key, practiceSentence(w.word)));
  WORDS.forEach(w => { if (learnSentence(w.word) !== practiceSentence(w.word)) both('learn-' + w.key, learnSentence(w.word)); });
  LEVEL2_QUESTIONS.forEach(q => both(q.key, q.text));
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  L3_PEOPLE.forEach(p => L3_PLACES.forEach(pl => WORDS.forEach(w =>
    both('l3-' + slug(p) + '-' + slug(pl) + '-' + w.key, quizSentence(p, pl, w.word)))));
  return items;
}
