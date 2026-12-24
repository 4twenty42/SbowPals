// What makes each companion itself: how it talks, which tricks it knows and how soon it nods off. Words and
// timings only; nothing here starts model work, plays sound or reaches the network.
import { EFFECTS, customPersonality, customPet } from './pet-custom.js';

const trick = (id, label, line, ms) => Object.freeze({ id, label, line, ms });
const who = (sleepAfter, tricks, lines) => Object.freeze({ sleepAfter, tricks: Object.freeze(tricks), lines: Object.freeze(lines) });

export const PERSONALITIES = Object.freeze({
  ember: who(120000, [trick('flare', 'Flare up', 'Fwoosh!', 1900), trick('glow', 'Cosy glow', 'Mmm, warm.', 2200)], {
    hello: ["Hi! I'm {name}.", 'Need a hand?', 'Ready when you are.', 'Hello again!', '*happy wiggle*'],
    happy: ['Done!', 'All finished.', 'There you go!', 'Nailed it.'],
    sad: ['Hmm, that went wrong.', 'Oops, that failed.', 'Something broke.'],
    waiting: ['Your OK is needed!', 'Waiting for you…'],
    pat: ['Aww, thank you.', 'That is nice.', '*warm purr*'],
  }),
  santa: who(150000, [trick('hoho', 'Ho ho ho!', 'Ho ho ho!', 2100), trick('snow', 'Let it snow', 'Wrap up warm!', 3000)], {
    hello: ['Ho ho ho!', 'Merry everything!', 'Been good this year?', 'Mince pie?'],
    happy: ['Delivered!', 'Ticked off the list!', 'Ho ho, done!'],
    sad: ['Oh, coal for that one.', 'The sleigh has stalled.', 'Not on the nice list.'],
    waiting: ['Need your say-so!', 'Checking the list twice…'],
    pat: ['Ho! That tickles.', 'You are on the nice list.'],
  }),
  duck: who(120000, [trick('hat', 'Tip the hat', 'Evening.', 1600), trick('quack', 'Quack!', 'QUACK.', 1400)], {
    hello: ['What now?', 'I was busy floating.', 'Quack. I suppose.', 'Make it quick.'],
    happy: ['Done. You are welcome.', 'Obviously that worked.', 'Finished. Finally.'],
    sad: ['Typical.', 'Knew it.', 'This is why I stay in the bath.'],
    waiting: ['I am waiting. Again.', 'Any day now.'],
    pat: ['Mind the hat.', 'Fine. One more.', '*reluctant squeak*'],
  }),
  chef: who(120000, [trick('flip', 'Flip a pancake', 'Hup!', 1800), trick('kiss', "Chef's kiss", 'Magnifique!', 1800)], {
    hello: ['Hungry?', 'What are we cooking?', 'Welcome to the kitchen!', 'Aprons on!'],
    happy: ['Order up!', 'Perfectly done.', 'Taste that!'],
    sad: ['It has caught on the bottom.', 'The soufflé fell.', 'Back to the stove.'],
    waiting: ['Waiter! Your OK?', 'It is going cold…'],
    pat: ['You are too kind!', 'Careful, floury hands.'],
  }),
  witch: who(100000, [trick('spell', 'Cast a spell', 'Sparkle-fy!', 1900), trick('hatdrop', 'Hat trouble', 'Who turned the lights off?', 2200)], {
    hello: ['Oh! I was daydreaming.', 'The stars said you would come.', 'Hello, hello.'],
    happy: ['Magic!', 'It worked first try?', 'Ta-da.'],
    sad: ['That spell fizzled.', 'Wrong newt, I think.', 'Oh no, oh dear.'],
    waiting: ['The cauldron needs your OK.', 'I can wait. Probably.'],
    pat: ['*sparkles*', 'That is lovely.'],
  }),
  inky: who(120000, [trick('bubbles', 'Blow bubbles', 'Blub.', 2200), trick('colours', 'Change colour', 'It is how I feel.', 2400)], {
    hello: ['…hi.', 'Not in the mood. Fine, a bit.', 'The deep was quieter.', 'Eight arms, zero energy.'],
    happy: ['Huh. That went well.', 'Done. I feel pink.', 'Not bad at all.'],
    sad: ['Everything is ink.', 'I saw that coming.', 'Feeling very blue.'],
    waiting: ['Whenever. No rush. Some rush.', 'Hello? Your OK?'],
    pat: ['…do that again.', 'Fine. That helps.'],
  }),
  ribbit: who(90000, [trick('tongue', 'Catch the fly', 'Got it.', 1400), trick('bighop', 'Big hop', 'Boing.', 1500)], {
    hello: ['Heyyy.', 'No stress.', 'Lovely day on the pad.', 'Ribbit, mate.'],
    happy: ['Sorted.', 'Smooth.', 'Easy does it.'],
    sad: ['Ah well.', 'It happens.', 'Deep breaths.'],
    waiting: ['Your call, no rush.', 'I will sit right here.'],
    pat: ['Ooh, nice.', '*slow blink*'],
  }),
  boo: who(120000, [trick('vanish', 'Vanish', 'You cannot see me.', 2600), trick('boo', 'Boo!', 'Boo! …sorry.', 1400)], {
    hello: ['Oh! You can see me?', 'h-hello…', 'I was just floating.'],
    happy: ['I did it!', 'Eee! Done!', 'Was that all right?'],
    sad: ['Sorry, sorry.', 'I will just fade away…', 'That was not me.'],
    waiting: ['Um… could you check?', 'When you have a moment…'],
    pat: ['*goes pink*', 'Oh my.'],
  }),
  shroom: who(45000, [trick('puff', 'Spore puff', 'Pff.', 2000), trick('nodoff', 'Nod off', "I'm awake!", 2800)], {
    hello: ['Mm? Is it morning?', 'Five more minutes.', '*yawn* hello.'],
    happy: ['Done. Nap now?', 'Finished… zz.', 'All yours.'],
    sad: ['Back to bed.', 'Too early for this.', 'Wilted.'],
    waiting: ['Wake me when you decide.', 'Your OK… yawn.'],
    pat: ['So cosy.', 'Don’t stop… zz.'],
  }),
  orbit: who(180000, [trick('float', 'Zero gravity', 'Wheee!', 2800), trick('salute', 'Salute', 'Reporting in!', 1600)], {
    hello: ['Ready for launch!', 'All systems go!', 'Hi captain!', 'What is the mission?'],
    happy: ['Mission complete!', 'Touchdown!', 'Nailed the landing!'],
    sad: ['Houston, a problem.', 'Lost signal.', 'Abort, abort.'],
    waiting: ['Awaiting your command!', 'Go or no go?'],
    pat: ['Boost received!', 'Morale up!'],
  }),
});

/** The lengths of the season's tricks: as long as their moves in festive/ember-moves.js. */
export const SEASON_MS = Object.freeze({ sleigh: 2500, snowball: 1900, flake: 3400 });
// Tricks only the time of year brings (festive/hat.js hands them in).
let seasonTricks = () => [];
export function setSeasonTricks(list) { seasonTricks = list; }
export const personality = (id) => {
  const mine = customPet(id);
  // Santa is drawn from data like a made pet, but keeps the words and tricks he has always had.
  const own = PERSONALITIES[id] || (mine ? customPersonality(mine, PERSONALITIES.ember) : PERSONALITIES.ember);
  const extra = seasonTricks(PERSONALITIES[id] || mine ? id : 'ember');
  return extra.length ? { ...own, tricks: [...own.tricks, ...extra] } : own;
};
/** Every trick's length, for the move timer in pet.js. */
export const TRICK_MS = Object.freeze(Object.fromEntries([
  ...Object.values(PERSONALITIES).flatMap((p) => p.tricks.map((t) => [t.id, t.ms])),
  ...Object.entries(EFFECTS).map(([effect, ms]) => [`my-${effect}`, ms]),
  ...Object.entries(SEASON_MS),
]));
