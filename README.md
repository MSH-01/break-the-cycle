# Break the cycle

“break the cycle or it’s bound to repeat”: a 12-second looping animation made in [Retake](https://github.com/MSH-01/retake).

A blue message says “break the cycle”. The reply comes in, “or it’s bound to repeat”, and the conversation falls into an endless spiral tunnel of copies of itself. The tunnel speeds up and piles up until it breaks. The conversation comes back, the reply is unsent, and it starts again.

The whole scene is one canvas in [`src/Cycle.tsx`](src/Cycle.tsx), drawn as a function of time.

## Run it

```sh
npm install -g retake-studio
npm install
retake
```

Then open http://127.0.0.1:4300.

## History

Each commit is one variant from the studio. The ones worth comparing:

- Rings of the phrase that turn inside out and break
- The phrase typed out from the centre as a spiral in perspective
- The same spiral, flat
- A text tunnel with iOS notification banners piling up
- The message tunnel (current)

Review notes left in the studio are in `.retake/notes/`.
